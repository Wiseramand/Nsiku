'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { nsikuFirmProfiles } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

function field(formData: FormData, key: string, max = 240) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function saveFirmProfile(formData: FormData) {
  const context = await requireWorkspacePermission('dashboard.read')
  if (context.workspace.roleCode !== 'firm_admin') redirect('/workspace/onboarding?result=forbidden')

  const profile = {
    legalName: field(formData, 'legalName', 180),
    nif: field(formData, 'nif', 40),
    phone: field(formData, 'phone', 40),
    contactEmail: field(formData, 'contactEmail', 254).toLowerCase(),
    province: field(formData, 'province', 80),
    address: field(formData, 'address', 240),
    website: field(formData, 'website', 200),
  }
  if (profile.legalName.length < 2 || (profile.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.contactEmail))) {
    redirect('/workspace/onboarding?result=invalid')
  }

  await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    await tx.insert(nsikuFirmProfiles).values({ firmId: context.workspace.tenantId, ...profile })
      .onConflictDoUpdate({ target: nsikuFirmProfiles.firmId, set: { ...profile, updatedAt: new Date() } })
  })
  revalidatePath('/workspace/onboarding')
  redirect('/workspace/onboarding?result=profile-saved')
}
