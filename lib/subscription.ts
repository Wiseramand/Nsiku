import 'server-only'

import { cache } from 'react'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirms, nsikuFirmSubscriptions, nsikuPlans } from '@/lib/db/schema'
import { resolveFirmBilling, type BillingPlan, type FirmBilling } from '@/lib/subscription-core'

export { CORE_MODULES, GRACE_DAYS, MODULE_INFO, TRIAL_DAYS } from '@/lib/subscription-core'
export type { BillingNotice, BillingPlan, BillingState, FirmBilling } from '@/lib/subscription-core'

const planColumns = {
  id: nsikuPlans.id,
  name: nsikuPlans.name,
  userLimit: nsikuPlans.userLimit,
  storageLimitMb: nsikuPlans.storageLimitMb,
  aiMonthlyLimit: nsikuPlans.aiMonthlyLimit,
  includedModules: nsikuPlans.includedModules,
}

function toPlan(row: { id: string; name: string; userLimit: number | null; storageLimitMb: number | null; aiMonthlyLimit: number | null; includedModules: string[] } | undefined | null): BillingPlan | null {
  if (!row?.id) return null
  return { ...row, includedModules: row.includedModules ?? [] }
}

/**
 * Estado comercial do escritório (subscrição mais recente + plano efectivo).
 * Tabelas globais da plataforma: leitura sem contexto de tenant, sempre
 * filtrada por firmId. Memorizado por pedido com React cache().
 */
export const getFirmBilling = cache(async (firmId: string): Promise<FirmBilling> => {
  const [firm] = await db.select({ createdAt: lawFirms.createdAt, plan: lawFirms.plan })
    .from(lawFirms).where(eq(lawFirms.id, firmId)).limit(1)
  if (!firm) {
    return resolveFirmBilling({ firmCreatedAt: new Date(0), subscription: null, fallbackPlan: null })
  }

  const [sub] = await db.select({
    status: nsikuFirmSubscriptions.status,
    planId: nsikuFirmSubscriptions.planId,
    currentPeriodEnd: nsikuFirmSubscriptions.currentPeriodEnd,
    plan: planColumns,
  }).from(nsikuFirmSubscriptions)
    .leftJoin(nsikuPlans, eq(nsikuPlans.id, nsikuFirmSubscriptions.planId))
    .where(eq(nsikuFirmSubscriptions.firmId, firmId))
    .orderBy(desc(nsikuFirmSubscriptions.createdAt)).limit(1)

  let fallbackPlan: BillingPlan | null = null
  if (!sub?.plan) {
    const wanted = sub?.planId ?? firm.plan
    const [byId] = await db.select(planColumns).from(nsikuPlans).where(eq(nsikuPlans.id, wanted)).limit(1)
    fallbackPlan = toPlan(byId)
    if (!fallbackPlan) {
      const [essencial] = await db.select(planColumns).from(nsikuPlans).where(eq(nsikuPlans.id, 'essencial')).limit(1)
      fallbackPlan = toPlan(essencial)
    }
  }

  return resolveFirmBilling({
    firmCreatedAt: firm.createdAt,
    subscription: sub ? { status: sub.status, planId: sub.planId, currentPeriodEnd: sub.currentPeriodEnd, plan: toPlan(sub.plan) } : null,
    fallbackPlan,
  })
})