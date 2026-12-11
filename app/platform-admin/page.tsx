import Link from 'next/link'
import { and, count, countDistinct, desc, eq, gte, inArray, isNotNull, lte, sql } from 'drizzle-orm'
import { PlatformAdminConsole } from '@/components/platform-admin/commercial-console'
import { db } from '@/lib/db'
import {
  lawFirms,
  nsikuFirmSubscriptions,
  nsikuPaymentTransactions,
  nsikuPlans,
  nsikuPromotions,
} from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'

export const metadata = { title: 'Administração comercial | NSIKU' }

const notices: Record<string, string> = {
  'plan-invalid': 'Revise os campos do plano. Os valores devem ser inteiros não negativos.',
  'plan-save-error': 'Não foi possível guardar o plano. Verifique se o identificador já existe.',
  'plan-saved': 'Plano guardado com sucesso.',
  'promotion-invalid': 'Revise o código, desconto, período e limite de escritórios da oferta.',
  'promotion-save-error': 'Não foi possível guardar a oferta. O código pode já estar em uso.',
  'promotion-saved': 'Oferta criada como rascunho. Aprove-a ao ativá-la.',
  'promotion-status-error': 'Não foi possível alterar o estado da oferta.',
  'promotion-status-updated': 'Estado da oferta atualizado.',
  'payment-review-invalid': 'Pedido de revisão de pagamento inválido.',
  'payment-review-error': 'Não foi possível rever este pagamento. Confirme que continua pendente de verificação.',
  'payment-verified': 'Pagamento confirmado após verificação manual. A subscrição foi ativada.',
  'payment-rejected': 'Pagamento rejeitado; a subscrição permanece inativa.',
  'payment-promotion-cap-reached': 'O limite da oferta foi alcançado antes da confirmação deste pagamento.',
  'payment-promotion-invalid': 'A oferta deixou de estar válida; a subscrição não foi ativada.',
}

