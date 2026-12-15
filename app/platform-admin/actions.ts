'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, countDistinct, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuFirmSubscriptions, nsikuPaymentTransactions, nsikuPlatformAuditLogs, nsikuPlans, nsikuPromotions } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'

const planModules = ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks', 'portal', 'intelligence'] as const
const planIdPattern = /^[a-z0-9][a-z0-9-]{1,47}$/
const promotionCodePattern = /^[A-Z0-9][A-Z0-9-]{1,31}$/

function addBillingPeriod(start: Date, interval: string) {
  const end = new Date(start)
  const day = end.getDate()
  if (interval === 'annual') end.setFullYear(end.getFullYear() + 1)
  else end.setMonth(end.getMonth() + 1)
  if (end.getDate() !== day) end.setDate(0)
  return end
}

function field(formData: FormData, key: string, maxLength = 300) {
  return String(formData.get(key) ?? '').trim().slice(0, maxLength)
}

function nullableInteger(value: string, max = 2_000_000_000) {
  if (!value) return null
  if (!/^\d+$/.test(value)) return undefined
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed <= max ? parsed : undefined
}

function parseOptionalDate(value: string) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

async function writeAudit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  adminId: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(nsikuPlatformAuditLogs).values({ adminId, action, entityType, entityId, details })
}

export async function savePlan(formData: FormData) {
  const admin = await requirePlatformAdmin()
  const id = field(formData, 'id', 48).toLowerCase()
  const name = field(formData, 'name', 80)
  const description = field(formData, 'description', 500)
  const monthlyPriceKz = nullableInteger(field(formData, 'monthlyPriceKz', 12))
  const annualPriceKz = nullableInteger(field(formData, 'annualPriceKz', 12))
  const userLimit = nullableInteger(field(formData, 'userLimit', 12), 1_000_000)
  const storageLimitMb = nullableInteger(field(formData, 'storageLimitMb', 12), 2_000_000_000)
  const aiMonthlyLimit = nullableInteger(field(formData, 'aiMonthlyLimit', 12), 2_000_000_000)
  const includedModules = Array.from(new Set(formData.getAll('includedModules').map(String))).filter(
    (module): module is (typeof planModules)[number] => planModules.includes(module as (typeof planModules)[number]),
  )
  const isActive = formData.get('isActive') === 'on'
  const optionalValues = [monthlyPriceKz, annualPriceKz, userLimit, storageLimitMb, aiMonthlyLimit]

  if (
    !planIdPattern.test(id) || name.length < 2 || optionalValues.some((value) => value === undefined) ||
    (id !== 'enterprise' && monthlyPriceKz === null)
  ) {
    redirect('/platform-admin/plans?result=plan-invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: nsikuPlans.id }).from(nsikuPlans).where(eq(nsikuPlans.id, id)).limit(1)
      if (existing) {
        await tx.update(nsikuPlans).set({
          name, description, monthlyPriceKz, annualPriceKz, userLimit, storageLimitMb, aiMonthlyLimit,
          includedModules, isActive, updatedAt: new Date(),
        }).where(eq(nsikuPlans.id, id))
      } else {
        await tx.insert(nsikuPlans).values({
          id, name, description, monthlyPriceKz, annualPriceKz, userLimit, storageLimitMb, aiMonthlyLimit,
          includedModules, isActive,
        })
      }
      await writeAudit(tx, admin.id, existing ? 'plan.updated' : 'plan.created', 'plan', id, {
        name, monthlyPriceKz, annualPriceKz, userLimit, storageLimitMb, aiMonthlyLimit, includedModules, isActive,
      })
    })
  } catch {
    redirect('/platform-admin/plans?result=plan-save-error')
  }

  revalidatePath('/platform-admin')
  revalidatePath('/platform-admin/plans')
  revalidatePath('/')
  revalidatePath('/workspace')
  redirect('/platform-admin/plans?result=plan-saved')
}

