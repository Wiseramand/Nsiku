'use client'

import { reviewManualPayment, savePlan, savePromotion, updatePromotionStatus } from '@/app/platform-admin/actions'
import { StatusBadge } from './status-badge'
import { Check, X, Package, Tag, CreditCard, Plus, Calendar, Users, Database, Zap, BarChart3 } from 'lucide-react'
import { useState } from 'react'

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
  id: string; name: string; description: string
  monthlyPriceKz: number | null; annualPriceKz: number | null
  userLimit: number | null; storageLimitMb: number | null; aiMonthlyLimit: number | null
  includedModules: string[]; isActive: boolean
}

type Promotion = {
  id: string; code: string; name: string; description: string
  discountPercent: number; discountMonths: number; maxFirms: number | null
  benefits: string[]; status: string
  startsAt: Date | null; endsAt: Date | null; usedCount: number
}

type Subscription = {
  id: string; firmName: string; planName: string | null
  billingInterval: string; status: string; priceKz: number; currency: string; createdAt: Date
}

type PaymentTransaction = {
  id: string; firmName: string; reference: string; provider: string
  method: string; amountKz: number; currency: string; status: string
  payerNote: string; createdAt: Date
}

type Metrics = {
  activeSubscriptions: number; trials: number; pendingPayments: number
  expiringSoon: number; promotionalSubscriptions: number; conversionRate: number
}

const TABS = [
  { id: 'plans',         label: 'Planos',       icon: Package },
  { id: 'promotions',    label: 'Promoções',     icon: Tag },
  { id: 'subscriptions', label: 'Subscrições',   icon: BarChart3 },
  { id: 'payments',      label: 'Pagamentos',    icon: CreditCard },
]

/* ─── ROOT ─────────────────────────────────────────────────── */

