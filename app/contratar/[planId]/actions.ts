'use server'

import { randomBytes, randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  lawFirmMemberships,
  lawFirmMemberProfiles,
  lawFirmRolePermissions,
  lawFirmRoles,
  lawFirms,
  nsikuFirmSubscriptions,
  nsikuPaymentTransactions,
  nsikuPlans,
  nsikuServiceContracts,
} from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'
import { getClientIp } from '@/lib/auth-middleware'
import { activateConfirmedPayment } from '@/lib/payments/activation'
import {
  createMulticaixaExpressOrder,
  createMulticaixaReferenceOrder,
  isPayPayConfigured,
  queryTrade,
} from '@/lib/payments/paypay'

class ActionError extends Error {}

function addMonth(start: Date) {
  const end = new Date(start)
  const day = end.getDate()
  end.setMonth(end.getMonth() + 1)
  if (end.getDate() !== day) end.setDate(0)
  return end
}

function addYear(start: Date) {
  const end = new Date(start)
  end.setFullYear(end.getFullYear() + 1)
  return end
}

export type IniciarContratoResult =
  | { ok: true; reference: string; transactionId: string; amountKz: number; firmId: string }
  | { ok: false; error: string }

export async function iniciarContrato(formData: FormData): Promise<IniciarContratoResult> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { ok: false, error: 'Sessão expirada. Por favor inicie sessão novamente.' }

  const planId = String(formData.get('planId') ?? '').trim().toLowerCase()
  const billingInterval = String(formData.get('billingInterval') ?? '').trim()
  const firmName = String(formData.get('firmName') ?? '').trim().replace(/\s+/g, ' ')
  const firmSlug = String(formData.get('firmSlug') ?? '').trim().toLowerCase()
  const promotionCode = String(formData.get('promotionCode') ?? '').trim().toUpperCase()

  if (!planId) return { ok: false, error: 'Plano inválido.' }
  if (!['monthly', 'annual'].includes(billingInterval)) return { ok: false, error: 'Período de faturação inválido.' }
  if (firmName.length < 2 || firmName.length > 120) return { ok: false, error: 'Indique um nome de escritório entre 2 e 120 caracteres.' }
  if (!/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(firmSlug)) return { ok: false, error: 'Identificador inválido: use letras minúsculas, números e hífen (mínimo 3 caracteres).' }

  const userId = session.user.id
  const email = session.user.email.trim().toLowerCase()

  let reference = ''
  let transactionId = ''
  let amountKz = 0
  let firmId = ''

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
      await tx.execute(sql`select set_config('app.user_email', ${email}, true)`)
      await tx.execute(sql`select set_config('app.onboarding', 'on', true)`)

      // Check the user has no existing firm membership
      const [existingMembership] = await tx
        .select({ id: lawFirmMemberships.id })
        .from(lawFirmMemberships)
        .where(eq(lawFirmMemberships.userId, userId))
        .limit(1)
      if (existingMembership) throw new ActionError('Esta conta já está associada a um escritório. Aceda ao espaço de trabalho.')

      // Validate plan
      const [plan] = await tx
        .select({
          id: nsikuPlans.id,
          monthlyPriceKz: nsikuPlans.monthlyPriceKz,
          annualPriceKz: nsikuPlans.annualPriceKz,
        })
        .from(nsikuPlans)
        .where(and(eq(nsikuPlans.id, planId), eq(nsikuPlans.isActive, true)))
        .limit(1)
      if (!plan) throw new ActionError('O plano seleccionado não está disponível.')

      const basePrice = billingInterval === 'annual' ? plan.annualPriceKz : plan.monthlyPriceKz
      if (!basePrice || basePrice < 1) throw new ActionError('Preço indisponível para o período seleccionado.')

      // Apply promotion if provided
      let discountPercent = 0
      let promotionId: string | null = null
      if (promotionCode) {
        const promoRow = await tx.execute(
          sql`select id, discount_percent from nsiku_promotions
              where upper(code) = upper(${promotionCode})
                and status = 'active'
                and (starts_at is null or starts_at <= now())
                and (ends_at is null or ends_at > now())
              limit 1`
        )
        const promoData = promoRow.rows[0] as { id: string; discount_percent: number } | undefined
        if (promoData) {
          promotionId = promoData.id
          discountPercent = promoData.discount_percent
        }
        // Se o código foi fornecido mas não é válido, avisamos o utilizador
        if (!promoData) throw new ActionError('Código promocional inválido ou expirado.')
      }

      const priceKz = Math.round(basePrice * (100 - discountPercent) / 100)
      amountKz = priceKz

      // Find or create service contract for the user's email
      const [existingContract] = await tx
        .select({ id: nsikuServiceContracts.id, planId: nsikuServiceContracts.planId })
        .from(nsikuServiceContracts)
        .where(and(
          sql`lower(${nsikuServiceContracts.email}) = ${email}`,
          eq(nsikuServiceContracts.status, 'active'),
          isNull(nsikuServiceContracts.firmId),
        ))
        .limit(1)

      let contractId: string
      if (existingContract) {
        contractId = existingContract.id
      } else {
        // Public checkout: create a contract on the fly for authenticated users
        const [newContract] = await tx
          .insert(nsikuServiceContracts)
          .values({
            email,
            planId,
            status: 'active',
            activatedBy: userId,
          })
          .returning({ id: nsikuServiceContracts.id })
        contractId = newContract.id
      }

      // Create the law firm
      const [firm] = await tx
        .insert(lawFirms)
        .values({ name: firmName, slug: firmSlug, plan: planId, createdBy: userId })
        .returning({ id: lawFirms.id })
      firmId = firm.id

      await tx.execute(sql`select set_config('app.tenant_id', ${firmId}, true)`)
      await tx.execute(sql`select set_config('app.manage_members', 'on', true)`)

      // Create firm admin membership
      await tx.insert(lawFirmMemberships).values({
        tenantId: firmId,
        userId,
        role: 'firm_admin',
      })

      // Create all 8 default roles and their permissions
      const roles = await tx
        .insert(lawFirmRoles)
        .values(defaultRoles.map(({ code, name: roleName, description }) => ({
          tenantId: firmId,
          code,
          name: roleName,
          description,
          isSystem: true,
        })))
        .returning({ id: lawFirmRoles.id, code: lawFirmRoles.code })

      const roleIds = new Map(roles.map(({ id, code }) => [code, id]))
      const roleGrants = defaultRoles.flatMap(({ code, permissionKeys }) =>
        permissionKeys.map((permissionKey) => ({
          tenantId: firmId,
          roleId: roleIds.get(code)!,
          permissionKey,
          granted: true,
        })),
      )
      await tx.insert(lawFirmRolePermissions).values(roleGrants)

      // Create member profile
      await tx.insert(lawFirmMemberProfiles).values({ tenantId: firmId, userId })

      // Mark service contract as consumed
      await tx
        .update(nsikuServiceContracts)
        .set({ status: 'consumed', firmId, consumedAt: new Date(), updatedAt: new Date() })
        .where(and(
          eq(nsikuServiceContracts.id, contractId),
          eq(nsikuServiceContracts.status, 'active'),
          isNull(nsikuServiceContracts.firmId),
        ))

      // Create subscription (pending until payment verified)
      const periodStart = new Date()
      const periodEnd = billingInterval === 'annual' ? addYear(periodStart) : addMonth(periodStart)
      const [subscription] = await tx
        .insert(nsikuFirmSubscriptions)
        .values({
          firmId,
          planId,
          billingInterval,
          status: 'pending',
          priceKz,
          currency: 'AOA',
          promotionId,
          discountPercent,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          createdBy: userId,
        })
        .returning({ id: nsikuFirmSubscriptions.id })

      // Generate payment reference and insert transaction
      reference = `NSK-${new Date().getFullYear()}-${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`
      const [txRecord] = await tx
        .insert(nsikuPaymentTransactions)
        .values({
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
        .returning({ id: nsikuPaymentTransactions.id })
      transactionId = txRecord.id
    })
  } catch (error) {
    const msg = error instanceof ActionError
      ? error.message
      : 'Não foi possível criar o espaço. O identificador pode já estar em uso.'
    return { ok: false, error: msg }
  }

  return { ok: true, reference, transactionId, amountKz, firmId }
}

