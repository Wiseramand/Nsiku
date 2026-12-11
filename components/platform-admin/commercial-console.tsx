import { reviewManualPayment, savePlan, savePromotion, updatePromotionStatus } from '@/app/platform-admin/actions'

const availableModules = [
  ['cases', 'Processos'],
  ['clients', 'Clientes'],
  ['documents', 'Documentos'],
  ['finance', 'Financeiro'],
  ['calendar', 'Agenda'],
  ['tasks', 'Tarefas'],
  ['portal', 'Portal do cliente'],
  ['intelligence', 'NSIKU Intelligence'],
] as const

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
  isActive: boolean
}

type Promotion = {
  id: string
  code: string
  name: string
  description: string
  discountPercent: number
  discountMonths: number
  maxFirms: number | null
  benefits: string[]
  status: string
  startsAt: Date | null
  endsAt: Date | null
  usedCount: number
}

type Subscription = {
  id: string
  firmName: string
  planName: string | null
  billingInterval: string
  status: string
  priceKz: number
  currency: string
  createdAt: Date
}

type PaymentTransaction = {
  id: string
  firmName: string
  reference: string
  provider: string
  method: string
  amountKz: number
  currency: string
  status: string
  payerNote: string
  createdAt: Date
}

type Metrics = {
  activeSubscriptions: number
  trials: number
  pendingPayments: number
  expiringSoon: number
  promotionalSubscriptions: number
  conversionRate: number
}

