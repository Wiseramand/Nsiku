'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmAuditLogs, lawFirms } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const MAX_LOGO_BYTES = 1_500_000
const allowedLogoMime = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])

function field(formData: FormData, key: string, max = 300) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function updateFirmProfile(formData: FormData) {
  const context = await requireWorkspacePermission('members.manage')
  const name = field(formData, 'name', 160).replace(/\s+/g, ' ')
  const nif = field(formData, 'nif', 50)
  const email = field(formData, 'email', 254).toLowerCase()
  const phone = field(formData, 'phone', 60)
  const address = field(formData, 'address', 300)
  const website = field(formData, 'website', 200)
  const headerText = field(formData, 'headerText', 500)
  const footerText = field(formData, 'footerText', 600)
  const removeLogo = formData.get('removeLogo') === 'on'

  if (name.length < 2 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    redirect('/workspace/firm-profile?result=invalid')
  }

  let newLogoDataUrl: string | undefined
  const logoFile = formData.get('logoFile')
  if (logoFile instanceof File && logoFile.size > 0) {
    if (logoFile.size > MAX_LOGO_BYTES || !allowedLogoMime.has(logoFile.type)) {
      redirect('/workspace/firm-profile?result=invalid-logo')
    }
    const base64 = Buffer.from(await logoFile.arrayBuffer()).toString('base64')
    newLogoDataUrl = `data:${logoFile.type};base64,${base64}`
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)

      const updates: Record<string, unknown> = {
        name,
        nif: nif || null,
        email: email || null,
        phone: phone || null,
        address: address || null,
        website: website || null,
        headerText,
        footerText,
      }
      if (removeLogo) {
        updates.logoDataUrl = null
      } else if (newLogoDataUrl !== undefined) {
        updates.logoDataUrl = newLogoDataUrl
      }

      await tx.update(lawFirms).set(updates).where(eq(lawFirms.id, tenantId))
      await tx.insert(lawFirmAuditLogs).values({
        tenantId,
        actorUserId: context.session.user.id,
        action: 'firm.profile.updated',
        entityType: 'law_firm',
        entityId: tenantId,
        details: { updatedLogo: Boolean(newLogoDataUrl), removeLogo },
      })
    })
  } catch {
    redirect('/workspace/firm-profile?result=error')
  }

  revalidatePath('/workspace/firm-profile')
  revalidatePath('/workspace')
  redirect('/workspace/firm-profile?result=saved')
}