export type SubmeterTransferenciaResult = { ok: true } | { ok: false; error: string }

export async function submeterTransferencia(formData: FormData): Promise<SubmeterTransferenciaResult> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { ok: false, error: 'Sessão expirada.' }

  const transactionId = String(formData.get('transactionId') ?? '').trim()
  const payerNote = String(formData.get('payerNote') ?? '').trim()
  const transferMade = formData.get('transferMade') === 'on'

  if (!/^[0-9a-f-]{36}$/i.test(transactionId)) return { ok: false, error: 'Referência de transacção inválida.' }
  if (payerNote.length < 3) return { ok: false, error: 'Indique a referência ou nota da transferência (mínimo 3 caracteres).' }
  if (!transferMade) return { ok: false, error: 'Confirme que efectuou a transferência.' }

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)

      const [payment] = await tx
        .select({ id: nsikuPaymentTransactions.id, firmId: nsikuPaymentTransactions.firmId })
        .from(nsikuPaymentTransactions)
        .where(and(
          eq(nsikuPaymentTransactions.id, transactionId),
          eq(nsikuPaymentTransactions.status, 'pending'),
        ))
        .limit(1)
      if (!payment) throw new ActionError('Transacção não encontrada ou já submetida.')

      // Verify the user owns this firm
      const [membership] = await tx
        .select({ id: lawFirmMemberships.id })
        .from(lawFirmMemberships)
        .where(and(
          eq(lawFirmMemberships.tenantId, payment.firmId),
          eq(lawFirmMemberships.userId, session.user.id),
        ))
        .limit(1)
      if (!membership) throw new ActionError('Não tem permissão para esta transacção.')

      await tx
        .update(nsikuPaymentTransactions)
        .set({ status: 'submitted', payerNote, updatedAt: new Date() })
        .where(and(
          eq(nsikuPaymentTransactions.id, payment.id),
          eq(nsikuPaymentTransactions.status, 'pending'),
        ))
    })
  } catch (error) {
    const msg = error instanceof ActionError
      ? error.message
      : 'Não foi possível registar a submissão. Tente novamente.'
    return { ok: false, error: msg }
  }

  return { ok: true }
}