export function PlatformAdminConsole({ plans, promotions, subscriptions, paymentTransactions, metrics }: {
  plans: Plan[]; promotions: Promotion[]; subscriptions: Subscription[]
  paymentTransactions: PaymentTransaction[]; metrics: Metrics
}) {
  const [activeTab, setActiveTab] = useState('plans')
  const counts: Record<string, number> = {
    plans: plans.length, promotions: promotions.length,
    subscriptions: subscriptions.length, payments: paymentTransactions.length,
  }

  return (
    <div className="space-y-6">
      {/* Tabs — estilo eyebrow do projeto */}
      <div className="flex gap-0 overflow-x-auto" style={{ borderBottom: '1px solid var(--nsiku-border)' }}>
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className="flex items-center gap-2 px-5 py-3 text-xs font-semibold uppercase tracking-widest transition-colors whitespace-nowrap"
              style={{
                letterSpacing: '0.13em',
                fontSize: 9,
                borderBottom: isActive ? '2px solid var(--nsiku-gold)' : '2px solid transparent',
                color: isActive ? 'var(--nsiku-gold-deep)' : '#85837d',
                background: 'transparent',
                marginBottom: -1,
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {counts[id] > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.5"
                  style={{ background: isActive ? 'rgba(200,169,106,0.15)' : 'rgba(133,131,125,0.1)', color: isActive ? '#987944' : '#85837d', fontSize: 8 }}
                >
                  {counts[id]}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {activeTab === 'plans'         && <PlansTab plans={plans} />}
      {activeTab === 'promotions'    && <PromotionsTab promotions={promotions} />}
      {activeTab === 'subscriptions' && <SubscriptionsTab subscriptions={subscriptions} metrics={metrics} />}
      {activeTab === 'payments'      && <PaymentsTab paymentTransactions={paymentTransactions} />}
    </div>
  )
}

/* ─── SHARED UI PRIMITIVES ─────────────────────────────────── */

function SectionHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-5">
      <div>
        <span className="eyebrow"><span className="eyebrow-line" />{title.toUpperCase()}</span>
        <p className="mt-2" style={{ fontSize: 12, color: '#7e7b73' }}>{subtitle}</p>
      </div>
      {action}
    </div>
  )
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded ${className}`} style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
      {children}
    </div>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="field-label">{children}</span>
}

function TextInput({ name, defaultValue, placeholder, required, type = 'text', min, max, step, disabled, pattern }: {
  name: string; defaultValue?: string | number; placeholder?: string; required?: boolean
  type?: string; min?: string; max?: string; step?: string; disabled?: boolean; pattern?: string
}) {
  return (
    <div className="input-wrap">
      <input
        name={name} type={type} defaultValue={defaultValue} placeholder={placeholder}
        required={required} min={min} max={max} step={step} disabled={disabled} pattern={pattern}
      />
    </div>
  )
}

function PrimaryButton({ children }: { children: React.ReactNode }) {
  return <button type="submit" className="button-primary auth-submit">{children}</button>
}

function SecondaryButton({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="button-secondary"
      style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 16px', border: '1px solid var(--nsiku-border)', borderRadius: 4, background: 'transparent', color: '#7e7b73', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
    >
      {children}
    </button>
  )
}

function EmptyState({ icon: Icon, title, message }: { icon: React.ElementType; title: string; message: string }) {
  return (
    <div className="rounded py-16 text-center" style={{ border: '1px dashed var(--nsiku-border)', background: '#fffefa' }}>
      <Icon className="mx-auto mb-4" style={{ width: 32, height: 32, color: '#d8d4c8' }} />
      <p className="font-semibold" style={{ fontSize: 13, color: 'var(--nsiku-ink)' }}>{title}</p>
      <p className="mt-1 mx-auto max-w-xs" style={{ fontSize: 11, color: '#85837d' }}>{message}</p>
    </div>
  )
}

function NsikuTable({ columns, children, empty }: { columns: string[]; children: React.ReactNode; empty: string }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children)
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full" style={{ fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--nsiku-border)' }}>
              {columns.map((col) => (
                <th key={col} className="px-5 py-3 text-left font-semibold uppercase tracking-widest" style={{ fontSize: 8, letterSpacing: '0.14em', color: '#85837d' }}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hasRows ? children : (
              <tr>
                <td colSpan={columns.length} className="px-5 py-12 text-center" style={{ color: '#85837d', fontSize: 12 }}>
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Td({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <td className="px-5 py-3.5" style={{ color: muted ? '#85837d' : 'var(--nsiku-ink)', borderBottom: '1px solid #f0ece3' }}>
      {children}
    </td>
  )
}

/* ─── PLANS ────────────────────────────────────────────────── */

function PlansTab({ plans }: { plans: Plan[] }) {
  const [showForm, setShowForm] = useState(false)

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Planos de subscrição"
        subtitle="Configure preços em kwanzas e os módulos incluídos em cada nível."
        action={
          <SecondaryButton onClick={() => setShowForm(v => !v)}>
            <Plus className="h-3.5 w-3.5" /> Novo plano
          </SecondaryButton>
        }
      />

      {showForm && (
        <Card className="p-6">
          <p className="eyebrow mb-4"><span className="eyebrow-line" />NOVO PLANO</p>
          <PlanEditor plan={null} />
        </Card>
      )}

      {plans.length === 0 ? (
        <EmptyState icon={Package} title="Sem planos criados" message="Crie os planos de subscrição para os disponibilizar no site público." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {plans.map((plan) => <PlanCard key={plan.id} plan={plan} />)}
        </div>
      )}
    </div>
  )
}

function PlanCard({ plan }: { plan: Plan }) {
  const [editing, setEditing] = useState(false)

  return (
    <Card>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <code style={{ fontSize: 9, fontFamily: 'monospace', background: 'var(--nsiku-ivory)', color: '#85837d', padding: '2px 6px', borderRadius: 3 }}>
                {plan.id}
              </code>
              <StatusBadge status={plan.isActive ? 'active' : 'suspended'} labels={{ active: 'Disponível', suspended: 'Indisponível' }} />
            </div>
            <h4 className="font-serif font-normal" style={{ fontFamily: 'Georgia, serif', fontSize: 20, color: 'var(--nsiku-ink)' }}>{plan.name}</h4>
            <p style={{ fontSize: 11, color: '#7e7b73', marginTop: 4 }}>{plan.description || '—'}</p>
          </div>
        </div>

        {/* Prices */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded p-3" style={{ background: 'var(--nsiku-ivory)', border: '1px solid var(--nsiku-border)' }}>
            <p style={{ fontSize: 8, color: '#85837d', fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Mensal</p>
            <p className="mt-1 font-serif" style={{ fontFamily: 'Georgia, serif', fontSize: 17, color: 'var(--nsiku-gold-deep)' }}>
              {plan.monthlyPriceKz ? formatKz(plan.monthlyPriceKz) : '—'}
            </p>
          </div>
          <div className="rounded p-3" style={{ background: 'var(--nsiku-ivory)', border: '1px solid var(--nsiku-border)' }}>
            <p style={{ fontSize: 8, color: '#85837d', fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Anual</p>
            <p className="mt-1 font-serif" style={{ fontFamily: 'Georgia, serif', fontSize: 17, color: '#5f765e' }}>
              {plan.annualPriceKz ? formatKz(plan.annualPriceKz) : '—'}
            </p>
          </div>
        </div>

        {/* Limits */}
        <div className="mt-4 space-y-2">
          {[
            { icon: Users,    label: 'Utilizadores', value: plan.userLimit ? String(plan.userLimit) : '∞' },
            { icon: Database, label: 'Armazenamento', value: plan.storageLimitMb ? `${(plan.storageLimitMb / 1024).toFixed(0)} GB` : '∞' },
            { icon: Zap,      label: 'IA / mês',      value: plan.aiMonthlyLimit ? String(plan.aiMonthlyLimit) : '∞' },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center justify-between" style={{ fontSize: 11 }}>
              <span className="flex items-center gap-2" style={{ color: '#85837d' }}>
                <Icon className="h-3.5 w-3.5" />
                {label}
              </span>
              <span className="font-semibold" style={{ color: 'var(--nsiku-ink)' }}>{value}</span>
            </div>
          ))}
        </div>

        {/* Modules */}
        {plan.includedModules.length > 0 && (
          <div className="mt-4">
            <p style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.12em', color: '#85837d', textTransform: 'uppercase', marginBottom: 8 }}>Módulos</p>
            <div className="flex flex-wrap gap-1.5">
              {plan.includedModules.map((moduleId) => {
                const name = availableModules.find(([id]) => id === moduleId)?.[1]
                return (
                  <span key={moduleId} className="rounded-full px-2 py-0.5" style={{ background: 'rgba(200,169,106,0.1)', color: '#987944', fontSize: 9, border: '1px solid rgba(200,169,106,0.2)' }}>
                    {name || moduleId}
                  </span>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="px-5 pb-5" style={{ borderTop: '1px solid var(--nsiku-border)' }}>
        <button
          onClick={() => setEditing(v => !v)}
          className="mt-4 w-full rounded px-4 py-2 text-xs font-semibold uppercase tracking-widest transition-colors"
          style={{ background: editing ? 'rgba(200,169,106,0.1)' : 'var(--nsiku-ivory)', color: '#7e7b73', border: '1px solid var(--nsiku-border)', letterSpacing: '0.12em', fontSize: 9, cursor: 'pointer' }}
        >
          {editing ? 'Fechar edição' : 'Editar plano'}
        </button>
        {editing && <div className="mt-5"><PlanEditor plan={plan} /></div>}
      </div>
    </Card>
  )
}

function PlanEditor({ plan }: { plan: Plan | null }) {
  return (
    <form action={savePlan} className="auth-form">
      {plan && <input type="hidden" name="id" value={plan.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        {!plan && (
          <label className="field-label">Identificador
            <TextInput name="id" required pattern="[a-z0-9][a-z0-9-]{1,47}" placeholder="ex: plano-basico" />
          </label>
        )}
        <label className="field-label">Nome
          <TextInput name="name" required defaultValue={plan?.name} placeholder="ex: Plano Básico" />
        </label>
        <label className="field-label">Preço Mensal (Kz)
          <TextInput name="monthlyPriceKz" type="number" min="0" step="1" defaultValue={plan?.monthlyPriceKz ?? ''} placeholder="0" />
        </label>
        <label className="field-label">Preço Anual (Kz)
          <TextInput name="annualPriceKz" type="number" min="0" step="1" defaultValue={plan?.annualPriceKz ?? ''} placeholder="0" />
        </label>
        <label className="field-label">Limite de utilizadores
          <TextInput name="userLimit" type="number" min="0" step="1" defaultValue={plan?.userLimit ?? ''} placeholder="Ilimitado" />
        </label>
        <label className="field-label">Armazenamento (MB)
          <TextInput name="storageLimitMb" type="number" min="0" step="1" defaultValue={plan?.storageLimitMb ?? ''} placeholder="Ilimitado" />
        </label>
        <label className="field-label">Uso mensal de IA
          <TextInput name="aiMonthlyLimit" type="number" min="0" step="1" defaultValue={plan?.aiMonthlyLimit ?? ''} placeholder="Ilimitado" />
        </label>
        <label className="flex items-center gap-3 sm:col-span-2 cursor-pointer" style={{ fontSize: 11, color: '#393831', fontWeight: 600 }}>
          <input type="checkbox" name="isActive" defaultChecked={plan?.isActive ?? true} className="h-4 w-4" />
          Plano disponível para contratação
        </label>
      </div>

      <label className="field-label">Descrição
        <div className="input-wrap" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}>
          <textarea name="description" rows={2} defaultValue={plan?.description ?? ''} maxLength={500} placeholder="Descreva o plano..." style={{ width: '100%', border: 0, outline: 0, background: 'transparent', color: 'var(--nsiku-ink)', fontSize: 12, resize: 'none' }} />
        </div>
      </label>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label mb-2">Módulos incluídos</legend>
        <div className="grid grid-cols-2 gap-2">
          {availableModules.map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 rounded px-3 py-2 cursor-pointer" style={{ border: '1px solid var(--nsiku-border)', background: 'var(--nsiku-ivory)', fontSize: 11, color: '#393831' }}>
              <input type="checkbox" name="includedModules" value={value} defaultChecked={plan?.includedModules.includes(value) ?? false} className="h-3.5 w-3.5" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <PrimaryButton>{plan ? 'Guardar alterações' : 'Criar plano'}</PrimaryButton>
    </form>
  )
}

/* ─── PROMOTIONS ───────────────────────────────────────────── */

function PromotionsTab({ promotions }: { promotions: Promotion[] }) {
  const [showForm, setShowForm] = useState(false)

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Ofertas e promoções"
        subtitle="Crie rascunhos e ative-os após aprovação das condições."
        action={
          <SecondaryButton onClick={() => setShowForm(v => !v)}>
            <Plus className="h-3.5 w-3.5" /> Nova oferta
          </SecondaryButton>
        }
      />

      {showForm && (
        <Card className="p-6">
          <p className="eyebrow mb-4"><span className="eyebrow-line" />NOVA PROMOÇÃO</p>
          <PromotionForm />
        </Card>
      )}

      {promotions.length === 0 ? (
        <EmptyState icon={Tag} title="Sem promoções criadas" message="A primeira oferta ficará em rascunho até ser aprovada manualmente." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {promotions.map((p) => <PromotionCard key={p.id} promotion={p} />)}
        </div>
      )}
    </div>
  )
}

function PromotionCard({ promotion }: { promotion: Promotion }) {
  const pct = promotion.maxFirms ? Math.round((promotion.usedCount / promotion.maxFirms) * 100) : null

  return (
    <Card>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <StatusBadge status={promotion.status} />
              <code style={{ fontSize: 10, fontFamily: 'monospace', background: 'rgba(200,169,106,0.1)', color: '#987944', padding: '2px 7px', borderRadius: 3, border: '1px solid rgba(200,169,106,0.2)' }}>
                {promotion.code}
              </code>
            </div>
            <h4 className="font-serif" style={{ fontFamily: 'Georgia, serif', fontSize: 18, color: 'var(--nsiku-ink)', fontWeight: 400 }}>{promotion.name}</h4>
            <p style={{ fontSize: 11, color: '#7e7b73', marginTop: 4 }}>{promotion.description || '—'}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-serif" style={{ fontFamily: 'Georgia, serif', fontSize: 26, color: '#987944', fontWeight: 400 }}>{promotion.discountPercent}%</p>
            <p style={{ fontSize: 9, color: '#85837d' }}>{promotion.discountMonths} meses</p>
          </div>
        </div>

        {promotion.maxFirms && (
          <div className="mt-4">
            <div className="flex justify-between mb-1" style={{ fontSize: 9, color: '#85837d' }}>
              <span>Utilização</span>
              <span>{promotion.usedCount} / {promotion.maxFirms}</span>
            </div>
            <div className="h-1 w-full rounded-full" style={{ background: 'var(--nsiku-border)' }}>
              <div className="h-1 rounded-full" style={{ width: `${Math.min(pct ?? 0, 100)}%`, background: pct && pct >= 80 ? '#9a3f36' : '#c8a96a' }} />
            </div>
          </div>
        )}

        {promotion.benefits.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {promotion.benefits.slice(0, 4).map((b, i) => (
              <li key={i} className="flex items-start gap-2" style={{ fontSize: 11, color: '#7e7b73' }}>
                <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: '#5f765e' }} />
                {b}
              </li>
            ))}
          </ul>
        )}
      </div>

      {promotion.status !== 'expired' && (
        <div className="px-5 pb-5" style={{ borderTop: '1px solid var(--nsiku-border)' }}>
          <form action={updatePromotionStatus} className="mt-4">
            <input type="hidden" name="promotionId" value={promotion.id} />
            <button
              type="submit" name="status"
              value={promotion.status === 'active' ? 'suspended' : 'active'}
              className="w-full rounded px-4 py-2.5 text-xs font-semibold uppercase tracking-widest"
              style={{
                fontSize: 9, letterSpacing: '0.13em', cursor: 'pointer',
                ...(promotion.status === 'active'
                  ? { background: 'var(--nsiku-ivory)', color: '#7e7b73', border: '1px solid var(--nsiku-border)' }
                  : { background: 'var(--nsiku-ink)', color: '#faf8f2', border: '1px solid var(--nsiku-ink)' }),
              }}
            >
              {promotion.status === 'active' ? 'Suspender oferta' : 'Aprovar e ativar'}
            </button>
          </form>
        </div>
      )}
    </Card>
  )
}

function PromotionForm() {
  return (
    <form action={savePromotion} className="auth-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="field-label">Nome
          <TextInput name="name" defaultValue="Parceiros Fundadores" required />
        </label>
        <label className="field-label">Código
          <TextInput name="code" defaultValue="FUNDADORES10" required pattern="[A-Za-z0-9-]{2,32}" />
        </label>
        <label className="field-label">Desconto (%)
          <TextInput name="discountPercent" type="number" min="0" max="100" defaultValue="40" required />
        </label>
        <label className="field-label">Duração (meses)
          <TextInput name="discountMonths" type="number" min="1" max="120" defaultValue="12" required />
        </label>
        <label className="field-label">Limite de escritórios
          <TextInput name="maxFirms" type="number" min="1" defaultValue="10" />
        </label>
        <label className="field-label">Início
          <TextInput name="startsAt" type="datetime-local" />
        </label>
        <label className="field-label">Fim
          <TextInput name="endsAt" type="datetime-local" />
        </label>
      </div>
      <label className="field-label">Descrição
        <div className="input-wrap" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}>
          <textarea name="description" rows={2} maxLength={500} defaultValue="Condições especiais para os primeiros escritórios parceiros da NSIKU." style={{ width: '100%', border: 0, outline: 0, background: 'transparent', color: 'var(--nsiku-ink)', fontSize: 12, resize: 'none' }} />
        </div>
      </label>
      <label className="field-label">Benefícios <span style={{ fontWeight: 400, color: '#85837d' }}>(um por linha)</span>
        <div className="input-wrap" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}>
          <textarea name="benefits" rows={4} maxLength={1200} defaultValue={"Onboarding assistido\nFormação inicial da equipa\nSuporte prioritário\nCondições especiais de renovação"} style={{ width: '100%', border: 0, outline: 0, background: 'transparent', color: 'var(--nsiku-ink)', fontSize: 12, fontFamily: 'monospace', resize: 'none' }} />
        </div>
      </label>
      <PrimaryButton>Guardar como rascunho</PrimaryButton>
    </form>
  )
}

/* ─── SUBSCRIPTIONS ────────────────────────────────────────── */

function SubscriptionsTab({ subscriptions, metrics }: { subscriptions: Subscription[]; metrics: Metrics }) {
  return (
    <div className="space-y-5">
      <SectionHeader title="Subscrições" subtitle="Registos no sistema. Não representa liquidação bancária confirmada." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Ativas',    value: metrics.activeSubscriptions, color: '#3d5c3c' },
          { label: 'Teste',     value: metrics.trials,              color: '#987944' },
          { label: 'Pendentes', value: metrics.pendingPayments,     color: '#987944' },
          { label: 'A expirar', value: metrics.expiringSoon,        color: '#9a3f36' },
        ].map(({ label, value, color }) => (
          <Card key={label} className="p-4">
            <p style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.13em', color: '#85837d', textTransform: 'uppercase' }}>{label}</p>
            <p className="mt-1 font-serif" style={{ fontFamily: 'Georgia, serif', fontSize: 28, color, fontWeight: 400 }}>{value}</p>
          </Card>
        ))}
      </div>

      <NsikuTable columns={['Escritório', 'Plano', 'Período', 'Valor', 'Estado']} empty="Ainda não existem subscrições registadas.">
        {subscriptions.map((s) => (
          <tr key={s.id}>
            <Td>{s.firmName}</Td>
            <Td muted>{s.planName ?? s.id.slice(0, 8)}</Td>
            <Td muted>{s.billingInterval === 'annual' ? 'Anual' : 'Mensal'}</Td>
            <Td><span className="font-semibold">{formatKz(s.priceKz)}</span> <span style={{ fontSize: 10, color: '#85837d' }}>{s.currency}</span></Td>
            <Td><StatusBadge status={s.status} /></Td>
          </tr>
        ))}
      </NsikuTable>
    </div>
  )
}

/* ─── PAYMENTS ─────────────────────────────────────────────── */

function PaymentsTab({ paymentTransactions }: { paymentTransactions: PaymentTransaction[] }) {
  return (
    <div className="space-y-5">
      <SectionHeader title="Transações de pagamento" subtitle="Pagamentos submetidos que requerem revisão manual." />

      <NsikuTable columns={['Referência', 'Escritório', 'Provedor', 'Valor', 'Estado', 'Data', 'Ações']} empty="Ainda não existem transações registadas.">
        {paymentTransactions.map((p) => (
          <tr key={p.id}>
            <Td>
              <span className="font-mono font-semibold" style={{ fontSize: 11 }}>{p.reference}</span>
              {p.payerNote && <p style={{ fontSize: 10, color: '#85837d', marginTop: 2 }}>Nota: {p.payerNote}</p>}
            </Td>
            <Td muted>{p.firmName}</Td>
            <Td muted>{providerLabel(p.provider)}</Td>
            <Td><span className="font-semibold">{formatKz(p.amountKz)}</span> <span style={{ fontSize: 10, color: '#85837d' }}>{p.currency}</span></Td>
            <Td><StatusBadge status={p.status} /></Td>
            <Td muted>{formatDate(p.createdAt)}</Td>
            <Td>
              {p.provider === 'manual_bank' && p.method === 'bank_transfer' && ['pending', 'submitted'].includes(p.status) ? (
                <div className="flex items-center gap-2">
                  {p.status === 'submitted' && (
                    <form action={reviewManualPayment}>
                      <input type="hidden" name="transactionId" value={p.id} />
                      <button type="submit" name="decision" value="confirm" title="Confirme apenas após verificar no extrato bancário"
                        className="flex h-8 w-8 items-center justify-center rounded transition-colors"
                        style={{ background: 'rgba(95,118,94,0.12)', color: '#3d5c3c', cursor: 'pointer', border: 0 }}>
                        <Check className="h-4 w-4" />
                      </button>
                    </form>
                  )}
                  <form action={reviewManualPayment}>
                    <input type="hidden" name="transactionId" value={p.id} />
                    <button type="submit" name="decision" value="reject"
                      className="flex h-8 w-8 items-center justify-center rounded transition-colors"
                      style={{ background: 'rgba(154,63,54,0.1)', color: '#9a3f36', cursor: 'pointer', border: 0 }}>
                      <X className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              ) : (
                <span style={{ color: '#d8d4c8' }}>—</span>
              )}
            </Td>
          </tr>
        ))}
      </NsikuTable>
    </div>
  )
}

/* ─── HELPERS ──────────────────────────────────────────────── */

function formatKz(amount: number) {
  return `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(amount)} Kz`
}

function providerLabel(provider: string) {
  const labels: Record<string, string> = {
    manual_bank: 'Transferência bancária', emis_gpo: 'EMIS GPO',
    appypay: 'AppyPay', izi_pay: 'IZI Pay',
  }
  return labels[provider] ?? provider
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(date)
}
