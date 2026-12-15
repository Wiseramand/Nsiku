import { createManualBankPayment, submitManualTransferDetails } from '@/app/workspace/billing/actions'

const notices: Record<string, string> = {
  'invalid-request': 'Selecione um plano e período válidos.',
  'subscription-exists': 'Já existe uma subscrição ativa, em teste ou pendente para este escritório.',
  'plan-unavailable': 'Este plano já não está disponível.',
  'price-unavailable': 'O preço escolhido ainda não está configurado ou não gera um valor pagável.',
  'promotion-unavailable': 'O código não está ativo ou fora do período de validade.',
  'promotion-full': 'O limite desta oferta já foi atingido.',
  'payment-error': 'Não foi possível criar a referência. Tente novamente ou contacte o suporte.',
  'payment-created': 'Pedido criado. A subscrição continua pendente até à confirmação do pagamento.',
  'transfer-details-invalid': 'Indique a referência bancária e confirme que a transferência foi efetuada.',
  'transfer-submit-error': 'Não foi possível submeter os dados da transferência.',
  'transfer-submitted': 'Transferência submetida para verificação. O acesso pago permanece pendente.',
}

type Plan = {
  id: string
  name: string
  description: string
  monthlyPriceKz: number | null
  annualPriceKz: number | null
  userLimit: number | null
  storageLimitMb: number | null
  aiMonthlyLimit: number | null
  includedModules: string[]
}

type Subscription = {
  id: string
  planId: string
  planName: string | null
  billingInterval: string
  status: string
  priceKz: number
  currency: string
  discountPercent: number
  currentPeriodStart: Date | null
  currentPeriodEnd: Date | null
  createdAt: Date
}

type Payment = {
  id: string
  subscriptionId: string | null
  reference: string
  provider: string
  amountKz: number
  currency: string
  status: string
  payerNote: string
  createdAt: Date
}

type Usage = {
  seatsUsed: number
  userLimit: number | null
  storageUsedMb: number
  storageLimitMb: number | null
  aiUsed: number
  aiLimit: number | null
}

function UsageMeter({ label, used, limit, format }: { label: string; used: number; limit: number | null; format: (value: number) => string }) {
  const percent = limit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0
  const nearLimit = limit !== null && limit > 0 && used / limit >= 0.9
  return (
    <div className="usage-meter">
      <div className="usage-meter-head"><span>{label}</span><strong>{format(used)}{limit !== null ? ` de ${format(limit)}` : ' · ilimitado'}</strong></div>
      {limit !== null && <div className="usage-meter-track" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={label}><span className={nearLimit ? 'usage-meter-fill--alert' : ''} style={{ width: `${percent}%` }} /></div>}
    </div>
  )
}