export function PlatformAdminConsole({
  plans,
  promotions,
  subscriptions,
  paymentTransactions,
  metrics,
}: {
  plans: Plan[]
  promotions: Promotion[]
  subscriptions: Subscription[]
  paymentTransactions: PaymentTransaction[]
  metrics: Metrics
}) {
  return (
    <div className="platform-admin-sections">
      <section className="platform-admin-section" aria-labelledby="plans-title">
        <div className="platform-section-heading"><div><span className="eyebrow">CATÁLOGO COMERCIAL</span><h2 id="plans-title">Planos e limites</h2><p>Configure os preços em kwanzas e os recursos incluídos em cada nível.</p></div><span className="platform-count">{plans.length} planos</span></div>
        {plans.length === 0 ? (
          <div className="platform-empty"><strong>O catálogo ainda está vazio.</strong><p>Crie os quatro planos iniciais previstos para o lançamento e defina limites antes de os oferecer aos escritórios.</p></div>
        ) : (
          <div className="platform-plan-grid">
            {plans.map((plan) => <PlanEditor key={plan.id} plan={plan} />)}
          </div>
        )}
        {plans.length < 4 && <PlanEditor plan={null} />}
      </section>

      <section className="platform-admin-section" aria-labelledby="founders-title">
        <div className="platform-section-heading"><div><span className="eyebrow">PROGRAMA DE PARCEIROS FUNDADORES</span><h2 id="founders-title">Ofertas de lançamento</h2><p>Crie rascunhos e ative-os apenas depois de aprovar as condições.</p></div><span className="platform-count">{promotions.length} ofertas</span></div>
        <div className="platform-offer-layout">
          <form action={savePromotion} className="platform-form-card">
            <h3>Nova oferta</h3><p className="platform-form-note">Pré-configuração sugerida: 10 escritórios, 40% de desconto durante 12 meses.</p>
            <div className="platform-field-grid">
              <label className="platform-field">Nome<input name="name" defaultValue="Parceiros Fundadores" required maxLength={100} /></label>
              <label className="platform-field">Código<input name="code" defaultValue="FUNDADORES10" required maxLength={32} pattern="[A-Za-z0-9-]{2,32}" /></label>
              <label className="platform-field">Desconto (%)<input name="discountPercent" type="number" min="0" max="100" defaultValue="40" required /></label>
              <label className="platform-field">Duração (meses)<input name="discountMonths" type="number" min="1" max="120" defaultValue="12" required /></label>
              <label className="platform-field">Limite de escritórios<input name="maxFirms" type="number" min="1" defaultValue="10" /></label>
              <label className="platform-field">Início<input name="startsAt" type="datetime-local" /></label>
              <label className="platform-field">Fim<input name="endsAt" type="datetime-local" /></label>
            </div>
            <label className="platform-field">Descrição<textarea name="description" rows={2} defaultValue="Condições especiais para os primeiros escritórios parceiros da NSIKU." maxLength={500} /></label>
            <label className="platform-field">Benefícios <span className="platform-field-hint">Um benefício por linha</span><textarea name="benefits" rows={4} defaultValue={'Onboarding assistido\nFormação inicial da equipa\nSuporte prioritário\nCondições especiais de renovação'} maxLength={1200} /></label>
            <button type="submit" className="platform-button">Guardar como rascunho</button>
          </form>
          <div className="platform-offer-list">
            {promotions.length === 0 ? <div className="platform-empty"><strong>Sem ofertas criadas.</strong><p>A primeira oferta será guardada em rascunho; nenhum benefício fica disponível até aprovação.</p></div> : promotions.map((promotion) => (
              <article className="platform-offer-card" key={promotion.id}>
                <div className="platform-offer-top"><span className={`platform-status platform-status--${promotion.status}`}>{promotion.status === 'active' ? 'Ativa' : promotion.status === 'suspended' ? 'Suspensa' : promotion.status === 'expired' ? 'Expirada' : 'Rascunho'}</span><code>{promotion.code}</code></div>
                <h3>{promotion.name}</h3><p>{promotion.description || 'Sem descrição.'}</p>
                <div className="platform-offer-facts"><span><strong>{promotion.discountPercent}%</strong> · {promotion.discountMonths} meses</span><span><strong>{promotion.usedCount}</strong> aplicações{promotion.maxFirms ? ` / ${promotion.maxFirms}` : ''}</span></div>
                {promotion.benefits.length > 0 && <ul className="platform-benefit-list">{promotion.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>}
                {promotion.status !== 'expired' && <form action={updatePromotionStatus} className="platform-inline-form"><input type="hidden" name="promotionId" value={promotion.id} /><button type="submit" name="status" value={promotion.status === 'active' ? 'suspended' : 'active'} className="platform-button platform-button--quiet">{promotion.status === 'active' ? 'Suspender oferta' : 'Aprovar e ativar'}</button></form>}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="platform-admin-section" aria-labelledby="subscriptions-title">
        <div className="platform-section-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2 id="subscriptions-title">Subscrições e pagamentos</h2><p>Registos existentes no Neon; esta vista não confirma liquidação bancária.</p></div></div>
        <div className="platform-subscription-summary"><span>{metrics.activeSubscriptions} ativas</span><span>{metrics.trials} em teste</span><span>{metrics.pendingPayments} pagamentos por verificar</span><span>{metrics.expiringSoon} a expirar</span></div>
        <div className="platform-table-wrap">
          <table className="platform-table"><thead><tr><th>Escritório</th><th>Plano</th><th>Período</th><th>Valor</th><th>Estado</th></tr></thead><tbody>
            {subscriptions.length === 0 ? <tr><td colSpan={5} className="platform-table-empty">Ainda não existem subscrições registadas.</td></tr> : subscriptions.map((subscription) => <tr key={subscription.id}><td>{subscription.firmName}</td><td>{subscription.planName ?? subscription.id.slice(0, 8)}</td><td>{subscription.billingInterval === 'annual' ? 'Anual' : 'Mensal'}</td><td>{formatKz(subscription.priceKz)} <small>{subscription.currency}</small></td><td><span className={`platform-status platform-status--${subscription.status}`}>{statusLabel(subscription.status)}</span></td></tr>)}
          </tbody></table>
        </div>
        <p className="platform-footnote">Apenas pagamentos confirmados por um provedor validado poderão ativar subscrições. Integrações EMIS, AppyPay e IZI Pay continuam por validar.</p>
        <div className="platform-payment-history">
          <h3>Histórico de transações</h3>
          <div className="platform-table-wrap"><table className="platform-table"><thead><tr><th>Referência</th><th>Escritório</th><th>Provedor</th><th>Valor</th><th>Estado</th><th>Registado</th><th>Revisão</th></tr></thead><tbody>
            {paymentTransactions.length === 0 ? <tr><td colSpan={7} className="platform-table-empty">Ainda não existem transações.</td></tr> : paymentTransactions.map((payment) => <tr key={payment.id}><td><span className="platform-reference-cell"><strong>{payment.reference}</strong>{payment.payerNote && <small>Nota: {payment.payerNote}</small>}</span></td><td>{payment.firmName}</td><td>{providerLabel(payment.provider)}</td><td>{formatKz(payment.amountKz)} <small>{payment.currency}</small></td><td><span className={`platform-status platform-status--${payment.status}`}>{paymentStatusLabel(payment.status)}</span></td><td>{formatDate(payment.createdAt)}</td><td>{payment.provider === 'manual_bank' && payment.method === 'bank_transfer' && ['pending', 'submitted'].includes(payment.status) ? <div className="platform-review-actions">{payment.status === 'submitted' && <form action={reviewManualPayment}><input type="hidden" name="transactionId" value={payment.id} /><button className="platform-button platform-button--quiet" type="submit" name="decision" value="confirm" title="Confirme apenas depois de verificar a entrada no extrato bancário">Confirmar crédito</button></form>}<form action={reviewManualPayment}><input type="hidden" name="transactionId" value={payment.id} /><button className="platform-review-reject" type="submit" name="decision" value="reject">Rejeitar</button></form></div> : '—'}</td></tr>)}
          </tbody></table></div>
        </div>
      </section>
    </div>
  )
}

function PlanEditor({ plan }: { plan: Plan | null }) {
  const id = plan?.id ?? ''
  return (
    <form action={savePlan} className="platform-plan-card">
      <div className="platform-plan-card-top"><div><span className="platform-plan-code">{plan ? plan.id : 'NOVO PLANO'}</span><h3>{plan?.name ?? 'Adicionar plano'}</h3></div><label className="platform-switch"><input type="checkbox" name="isActive" defaultChecked={plan?.isActive ?? true} /><span>Disponível</span></label></div>
      {plan && <input type="hidden" name="id" value={id} />}
      <div className="platform-field-grid">
        <label className="platform-field">Identificador<input name={plan ? undefined : 'id'} defaultValue={id} required maxLength={48} pattern="[a-z0-9][a-z0-9-]{1,47}" disabled={Boolean(plan)} /></label>
        <label className="platform-field">Nome<input name="name" defaultValue={plan?.name ?? ''} required minLength={2} maxLength={80} /></label>
        <label className="platform-field">Mensal (Kz)<input name="monthlyPriceKz" type="number" min="0" step="1" defaultValue={plan?.monthlyPriceKz ?? ''} /></label>
        <label className="platform-field">Anual (Kz)<input name="annualPriceKz" type="number" min="0" step="1" defaultValue={plan?.annualPriceKz ?? ''} /></label>
        <label className="platform-field">Limite de utilizadores<input name="userLimit" type="number" min="0" step="1" defaultValue={plan?.userLimit ?? ''} /></label>
        <label className="platform-field">Armazenamento (MB)<input name="storageLimitMb" type="number" min="0" step="1" defaultValue={plan?.storageLimitMb ?? ''} /></label>
        <label className="platform-field">Uso mensal de IA<input name="aiMonthlyLimit" type="number" min="0" step="1" defaultValue={plan?.aiMonthlyLimit ?? ''} /></label>
      </div>
      <label className="platform-field">Descrição<textarea name="description" rows={2} defaultValue={plan?.description ?? ''} maxLength={500} /></label>
      <fieldset className="platform-module-set"><legend>Módulos incluídos</legend><div className="platform-module-grid">{availableModules.map(([value, label]) => <label key={value}><input type="checkbox" name="includedModules" value={value} defaultChecked={plan?.includedModules.includes(value) ?? false} /><span>{label}</span></label>)}</div></fieldset>
      <button type="submit" className="platform-button">{plan ? 'Guardar alterações' : 'Criar plano'}</button>
    </form>
  )
}

function formatKz(amount: number) {
  return `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(amount)} Kz`
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    active: 'Ativa', trial: 'Teste', pending: 'Pendente', past_due: 'Em atraso',
    suspended: 'Suspensa', cancelled: 'Cancelada', expired: 'Expirada',
  }
  return labels[status] ?? status
}

function providerLabel(provider: string) {
  const labels: Record<string, string> = {
    manual_bank: 'Transferência bancária',
    emis_gpo: 'EMIS GPO',
    appypay: 'AppyPay',
    izi_pay: 'IZI Pay',
  }
  return labels[provider] ?? provider
}

function paymentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: 'Pendente',
    submitted: 'Submetido',
    verified: 'Verificado',
    confirmed: 'Confirmado',
    rejected: 'Rejeitado',
    failed: 'Falhou',
    cancelled: 'Cancelado',
  }
  return labels[status] ?? status
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(date)
}
