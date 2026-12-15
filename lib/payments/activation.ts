import { and, countDistinct, eq } from 'drizzle-orm'
import type { db } from '@/lib/db'
import {
  nsikuFirmSubscriptions,
  nsikuPaymentTransactions,
  nsikuPlatformAuditLogs,
  nsikuPromotions,
} from '@/lib/db/schema'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

function addBillingPeriod(start: Date, interval: string) {
  const end = new Date(start)
  const day = end.getDate()
  if (interval === 'annual') end.setFullYear(end.getFullYear() + 1)
  else end.setMonth(end.getMonth() + 1)
  if (end.getDate() !== day) end.setDate(0)
  return end
}

/**
 * Confirma um pagamento e activa a subscrição associada, com validação de
 * promoção (validade + limite de escritórios). Idempotente: um pagamento já
 * confirmado devolve 'already-confirmed' sem alterar nada.
 */
export async function activateConfirmedPayment(
  tx: Tx,
  paymentId: string,
  opts: { verifiedBy: string; verificationMethod: string; auditAction: string },
): Promise<'activated' | 'already-confirmed'> {
  const [payment] = await tx.select().from(nsikuPaymentTransactions)
    .where(eq(nsikuPaymentTransactions.id, paymentId)).limit(1).for('update')
  if (!payment) throw new Error('payment-not-found')
  if (payment.status === 'confirmed') return 'already-confirmed'
  if (!['pending', 'submitted'].includes(payment.status) || !payment.subscriptionId) {
    throw new Error('payment-not-confirmable')
  }

  const [subscription] = await tx.select().from(nsikuFirmSubscriptions)
    .where(and(
      eq(nsikuFirmSubscriptions.id, payment.subscriptionId),
      eq(nsikuFirmSubscriptions.firmId, payment.firmId),
    )).limit(1).for('update')
  if (!subscription || subscription.status !== 'pending') throw new Error('subscription-not-pending')

  const now = new Date()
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
    status: 'confirmed', verifiedBy: opts.verifiedBy, verifiedAt: now, updatedAt: now,
  }).where(eq(nsikuPaymentTransactions.id, payment.id))
  await tx.insert(nsikuPlatformAuditLogs).values({
    adminId: opts.verifiedBy,
    action: opts.auditAction,
    entityType: 'payment',
    entityId: payment.id,
    details: {
      reference: payment.reference,
      amountKz: payment.amountKz,
      firmId: payment.firmId,
      subscriptionId: subscription.id,
      verificationMethod: opts.verificationMethod,
    },
  })
  return 'activated'
}