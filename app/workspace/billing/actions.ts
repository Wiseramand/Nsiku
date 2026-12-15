'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { and, countDistinct, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuFirmSubscriptions, nsikuPaymentTransactions, nsikuPlans, nsikuPromotions } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

function field(formData: FormData, key: string, maxLength = 300) {
  return String(formData.get(key) ?? '').trim().slice(0, maxLength)
}

async function requireFirmAdmin() {
  const context = await requireWorkspacePermission('dashboard.read', { allowWhenSuspended: true })
  if (context.workspace.roleCode !== 'firm_admin') notFound()
  return context
}

export async function createManualBankPayment(formData: FormData) {
  const context = await requireFirmAdmin()
  const firmId = context.workspace.tenantId
  const userId = context.session.user.id
  const planId = field(formData, 'planId', 48).toLowerCase()
  const billingInterval = field(formData, 'billingInterval', 10)
  const promotionCode = field(formData, 'promotionCode', 32).toUpperCase()

  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(planId) || !['monthly', 'annual'].includes(billingInterval)) {
    redirect('/workspace/billing?result=invalid-request')
  }

  let result = 'payment-created'
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${firmId}, 0))`)
      const [existing] = await tx.select({ id: nsikuFirmSubscriptions.id, status: nsikuFirmSubscriptions.status, currentPeriodEnd: nsikuFirmSubscriptions.currentPeriodEnd })
        .from(nsikuFirmSubscriptions)
        .where(and(eq(nsikuFirmSubscriptions.firmId, firmId), inArray(nsikuFirmSubscriptions.status, ['pending', 'active', 'trial', 'past_due'])))
        .orderBy(desc(nsikuFirmSubscriptions.createdAt)).limit(1)
      // Renovação: uma subscrição activa mas já fora do período não bloqueia um novo pedido.
      const stillCurrent = existing && (existing.status !== 'active' || !existing.currentPeriodEnd || existing.currentPeriodEnd.getTime() > Date.now())
      if (existing && stillCurrent) throw new Error('subscription-exists')

      const [plan] = await tx.select().from(nsikuPlans)
        .where(and(eq(nsikuPlans.id, planId), eq(nsikuPlans.isActive, true))).limit(1)
      if (!plan) throw new Error('plan-unavailable')
      const basePrice = billingInterval === 'annual' ? plan.annualPriceKz : plan.monthlyPriceKz
      if (!basePrice || basePrice < 1) throw new Error('price-unavailable')

      let promotionId: string | null = null
      let discountPercent = 0
      if (promotionCode) {
        const [promotion] = await tx.select().from(nsikuPromotions)
          .where(and(eq(nsikuPromotions.code, promotionCode), eq(nsikuPromotions.status, 'active')))
          .limit(1).for('update')
        const now = new Date()
        if (!promotion || (promotion.startsAt && promotion.startsAt > now) || (promotion.endsAt && promotion.endsAt <= now)) {
          throw new Error('promotion-unavailable')
        }
        if (promotion.maxFirms) {
          const [usage] = await tx.select({ total: countDistinct(nsikuFirmSubscriptions.firmId) })
            .from(nsikuFirmSubscriptions)
            .where(and(eq(nsikuFirmSubscriptions.promotionId, promotion.id), eq(nsikuFirmSubscriptions.status, 'active')))
          if ((usage?.total ?? 0) >= promotion.maxFirms) throw new Error('promotion-full')
        }
        promotionId = promotion.id
        discountPercent = promotion.discountPercent
      }

      const priceKz = Math.round(basePrice * (100 - discountPercent) / 100)
      if (priceKz < 1) throw new Error('price-unavailable')
      const [subscription] = await tx.insert(nsikuFirmSubscriptions).values({
        firmId,
        planId,
        billingInterval,
        status: 'pending',
        priceKz,
        currency: 'AOA',
        promotionId,
        discountPercent,
        createdBy: userId,
      }).returning({ id: nsikuFirmSubscriptions.id })
      const reference = `NSK-${new Date().getFullYear()}-${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`
      await tx.insert(nsikuPaymentTransactions).values({
        firmId,
        subscriptionId: subscription.id,
        provider: 'manual_bank',
        method: 'bank_transfer',
        amountKz: priceKz,
        currency: 'AOA',
        reference,
        status: 'pending',
        createdBy: userId,
      })
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : ''
    result = reason === 'subscription-exists' ? 'subscription-exists'
      : reason === 'plan-unavailable' ? 'plan-unavailable'
      : reason === 'price-unavailable' ? 'price-unavailable'
      : reason === 'promotion-unavailable' ? 'promotion-unavailable'
      : reason === 'promotion-full' ? 'promotion-full'
      : 'payment-error'
  }

  revalidatePath('/workspace/billing')
  redirect(`/workspace/billing?result=${result}`)
}

export async function submitManualTransferDetails(formData: FormData) {
  const context = await requireFirmAdmin()
  const transactionId = field(formData, 'transactionId', 36)
  const payerNote = field(formData, 'payerNote', 300)
  const transferMade = formData.get('transferMade') === 'on'
  if (!/^[0-9a-f-]{36}$/i.test(transactionId) || payerNote.length < 3 || !transferMade) {
    redirect('/workspace/billing?result=transfer-details-invalid')
  }

  let result = 'transfer-submitted'
  try {
    await db.transaction(async (tx) => {
      const [payment] = await tx.select({ id: nsikuPaymentTransactions.id, subscriptionId: nsikuPaymentTransactions.subscriptionId })
        .from(nsikuPaymentTransactions)
        .where(and(
          eq(nsikuPaymentTransactions.id, transactionId),
          eq(nsikuPaymentTransactions.firmId, context.workspace.tenantId),
          eq(nsikuPaymentTransactions.provider, 'manual_bank'),
          eq(nsikuPaymentTransactions.status, 'pending'),
        )).limit(1).for('update')
      if (!payment?.subscriptionId) throw new Error('payment-unavailable')
      const [subscription] = await tx.select({ id: nsikuFirmSubscriptions.id, status: nsikuFirmSubscriptions.status })
        .from(nsikuFirmSubscriptions)
        .where(and(
          eq(nsikuFirmSubscriptions.id, payment.subscriptionId),
          eq(nsikuFirmSubscriptions.firmId, context.workspace.tenantId),
        )).limit(1).for('update')
      if (!subscription || subscription.status !== 'pending') throw new Error('subscription-unavailable')
      await tx.update(nsikuPaymentTransactions).set({ status: 'submitted', payerNote, updatedAt: new Date() })
        .where(and(eq(nsikuPaymentTransactions.id, payment.id), eq(nsikuPaymentTransactions.firmId, context.workspace.tenantId)))
    })
  } catch {
    result = 'transfer-submit-error'
  }

  revalidatePath('/workspace/billing')
  revalidatePath('/platform-admin')
  redirect(`/workspace/billing?result=${result}`)
}
