'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmAuditLogs, lawFirmLegislationItems } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function field(formData: FormData, key: string, max = 300) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function createLegislationItem(formData: FormData) {
  const context = await requireWorkspacePermission('documents.create')
  const diplomaCode = field(formData, 'diplomaCode', 80)
  const title = field(formData, 'title', 200)
  const areaOfLaw = field(formData, 'areaOfLaw', 60) || 'Geral'
  const summary = field(formData, 'summary', 1000)
  const articlesText = field(formData, 'articlesText', 6000)
  const sourceUrl = field(formData, 'sourceUrl', 400)

  if (diplomaCode.length < 2 || title.length < 3 || (sourceUrl && !/^https?:\/\//i.test(sourceUrl))) {
    redirect('/workspace/legislation?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      const [item] = await tx.insert(lawFirmLegislationItems).values({
        tenantId,
        diplomaCode,
        title,
        areaOfLaw,
        summary,
        articlesText,
        sourceUrl: sourceUrl || null,
        createdBy: context.session.user.id,
      }).returning({ id: lawFirmLegislationItems.id })

      await tx.insert(lawFirmAuditLogs).values({
        tenantId,
        actorUserId: context.session.user.id,
        action: 'legislation.created',
        entityType: 'legislation',
        entityId: item.id,
        details: { diplomaCode, areaOfLaw },
      })
    })
  } catch {
    redirect('/workspace/legislation?result=error')
  }

  revalidatePath('/workspace/legislation')
  redirect('/workspace/legislation?result=created')
}

export async function deleteLegislationItem(formData: FormData) {
  const context = await requireWorkspacePermission('documents.manage')
  const itemId = field(formData, 'itemId', 36)
  if (!uuidPattern.test(itemId)) redirect('/workspace/legislation?result=invalid')

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      await tx.delete(lawFirmLegislationItems).where(and(
        eq(lawFirmLegislationItems.id, itemId),
        eq(lawFirmLegislationItems.tenantId, tenantId),
      ))
      await tx.insert(lawFirmAuditLogs).values({
        tenantId,
        actorUserId: context.session.user.id,
        action: 'legislation.deleted',
        entityType: 'legislation',
        entityId: itemId,
        details: {},
      })
    })
  } catch {
    redirect('/workspace/legislation?result=error')
  }

  revalidatePath('/workspace/legislation')
  redirect('/workspace/legislation?result=deleted')
}