export async function savePromotion(formData: FormData) {
  const admin = await requirePlatformAdmin()
  const code = field(formData, 'code', 32).toUpperCase()
  const name = field(formData, 'name', 100)
  const description = field(formData, 'description', 500)
  const discountPercent = nullableInteger(field(formData, 'discountPercent', 3), 100)
  const discountMonths = nullableInteger(field(formData, 'discountMonths', 3), 120)
  const maxFirms = nullableInteger(field(formData, 'maxFirms', 6), 1_000_000)
  const startsAt = parseOptionalDate(field(formData, 'startsAt', 40))
  const endsAt = parseOptionalDate(field(formData, 'endsAt', 40))
  const benefits = field(formData, 'benefits', 1200).split('\n').map((value) => value.trim()).filter(Boolean).slice(0, 12)

  if (
    !promotionCodePattern.test(code) || name.length < 2 || discountPercent === null || discountPercent === undefined ||
    discountMonths === null || discountMonths === undefined || discountMonths < 1 || maxFirms === undefined ||
    startsAt === undefined || endsAt === undefined || (startsAt && endsAt && endsAt <= startsAt)
  ) {
    redirect('/platform-admin/promotions?result=promotion-invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const [promotion] = await tx.insert(nsikuPromotions).values({
        code, name, description, discountPercent, discountMonths, maxFirms, benefits, status: 'draft',
        startsAt, endsAt, createdBy: admin.id,
      }).returning({ id: nsikuPromotions.id })
      await writeAudit(tx, admin.id, 'promotion.created', 'promotion', promotion.id, {
        code, discountPercent, discountMonths, maxFirms, status: 'draft',
      })
    })
  } catch {
    redirect('/platform-admin/promotions?result=promotion-save-error')
  }

  revalidatePath('/platform-admin/promotions')
  redirect('/platform-admin/promotions?result=promotion-saved')
}

export async function updatePromotionStatus(formData: FormData) {
  const admin = await requirePlatformAdmin()
  const id = field(formData, 'promotionId', 36)
  const status = field(formData, 'status', 12)
  if (!/^[0-9a-f-]{36}$/i.test(id) || !['active', 'suspended'].includes(status)) {
    redirect('/platform-admin?result=promotion-invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const [current] = await tx.select({
        id: nsikuPromotions.id,
        code: nsikuPromotions.code,
        startsAt: nsikuPromotions.startsAt,
        endsAt: nsikuPromotions.endsAt,
      }).from(nsikuPromotions).where(eq(nsikuPromotions.id, id)).limit(1)
      if (!current) throw new Error('promotion-not-found')
      const now = new Date()
      if (status === 'active' && ((current.startsAt && current.startsAt > now) || (current.endsAt && current.endsAt <= now))) {
        throw new Error('promotion-outside-validity-window')
      }
      await tx.update(nsikuPromotions).set({ status, updatedAt: now }).where(eq(nsikuPromotions.id, id))
      await writeAudit(tx, admin.id, `promotion.${status}`, 'promotion', current.id, { code: current.code, status })
    })
  } catch {
    redirect('/platform-admin/promotions?result=promotion-status-error')
  }

  revalidatePath('/platform-admin/promotions')
  redirect('/platform-admin/promotions?result=promotion-status-updated')
}

