'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmAuditLogs, lawFirms, nsikuFirmProfiles } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

function field(formData: FormData, key: string, max = 240) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function saveFirmProfile(formData: FormData) {
  const context = await requireWorkspacePermission('dashboard.read')
  if (context.workspace.roleCode !== 'firm_admin') redirect('/workspace/onboarding?result=forbidden')

  const legalName = field(formData, 'legalName', 180)
  const nif = field(formData, 'nif', 40)
  const phone = field(formData, 'phone', 40)
  const contactEmail = field(formData, 'contactEmail', 254).toLowerCase()
  const province = field(formData, 'province', 80)
  const address = field(formData, 'address', 240)
  const website = field(formData, 'website', 200)
  if (legalName.length < 2 || (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail))) {
    redirect('/workspace/onboarding?result=invalid')
  }

  const tenantId = context.workspace.tenantId
  await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, tenantId)
    // Perfil institucional canónico em law_firms (partilhado com "Perfil do escritório").
    await tx.update(lawFirms).set({
      name: legalName,
      nif: nif || null,
      email: contactEmail || null,
      phone: phone || null,
      address: address || null,
      website: website || null,
    }).where(eq(lawFirms.id, tenantId))
    // nsiku_firm_profiles guarda apenas a província e os metadados de onboarding.
    await tx.insert(nsikuFirmProfiles).values({ firmId: tenantId, province })
      .onConflictDoUpdate({ target: nsikuFirmProfiles.firmId, set: { province, updatedAt: new Date() } })
    await tx.insert(lawFirmAuditLogs).values({
      tenantId,
      actorUserId: context.session.user.id,
      action: 'firm.profile.updated',
      entityType: 'law_firm',
      entityId: tenantId,
      details: { source: 'onboarding' },
    })
  })
  revalidatePath('/workspace/onboarding')
  revalidatePath('/workspace/firm-profile')
  revalidatePath('/workspace')
  redirect('/workspace/onboarding?result=profile-saved')
}