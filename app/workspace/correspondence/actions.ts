'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, count, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmAuditLogs, lawFirmCases, lawFirmClients, lawFirmCorrespondence } from '@/lib/db/schema'
import { buildOfficePrefix } from '@/lib/document-templates'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function field(formData: FormData, key: string, max = 300) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function createCorrespondence(formData: FormData) {
  const context = await requireWorkspacePermission('documents.create')
  const direction = field(formData, 'direction', 20)
  const subject = field(formData, 'subject', 200)
  const counterparty = field(formData, 'counterparty', 180)
  const channel = field(formData, 'channel', 40) || 'hand_delivered'
  const externalReference = field(formData, 'externalReference', 100)
  const recordedDate = field(formData, 'recordedDate', 10)
  const clientId = field(formData, 'clientId', 36)
  const caseId = field(formData, 'caseId', 36)
  const notes = field(formData, 'notes', 1500)

  if (
    !['incoming', 'outgoing'].includes(direction) ||
    subject.length < 3 ||
    counterparty.length < 2 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(recordedDate) ||
    (clientId && !uuidPattern.test(clientId)) ||
    (caseId && !uuidPattern.test(caseId))
  ) {
    redirect('/workspace/correspondence?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)

      let resolvedClientId = clientId || null
      if (caseId) {
        const [c] = await tx.select({ id: lawFirmCases.id, clientId: lawFirmCases.clientId })
          .from(lawFirmCases)
          .where(and(eq(lawFirmCases.id, caseId), eq(lawFirmCases.tenantId, tenantId)))
          .limit(1)
        if (!c) throw new Error('invalid-case')
        if (!resolvedClientId) resolvedClientId = c.clientId
      }
      if (resolvedClientId) {
        const [cl] = await tx.select({ id: lawFirmClients.id })
          .from(lawFirmClients)
          .where(and(eq(lawFirmClients.id, resolvedClientId), eq(lawFirmClients.tenantId, tenantId)))
          .limit(1)
        if (!cl) throw new Error('invalid-client')
      }

      const [{ total }] = await tx.select({ total: count() })
        .from(lawFirmCorrespondence)
        .where(eq(lawFirmCorrespondence.tenantId, tenantId))

      const prefix = buildOfficePrefix(context.workspace.firm?.slug ?? context.workspace.firm?.name ?? 'NSK')
      const dirCode = direction === 'incoming' ? 'ENT' : 'SAI'
      const year = new Date().getFullYear()
      let protocolNumber = `${prefix}-${dirCode}-${year}-${String(Number(total) + 1).padStart(4, '0')}`
      const [dup] = await tx.select({ id: lawFirmCorrespondence.id })
        .from(lawFirmCorrespondence)
        .where(and(eq(lawFirmCorrespondence.tenantId, tenantId), eq(lawFirmCorrespondence.protocolNumber, protocolNumber)))
        .limit(1)
      if (dup) protocolNumber = `${protocolNumber}-${Date.now().toString().slice(-3)}`

      const [record] = await tx.insert(lawFirmCorrespondence).values({
        tenantId,
        protocolNumber,
        direction,
        subject,
        counterparty,
        channel,
        externalReference: externalReference || null,
        clientId: resolvedClientId,
        caseId: caseId || null,
        recordedDate,
        status: direction === 'incoming' ? 'pending_reply' : 'registered',
        notes,
        createdBy: context.session.user.id,
      }).returning({ id: lawFirmCorrespondence.id })

      await tx.insert(lawFirmAuditLogs).values({
        tenantId,
        actorUserId: context.session.user.id,
        action: 'correspondence.created',
        entityType: 'correspondence',
        entityId: record.id,
        details: { protocolNumber, direction, counterparty },
      })
    })
  } catch {
    redirect('/workspace/correspondence?result=error')
  }

  revalidatePath('/workspace/correspondence')
  redirect('/workspace/correspondence?result=created')
}

export async function updateCorrespondenceStatus(formData: FormData) {
  const context = await requireWorkspacePermission('documents.create')
  const id = field(formData, 'correspondenceId', 36)
  const status = field(formData, 'status', 20)
  if (!uuidPattern.test(id) || !['registered', 'pending_reply', 'replied', 'archived'].includes(status)) {
    redirect('/workspace/correspondence?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      await tx.update(lawFirmCorrespondence).set({ status, updatedAt: new Date() })
        .where(and(eq(lawFirmCorrespondence.id, id), eq(lawFirmCorrespondence.tenantId, tenantId)))
    })
  } catch {
    redirect('/workspace/correspondence?result=error')
  }

  revalidatePath('/workspace/correspondence')
  redirect('/workspace/correspondence?result=updated')
}