export async function reviewManualPayment(formData: FormData) {
  const admin = await requirePlatformAdmin()
  const transactionId = field(formData, 'transactionId', 36)
  const decision = field(formData, 'decision', 10)
  if (!/^[0-9a-f-]{36}$/i.test(transactionId) || !['confirm', 'reject'].includes(decision)) {
    redirect('/platform-admin/payments?result=payment-review-invalid')
  }

  let result = 'payment-review-error'
  try {
    await db.transaction(async (tx) => {
      const [payment] = await tx.select().from(nsikuPaymentTransactions)
        .where(eq(nsikuPaymentTransactions.id, transactionId)).limit(1).for('update')
      if (
        !payment || payment.provider !== 'manual_bank' || payment.method !== 'bank_transfer' ||
        !['pending', 'submitted'].includes(payment.status) || !payment.subscriptionId
      ) throw new Error('payment-not-reviewable')
      if (decision === 'confirm' && payment.status !== 'submitted') throw new Error('transfer-not-submitted')

      const [subscription] = await tx.select().from(nsikuFirmSubscriptions)
        .where(and(
          eq(nsikuFirmSubscriptions.id, payment.subscriptionId),
          eq(nsikuFirmSubscriptions.firmId, payment.firmId),
        )).limit(1).for('update')
      if (!subscription || subscription.status !== 'pending') throw new Error('subscription-not-pending')

      const now = new Date()
      if (decision === 'confirm') {
        if (subscription.promotionId) {
          const [promotion] = await tx.select().from(nsikuPromotions)
            .where(and(eq(nsikuPromotions.id, subscription.promotionId), eq(nsikuPromotions.status, 'active')))
            .limit(1).for('update')
          if (!promotion || (promotion.startsAt && promotion.startsAt > now) || (promotion.endsAt && promotion.endsAt <= now)) {
            throw new Error('promotion-no-longer-valid')
          }
          if (promotion.maxFirms) {
            const [usage] = await tx.select({ total: countDistinct(nsikuFirmSubscriptions.firmId) })
              .from(nsikuFirmSubscriptions)
              .where(and(
                eq(nsikuFirmSubscriptions.promotionId, promotion.id),
                eq(nsikuFirmSubscriptions.status, 'active'),
              ))
            if ((usage?.total ?? 0) >= promotion.maxFirms) throw new Error('promotion-cap-reached')
          }
        }

        const currentPeriodEnd = addBillingPeriod(now, subscription.billingInterval)
        await tx.update(nsikuFirmSubscriptions).set({
          status: 'active', currentPeriodStart: now, currentPeriodEnd, updatedAt: now,
        }).where(and(eq(nsikuFirmSubscriptions.id, subscription.id), eq(nsikuFirmSubscriptions.firmId, payment.firmId)))
        await tx.update(nsikuPaymentTransactions).set({
          status: 'confirmed', verifiedBy: admin.id, verifiedAt: now, updatedAt: now,
        }).where(eq(nsikuPaymentTransactions.id, payment.id))
        await writeAudit(tx, admin.id, 'payment.manual_bank.confirmed', 'payment', payment.id, {
          reference: payment.reference, amountKz: payment.amountKz, firmId: payment.firmId,
          subscriptionId: subscription.id, verificationMethod: 'admin_manual_review',
        })
        result = 'payment-verified'
      } else {
        await tx.update(nsikuFirmSubscriptions).set({ status: 'cancelled', updatedAt: now })
          .where(and(eq(nsikuFirmSubscriptions.id, subscription.id), eq(nsikuFirmSubscriptions.firmId, payment.firmId)))
        await tx.update(nsikuPaymentTransactions).set({
          status: 'rejected', verifiedBy: admin.id, verifiedAt: now, updatedAt: now,
        }).where(eq(nsikuPaymentTransactions.id, payment.id))
        await writeAudit(tx, admin.id, 'payment.manual_bank.rejected', 'payment', payment.id, {
          reference: payment.reference, amountKz: payment.amountKz, firmId: payment.firmId,
          subscriptionId: subscription.id,
        })
        result = 'payment-rejected'
      }
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : ''
    result = reason === 'promotion-cap-reached' ? 'payment-promotion-cap-reached'
      : reason === 'promotion-no-longer-valid' ? 'payment-promotion-invalid'
      : 'payment-review-error'
  }

  revalidatePath('/platform-admin')
  revalidatePath('/platform-admin/payments')
  revalidatePath('/workspace/billing')
  redirect(`/platform-admin/payments?result=${result}`)
}