export function BillingCenter({
  firmName,
  plans,
  subscriptions,
  payments,
  result,
  billingState,
  graceEndsAt,
  usage,
}: {
  firmName: string
  plans: Plan[]
  subscriptions: Subscription[]
  payments: Payment[]
  result: string
  billingState: string
  graceEndsAt: Date | null
  usage: Usage
}) {
  const now = Date.now()
  const activeSubscription = subscriptions.find((subscription) => subscription.status === 'active' && (!subscription.currentPeriodEnd || subscription.currentPeriodEnd.getTime() > now))
  const expiredSubscription = subscriptions.find((subscription) => subscription.status === 'expired' || (subscription.status === 'active' && subscription.currentPeriodEnd !== null && subscription.currentPeriodEnd.getTime() <= now))
  const hasPending = subscriptions.some((subscription) => ['pending', 'trial', 'past_due'].includes(subscription.status))

  return (
    <div className="billing-page">
      <div className="workspace-heading">
        <div><span className="eyebrow">GESTÃO DO ESCRITÓRIO</span><h1>Plano e pagamentos</h1><p>Consulte o plano de {firmName} e acompanhe os pedidos de pagamento.</p></div>
        <span className="date-chip">AOA · KWANZA</span>
      </div>
      {result && notices[result] && <p className={`billing-notice${['invalid-request', 'subscription-exists', 'plan-unavailable', 'price-unavailable', 'promotion-unavailable', 'promotion-full', 'payment-error', 'transfer-details-invalid', 'transfer-submit-error'].includes(result) ? ' billing-notice--error' : ''}`} role="status">{notices[result]}</p>}
      <div className="billing-safety-note"><strong>Pagamentos manuais em preparação</strong><p>Não existe um provedor de pagamento ativo. Os dados bancários oficiais ainda não foram configurados; peça-os à equipa NSIKU antes de transferir. Nunca envie fundos para uma conta não confirmada.</p></div>
      {activeSubscription && <section className="billing-current-card"><div><span className="eyebrow">SUBSCRIÇÃO ATUAL</span><h2>{activeSubscription.planName ?? activeSubscription.planId}</h2><p>{activeSubscription.billingInterval === 'annual' ? 'Plano anual' : 'Plano mensal'} · {formatKz(activeSubscription.priceKz)} / {activeSubscription.billingInterval === 'annual' ? 'ano' : 'mês'}</p></div><span className="billing-state">Ativa até {formatDate(activeSubscription.currentPeriodEnd)}</span></section>}
      {expiredSubscription && !activeSubscription && <section className="billing-current-card billing-current-card--expired"><div><span className="eyebrow">SUBSCRIÇÃO EXPIRADA</span><h2>{expiredSubscription.planName ?? expiredSubscription.planId}</h2><p>{billingState === 'grace' && graceEndsAt ? `Período de tolerância até ${formatDate(graceEndsAt)}. Renove para manter o acesso do escritório.` : 'O período terminou. Gere um novo pedido de pagamento para reativar o plano.'}</p></div><span className="billing-state billing-state--expired">Renovação necessária</span></section>}
      <section className="billing-usage-card" aria-label="Utilização do plano">
        <div className="billing-panel-heading"><div><span className="eyebrow">UTILIZAÇÃO DO PLANO</span><h2>Limites deste mês</h2></div></div>
        <div className="usage-meters">
          <UsageMeter label="Utilizadores" used={usage.seatsUsed} limit={usage.userLimit} format={(value) => String(Math.round(value))} />
          <UsageMeter label="Armazenamento de ficheiros" used={usage.storageUsedMb} limit={usage.storageLimitMb} format={(value) => `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(value)} MB`} />
          <UsageMeter label="Análises IA (mês corrente)" used={usage.aiUsed} limit={usage.aiLimit} format={(value) => String(Math.round(value))} />
        </div>
      </section>
      <section className="billing-layout" aria-label="Planos e pedidos de pagamento">
        <div className="billing-panel">
          <div className="billing-panel-heading"><div><span className="eyebrow">PLANOS NSIKU</span><h2>Escolha a configuração do seu escritório</h2></div></div>
          {plans.length === 0 ? <div className="billing-empty">Não há planos disponíveis neste momento. Contacte a equipa NSIKU.</div> : <div className="billing-plan-list">{plans.map((plan) => <article className="billing-plan-card" key={plan.id}><div><h3>{plan.name}</h3><p>{plan.description || 'Recursos para o seu escritório jurídico.'}</p></div><strong>{plan.monthlyPriceKz === null ? 'Preço sob consulta' : `${formatKz(plan.monthlyPriceKz)} / mês`}</strong>{plan.annualPriceKz !== null && <small>{formatKz(plan.annualPriceKz)} / ano</small>}</article>)}</div>}
          <form action={createManualBankPayment} className="billing-request-form">
            <h3>Gerar referência de pagamento</h3>
            <label className="billing-field">Plano<select name="planId" required defaultValue=""><option value="" disabled>Escolha um plano</option>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</select></label>
            <label className="billing-field">Período<select name="billingInterval" required defaultValue="monthly"><option value="monthly">Mensal</option><option value="annual">Anual</option></select></label>
            <label className="billing-field">Código de parceiro fundador (opcional)<input name="promotionCode" maxLength={32} placeholder="Ex.: FUNDADORES10" /></label>
            <button className="button-primary" type="submit" disabled={plans.length === 0 || Boolean(activeSubscription) || hasPending}>Criar pedido pendente</button>
            <p>Gerar uma referência não confirma uma transferência nem ativa o plano. A equipa NSIKU terá de verificar o crédito recebido.</p>
          </form>
        </div>
        <div className="billing-panel">
          <div className="billing-panel-heading"><div><span className="eyebrow">HISTÓRICO</span><h2>Pedidos deste escritório</h2></div><span className="billing-count">{payments.length}</span></div>
          {payments.length === 0 ? <div className="billing-empty">Ainda não existem pedidos de pagamento.</div> : <div className="billing-payment-list">{payments.map((payment) => <article className="billing-payment-card" key={payment.id}>
            <div className="billing-payment-top"><code>{payment.reference}</code><span className={`billing-state billing-state--${payment.status}`}>{paymentStatus(payment.status)}</span></div>
            <div className="billing-payment-facts"><strong>{formatKz(payment.amountKz)} {payment.currency}</strong><span>Transferência bancária · {formatDate(payment.createdAt)}</span></div>
            {payment.payerNote && <p className="billing-payer-note">Referência indicada: {payment.payerNote}</p>}
            {payment.status === 'pending' && <form action={submitManualTransferDetails} className="billing-transfer-form"><input type="hidden" name="transactionId" value={payment.id} /><label className="billing-field">Referência da transferência<input name="payerNote" required minLength={3} maxLength={300} placeholder="Referência bancária ou observação" /></label><label className="billing-confirm-label"><input type="checkbox" name="transferMade" required /> Confirmo que já efetuei a transferência</label><button className="button-secondary" type="submit">Submeter para verificação</button></form>}
            {payment.status === 'submitted' && <p className="billing-review-note">A aguardar verificação administrativa. O acesso continua pendente.</p>}
          </article>)}</div>}
        </div>
      </section>
      <p className="billing-footnote">Os pagamentos e subscrições são registados no servidor e sempre vinculados ao escritório autenticado. A NSIKU não confirma pagamentos automaticamente nesta fase.</p>
    </div>
  )
}

function formatKz(amount: number) {
  return `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(amount)} Kz`
}

function formatDate(date: Date | null) {
  return date ? new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(date) : '—'
}

function paymentStatus(status: string) {
  const labels: Record<string, string> = { pending: 'Pendente', submitted: 'Em verificação', confirmed: 'Confirmado', rejected: 'Rejeitado', expired: 'Expirado' }
  return labels[status] ?? status
}
