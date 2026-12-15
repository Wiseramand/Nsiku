import { NextRequest } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuPaymentTransactions } from '@/lib/db/schema'
import { activateConfirmedPayment } from '@/lib/payments/activation'
import { readPayPayConfig, verifyNotification } from '@/lib/payments/paypay'

/**
 * Notificações assíncronas PayPay AO (application/x-www-form-urlencoded).
 * A assinatura é verificada com a chave pública oficial do PayPay antes de
 * qualquer processamento. Responder exactamente "success" para parar as
 * repetições (2, 10, 10, 60, 120, 360 e 900 minutos).
 */
export async function POST(request: NextRequest) {
  const config = readPayPayConfig()
  if (!config?.payPayPublicKeyPem) {
    return new Response('fail', { status: 503 })
  }

  let fields: Record<string, string>
  try {
    const form = await request.formData()
    fields = Object.fromEntries(
      Array.from(form.entries()).map(([k, v]) => [k, String(v)]),
    )
  } catch {
    return new Response('fail', { status: 400 })
  }

  const notification = verifyNotification(fields, config.payPayPublicKeyPem)
  if (!notification) {
    console.warn(JSON.stringify({ event: 'paypay.notify_invalid_signature', outTradeNo: fields.out_trade_no }))
    return new Response('fail', { status: 400 })
  }

  const { out_trade_no: outTradeNo, status, amount, inner_trade_no: tradeNo } = notification

  try {
    await db.transaction(async (tx) => {
      const [payment] = await tx
        .select()
        .from(nsikuPaymentTransactions)
        .where(eq(nsikuPaymentTransactions.providerOrderNo, outTradeNo))
        .limit(1)
        .for('update')
      if (!payment) {
        console.warn(JSON.stringify({ event: 'paypay.notify_unknown_order', outTradeNo }))
        return
      }

      if (status === 'TRADE_SUCCESS' || status === 'TRADE_FINISHED') {
        const paidKz = Math.round(Number.parseFloat(amount ?? '0'))
        if (paidKz !== payment.amountKz) {
          console.error(JSON.stringify({ event: 'paypay.notify_amount_mismatch', outTradeNo, expected: payment.amountKz, paid: paidKz }))
          return
        }
        await activateConfirmedPayment(tx, payment.id, {
          verifiedBy: 'paypay',
          verificationMethod: 'async_notification',
          auditAction: 'payment.paypay.confirmed',
        })
        if (tradeNo && !payment.externalTransactionId) {
          await tx
            .update(nsikuPaymentTransactions)
            .set({ externalTransactionId: tradeNo, updatedAt: new Date() })
            .where(eq(nsikuPaymentTransactions.id, payment.id))
        }
        return
      }

      if (status === 'TRADE_CLOSED' && ['pending', 'submitted'].includes(payment.status)) {
        await tx
          .update(nsikuPaymentTransactions)
          .set({ status: 'rejected', verifiedBy: 'paypay', verifiedAt: new Date(), updatedAt: new Date() })
          .where(eq(nsikuPaymentTransactions.id, payment.id))
      }
    })
  } catch (error) {
    // Devolver "fail" faz o PayPay repetir a notificação — útil para erros
    // transitórios de BD. Erros de negócio (promoção expirada, etc.) também
    // repetem, mas ficam registados para intervenção manual.
    console.error(JSON.stringify({ event: 'paypay.notify_processing_error', outTradeNo, message: error instanceof Error ? error.message : 'unknown' }))
    return new Response('fail', { status: 500 })
  }

  return new Response('success', { headers: { 'Content-Type': 'text/plain' } })
}