// ─── Pagamento electrónico PayPay AO (Multicaixa Express / Referência) ────────

export type CriarPagamentoPayPayResult =
  | { ok: true; method: 'multicaixa_express' | 'multicaixa_reference'; entityId?: string; referenceId?: string }
  | { ok: false; error: string }

export async function criarPagamentoPayPay(formData: FormData): Promise<CriarPagamentoPayPayResult> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { ok: false, error: 'Sessão expirada. Por favor inicie sessão novamente.' }

  const transactionId = String(formData.get('transactionId') ?? '').trim()
  const method = String(formData.get('method') ?? '').trim()
  const phone = String(formData.get('phone') ?? '').replace(/\s+/g, '')

  if (!/^[0-9a-f-]{36}$/i.test(transactionId)) return { ok: false, error: 'Transacção inválida.' }
  if (!['express', 'reference'].includes(method)) return { ok: false, error: 'Método de pagamento inválido.' }
  if (method === 'express' && !/^9\d{8}$/.test(phone)) {
    return { ok: false, error: 'Indique o número de telemóvel associado ao Multicaixa Express (9 dígitos, começa por 9).' }
  }
  if (!isPayPayConfigured()) {
    return { ok: false, error: 'O pagamento electrónico ainda não está disponível. Use a transferência bancária.' }
  }

  const payerIp = ((await getClientIp()) || '127.0.0.1').slice(0, 32)

  try {
    let entityId: string | undefined
    let referenceId: string | undefined

    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)

      // Lock para impedir dois pedidos PayPay em simultâneo para a mesma transacção
      const [payment] = await tx
        .select()
        .from(nsikuPaymentTransactions)
        .where(eq(nsikuPaymentTransactions.id, transactionId))
        .limit(1)
        .for('update')
      if (!payment) throw new ActionError('Transacção não encontrada.')
      const retryAfterClose = payment.status === 'rejected' && payment.provider === 'paypay'
      if (payment.status !== 'pending' && !retryAfterClose) {
        throw new ActionError('Esta transacção já foi paga ou submetida.')
      }
      if (method === 'reference' && payment.amountKz < 1000) {
        throw new ActionError('O pagamento por Referência exige um montante mínimo de 1.000 Kz.')
      }

      const [membership] = await tx
        .select({ id: lawFirmMemberships.id })
        .from(lawFirmMemberships)
        .where(and(
          eq(lawFirmMemberships.tenantId, payment.firmId),
          eq(lawFirmMemberships.userId, session.user.id),
        ))
        .limit(1)
      if (!membership) throw new ActionError('Não tem permissão para esta transacção.')

      const outTradeNo = `NSK${Date.now()}${randomBytes(6).toString('hex')}`
      const orderInput = {
        outTradeNo,
        amountKz: payment.amountKz,
        payerIp,
        subject: `Subscricao NSIKU ${payment.reference}`,
      }
      const result = method === 'express'
        ? await createMulticaixaExpressOrder({ ...orderInput, phone })
        : await createMulticaixaReferenceOrder(orderInput)
      if (!result.ok) {
        console.warn(JSON.stringify({ event: 'paypay.create_order_failed', code: result.code, message: result.message, transactionId }))
        throw new ActionError(
          result.code === 'NETWORK'
            ? 'Não foi possível contactar o serviço de pagamento. Tente novamente.'
            : 'O serviço de pagamento recusou o pedido. Tente novamente ou use a transferência bancária.',
        )
      }

      entityId = result.biz.entity_id
      referenceId = result.biz.reference_id
      if (method === 'reference' && (!entityId || !referenceId)) {
        throw new ActionError('O serviço de pagamento não devolveu a entidade/referência. Tente novamente.')
      }

      await tx
        .update(nsikuPaymentTransactions)
        .set({
          provider: 'paypay',
          method: method === 'express' ? 'multicaixa_express' : 'multicaixa_reference',
          providerOrderNo: outTradeNo,
          externalTransactionId: result.biz.trade_no,
          paymentDetails: {
            entityId: entityId ?? null,
            referenceId: referenceId ?? null,
            phone: method === 'express' ? phone : null,
          },
          status: 'pending',
          updatedAt: new Date(),
        })
        .where(eq(nsikuPaymentTransactions.id, payment.id))
    })

    return {
      ok: true,
      method: method === 'express' ? 'multicaixa_express' : 'multicaixa_reference',
      entityId,
      referenceId,
    }
  } catch (error) {
    const msg = error instanceof ActionError
      ? error.message
      : 'Não foi possível iniciar o pagamento. Tente novamente.'
    return { ok: false, error: msg }
  }
}

