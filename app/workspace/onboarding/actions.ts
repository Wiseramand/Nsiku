'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuFirmProfiles } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const steps = ['profile', 'team', 'case', 'document', 'security'] as const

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

export async function toggleOnboardingStep(formData: FormData) {
  const context = await requireWorkspacePermission('dashboard.read')
  if (context.workspace.roleCode !== 'firm_admin') redirect('/workspace/onboarding?result=forbidden')
  const step = field(formData, 'step', 30)
  if (!steps.includes(step as (typeof steps)[number])) redirect('/workspace/onboarding?result=invalid')

  await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    const [profile] = await tx.select().from(nsikuFirmProfiles).where(eq(nsikuFirmProfiles.firmId, context.workspace.tenantId)).limit(1)
    const completed = new Set(profile?.completedSteps ?? [])
    if (completed.has(step)) completed.delete(step)
    else completed.add(step)
    const completedSteps = [...completed]
    const finished = steps.every((item) => completed.has(item))
    await tx.insert(nsikuFirmProfiles).values({ firmId: context.workspace.tenantId, completedSteps, onboardingCompletedAt: finished ? new Date() : null })
      .onConflictDoUpdate({ target: nsikuFirmProfiles.firmId, set: { completedSteps, onboardingCompletedAt: finished ? new Date() : null, updatedAt: new Date() } })
  })
  revalidatePath('/workspace/onboarding')
  redirect('/workspace/onboarding')
}
