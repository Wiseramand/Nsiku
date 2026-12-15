import Link from 'next/link'
import { and, count, countDistinct, desc, eq, gte, inArray, isNotNull, lte, sql } from 'drizzle-orm'
import { PlatformAdminConsole } from '@/components/platform-admin/commercial-console'
import { AdminLayout } from '@/components/platform-admin/admin-layout'
import { MetricCard } from '@/components/platform-admin/metric-card'
import { db } from '@/lib/db'
import {
  lawFirms,
  nsikuFirmSubscriptions,
  nsikuPaymentTransactions,
  nsikuPlans,
  nsikuPromotions,
} from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'
import {
  TrendingUp,
  Building2,
  CheckCircle2,
  AlertCircle,
  Clock,
  DollarSign,
  Percent,
  HeadphonesIcon,
} from 'lucide-react'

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
    <AdminLayout admin={admin}>
      <div className="p-6 lg:p-8 space-y-6">

        {/* Page header */}
        <div>
          <span className="eyebrow"><span className="eyebrow-line" />CENTRO DE GESTÃO</span>
          <h1 className="workspace-heading" style={{ fontFamily: 'Georgia, serif', fontSize: 'clamp(28px,3.5vw,38px)', fontWeight: 400, letterSpacing: '-0.03em', margin: '14px 0 7px' }}>
            Plataforma NSIKU.
          </h1>
          <p style={{ fontSize: 12, color: '#7e7b73' }}>
            Planos, promoções, subscrições e indicadores comerciais.
          </p>
        </div>

        {/* Result notification */}
        {result && notices[result] && (
          <div
            className={`rounded-2xl p-4 text-sm font-medium ${
              result.endsWith('error') || result.endsWith('invalid') || result.endsWith('reached')
                ? 'bg-red-500/10 border border-red-500/25 text-red-400'
                : 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-400'
            }`}
            role="status"
          >
            {notices[result]}
          </div>
        )}

        {/* Primary KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            title="MRR Prevista"
            value={formatKz(metrics.monthlyRecurringRevenue)}
            subtitle="Estimativa mensal recorrente"
            icon={DollarSign}
            color="gold"
          />
          <MetricCard
            title="ARR Prevista"
            value={formatKz(metrics.annualRecurringRevenue)}
            subtitle="Projeção anual da MRR"
            icon={TrendingUp}
            color="green"
          />
          <MetricCard
            title="Escritórios"
            value={metrics.firms}
            subtitle={`${metrics.activeSubscriptions} subscrições ativas`}
            icon={Building2}
            color="ink"
          />
          <MetricCard
            title="Conversão"
            value={`${metrics.conversionRate}%`}
            subtitle="Teste → subscrição ativa"
            icon={Percent}
            color="amber"
          />
        </div>

        {/* Secondary KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            title="Subscrições ativas"
            value={metrics.activeSubscriptions}
            subtitle={`${metrics.trials} em período de teste`}
            icon={CheckCircle2}
            color="green"
          />
          <MetricCard
            title="Pagamentos pendentes"
            value={metrics.pendingPayments}
            subtitle="Aguardam confirmação manual"
            icon={Clock}
            color="amber"
          />
          <MetricCard
            title="A expirar em 30 dias"
            value={metrics.expiringSoon}
            subtitle="Subscrições ativas próximas do fim"
            icon={AlertCircle}
            color="red"
          />
          <MetricCard
            title="Com promoção"
            value={metrics.promotionalSubscriptions}
            subtitle={`${metrics.churnedThisMonth} canceladas este mês`}
            icon={HeadphonesIcon}
            color="gold"
          />
        </div>

        {/* Quick links */}
        <div className="flex flex-wrap gap-3">
          <Link href="/platform-admin/support" className="button-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 16px', border: '1px solid var(--nsiku-border)', borderRadius: 4, background: '#fffefa', color: '#7e7b73', fontSize: 11, fontWeight: 600, textDecoration: 'none' }}>
            <HeadphonesIcon className="h-4 w-4" />
            Centro de suporte
          </Link>
        </div>

        {/* Main console */}
        <PlatformAdminConsole
          plans={plans}
          promotions={promotions.map((promotion) => ({ ...promotion, usedCount: usageByPromotion.get(promotion.id) ?? 0 }))}
          subscriptions={recentSubscriptions}
          paymentTransactions={recentTransactions}
          metrics={metrics}
        />

      </div>
    </AdminLayout>
  )
}

function formatKz(amount: number) {
  return `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(amount)} Kz`
}