export type ConsultarPagamentoResult =
  | { ok: true; status: 'pending' | 'confirmed' | 'closed' }
  | { ok: false; error: string }

export async function consultarPagamentoPayPay(formData: FormData): Promise<ConsultarPagamentoResult> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { ok: false, error: 'Sessão expirada.' }

  const transactionId = String(formData.get('transactionId') ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(transactionId)) return { ok: false, error: 'Transacção inválida.' }

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)

      const [payment] = await tx
        .select()
        .from(nsikuPaymentTransactions)
        .where(eq(nsikuPaymentTransactions.id, transactionId))
        .limit(1)
      if (!payment || payment.provider !== 'paypay' || !payment.providerOrderNo) {
        throw new ActionError('Pagamento electrónico não encontrado.')
      }

      const [membership] = await tx
        .select({ id: lawFirmMemberships.id })
        .from(lawFirmMemberships)
        .where(and(
          eq(lawFirmMemberships.tenantId, payment.firmId),
          eq(lawFirmMemberships.userId, session.user.id),
        ))
        .limit(1)
      if (!membership) throw new ActionError('Não tem permissão para esta transacção.')

      if (payment.status === 'confirmed') return { ok: true as const, status: 'confirmed' as const }

      const result = await queryTrade(payment.providerOrderNo)
      if (!result.ok) {
        return { ok: false as const, error: 'Não foi possível consultar o pagamento. Tente novamente.' }
      }

      const tradeStatus = result.biz.status
      if (tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED') {
        const paidKz = Math.round(Number.parseFloat(result.biz.amount ?? '0'))
        if (paidKz !== payment.amountKz) {
          console.error(JSON.stringify({ event: 'paypay.amount_mismatch', transactionId, expected: payment.amountKz, paid: paidKz }))
          throw new ActionError('O montante pago não corresponde ao valor da subscrição. Contacte o suporte NSIKU.')
        }
        await activateConfirmedPayment(tx, payment.id, {
          verifiedBy: 'paypay',
          verificationMethod: 'trade_query',
          auditAction: 'payment.paypay.confirmed',
        })
        return { ok: true as const, status: 'confirmed' as const }
      }
      if (tradeStatus === 'TRADE_CLOSED') {
        if (payment.status !== 'confirmed') {
          await tx
            .update(nsikuPaymentTransactions)
            .set({ status: 'rejected', verifiedBy: 'paypay', verifiedAt: new Date(), updatedAt: new Date() })
            .where(eq(nsikuPaymentTransactions.id, payment.id))
        }
        return { ok: true as const, status: 'closed' as const }
      }
      return { ok: true as const, status: 'pending' as const }
    })
  } catch (error) {
    const msg = error instanceof ActionError
      ? error.message
      : 'Não foi possível consultar o pagamento. Tente novamente.'
    return { ok: false, error: msg }
  }
}