export default async function PlatformAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>
}) {
  const admin = await requirePlatformAdmin()
  const { result } = await searchParams
  const now = new Date()
  const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [
    firmCountRows,
    activeRows,
    trialRows,
    pendingRows,
    expiringRows,
    churnRows,
    promoSubscriptionRows,
    revenueRows,
    plans,
    promotions,
    recentSubscriptions,
    recentTransactions,
  ] = await Promise.all([
    db.select({ total: count() }).from(lawFirms),
    db.select({ total: count() }).from(nsikuFirmSubscriptions).where(eq(nsikuFirmSubscriptions.status, 'active')),
    db.select({ total: count() }).from(nsikuFirmSubscriptions).where(eq(nsikuFirmSubscriptions.status, 'trial')),
    db.select({ total: count() }).from(nsikuPaymentTransactions).where(inArray(nsikuPaymentTransactions.status, ['pending', 'submitted'])),
    db.select({ total: count() }).from(nsikuFirmSubscriptions).where(and(
      eq(nsikuFirmSubscriptions.status, 'active'),
      gte(nsikuFirmSubscriptions.currentPeriodEnd, now),
      lte(nsikuFirmSubscriptions.currentPeriodEnd, thirtyDays),
    )),
    db.select({ total: count() }).from(nsikuFirmSubscriptions).where(and(
      eq(nsikuFirmSubscriptions.status, 'cancelled'),
      gte(nsikuFirmSubscriptions.updatedAt, thirtyDaysAgo),
    )),
    db.select({ total: count() }).from(nsikuFirmSubscriptions).where(and(
      eq(nsikuFirmSubscriptions.status, 'active'), isNotNull(nsikuFirmSubscriptions.promotionId),
    )),
    db.select({ value: sql<string>`COALESCE(SUM(CASE WHEN ${nsikuFirmSubscriptions.billingInterval} = 'annual' THEN ${nsikuFirmSubscriptions.priceKz} / 12.0 ELSE ${nsikuFirmSubscriptions.priceKz} END), 0)::text` })
      .from(nsikuFirmSubscriptions).where(eq(nsikuFirmSubscriptions.status, 'active')),
    db.select().from(nsikuPlans).orderBy(nsikuPlans.monthlyPriceKz, nsikuPlans.name),
    db.select().from(nsikuPromotions).orderBy(desc(nsikuPromotions.createdAt)),
    db.select({
      id: nsikuFirmSubscriptions.id,
      firmName: lawFirms.name,
      planName: nsikuPlans.name,
      billingInterval: nsikuFirmSubscriptions.billingInterval,
      status: nsikuFirmSubscriptions.status,
      priceKz: nsikuFirmSubscriptions.priceKz,
      currency: nsikuFirmSubscriptions.currency,
      createdAt: nsikuFirmSubscriptions.createdAt,
    }).from(nsikuFirmSubscriptions)
      .innerJoin(lawFirms, eq(lawFirms.id, nsikuFirmSubscriptions.firmId))
      .leftJoin(nsikuPlans, eq(nsikuPlans.id, nsikuFirmSubscriptions.planId))
      .orderBy(desc(nsikuFirmSubscriptions.createdAt)).limit(8),
    db.select({
      id: nsikuPaymentTransactions.id,
      firmName: lawFirms.name,
      reference: nsikuPaymentTransactions.reference,
      payerNote: nsikuPaymentTransactions.payerNote,
      provider: nsikuPaymentTransactions.provider,
      method: nsikuPaymentTransactions.method,
      amountKz: nsikuPaymentTransactions.amountKz,
      currency: nsikuPaymentTransactions.currency,
      status: nsikuPaymentTransactions.status,
      createdAt: nsikuPaymentTransactions.createdAt,
    }).from(nsikuPaymentTransactions)
      .innerJoin(lawFirms, eq(lawFirms.id, nsikuPaymentTransactions.firmId))
      .orderBy(desc(nsikuPaymentTransactions.createdAt)).limit(8),
  ])

  const promotionUsage = promotions.length
    ? await db.select({ promotionId: nsikuFirmSubscriptions.promotionId, total: countDistinct(nsikuFirmSubscriptions.firmId) })
      .from(nsikuFirmSubscriptions)
      .where(inArray(nsikuFirmSubscriptions.promotionId, promotions.map(({ id }) => id)))
      .groupBy(nsikuFirmSubscriptions.promotionId)
    : []
  const usageByPromotion = new Map(promotionUsage.map(({ promotionId, total }) => [promotionId, total]))
  const monthlyRecurringRevenue = Number(revenueRows[0]?.value ?? 0)
  const metrics = {
    firms: firmCountRows[0]?.total ?? 0,
    activeSubscriptions: activeRows[0]?.total ?? 0,
    trials: trialRows[0]?.total ?? 0,
    pendingPayments: pendingRows[0]?.total ?? 0,
    expiringSoon: expiringRows[0]?.total ?? 0,
    churnedThisMonth: churnRows[0]?.total ?? 0,
    promotionalSubscriptions: promoSubscriptionRows[0]?.total ?? 0,
    monthlyRecurringRevenue,
    annualRecurringRevenue: monthlyRecurringRevenue * 12,
    conversionRate: (activeRows[0]?.total ?? 0) + (trialRows[0]?.total ?? 0) > 0
      ? Math.round((activeRows[0]?.total ?? 0) / ((activeRows[0]?.total ?? 0) + (trialRows[0]?.total ?? 0)) * 100)
      : 0,
  }

  return (
    <main className="platform-admin-page">
      <header className="platform-admin-topbar">
        <span className="platform-admin-brand"><span className="platform-admin-monogram">N</span><span>NSIKU <small>ADMINISTRAÇÃO DA PLATAFORMA</small></span></span>
        <div className="platform-admin-identity"><span>{admin.name}</span><Link href="/workspace">Voltar ao espaço</Link></div>
      </header>
      <div className="platform-admin-content">
        <div className="platform-admin-heading">
          <div><span className="eyebrow">CENTRO DE GESTÃO · FASE COMERCIAL</span><h1>Uma plataforma, sob controlo.</h1><p>Planos, parceiros fundadores e indicadores comerciais da NSIKU.</p></div>
          <span className="platform-admin-mode"><i /> PAGAMENTOS REAIS DESATIVADOS</span>
        </div>
        {result && notices[result] && <p className={`platform-admin-notice${result.endsWith('error') || result.endsWith('invalid') || result.endsWith('reached') ? ' platform-admin-notice--error' : ''}`} role="status">{notices[result]}</p>}
        <section className="platform-metrics" aria-label="Indicadores comerciais">
          <article className="platform-metric platform-metric--featured"><span>MRR prevista</span><strong>{formatKz(metrics.monthlyRecurringRevenue)}</strong><small>Estimativa; não representa receita liquidada</small></article>
          <article className="platform-metric"><span>ARR prevista</span><strong>{formatKz(metrics.annualRecurringRevenue)}</strong><small>Projeção da MRR atual</small></article>
          <article className="platform-metric"><span>Escritórios registados</span><strong>{metrics.firms}</strong><small>Todos os estados</small></article>
          <article className="platform-metric"><span>Subscrições ativas</span><strong>{metrics.activeSubscriptions}</strong><small>{metrics.trials} em período experimental</small></article>
          <article className="platform-metric"><span>Pagamentos pendentes</span><strong>{metrics.pendingPayments}</strong><small>Sem confirmação automática</small></article>
          <article className="platform-metric"><span>Expiram em 30 dias</span><strong>{metrics.expiringSoon}</strong><small>Subscrições ativas</small></article>
          <article className="platform-metric"><span>Ofertas aplicadas</span><strong>{metrics.promotionalSubscriptions}</strong><small>{metrics.churnedThisMonth} canceladas nos últimos 30 dias</small></article>
          <article className="platform-metric"><span>Conversão teste → ativa</span><strong>{metrics.conversionRate}%</strong><small>Entre subscrições ativas e em teste</small></article>
        </section>
        <p className="platform-admin-caution">O ambiente Stripe permanece apenas para testes. Nenhuma cobrança é iniciada nem uma subscrição ativada por este painel.</p>
        <Link className="button-secondary admin-support-link" href="/platform-admin/support">Abrir centro de suporte <span aria-hidden="true">→</span></Link>
        <PlatformAdminConsole
          plans={plans}
          promotions={promotions.map((promotion) => ({ ...promotion, usedCount: usageByPromotion.get(promotion.id) ?? 0 }))}
          subscriptions={recentSubscriptions}
          paymentTransactions={recentTransactions}
          metrics={metrics}
        />
      </div>
    </main>
  )
}

function formatKz(amount: number) {
  return `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(amount)} Kz`
}
