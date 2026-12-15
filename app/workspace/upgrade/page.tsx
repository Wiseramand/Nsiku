import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { Sparkles } from 'lucide-react'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { nsikuPlans } from '@/lib/db/schema'
import { MODULE_INFO } from '@/lib/subscription'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Melhorar plano | NSIKU' }

const formatKz = (amount: number) => `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(amount)} Kz`

export default async function UpgradePage({ searchParams }: { searchParams: Promise<{ module?: string }> }) {
  const context = await requireWorkspacePermission('dashboard.read')
  const firm = context.workspace.firm
  if (!firm) notFound()
  const { module } = await searchParams
  const info = module ? MODULE_INFO[module] : undefined
  if (!info) notFound()

  const plans = await db.select().from(nsikuPlans).where(eq(nsikuPlans.isActive, true)).orderBy(nsikuPlans.monthlyPriceKz, nsikuPlans.name)
  const withModule = plans.filter((plan) => plan.includedModules.includes(module!))
  const isFirmAdmin = context.workspace.roleCode === 'firm_admin'
  const currentPlan = context.billing.plan

  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
    <div className="workspace-heading"><div><span className="eyebrow">MELHORAR PLANO</span><h1>{info.label}</h1><p>{info.description}</p></div><span className="date-chip">PLANO ATUAL · {(currentPlan?.name ?? '—').toUpperCase()}</span></div>
    <div className="support-layout">
      <section className="support-card"><div className="support-card-heading"><div><span className="eyebrow">O QUE INCLUI</span><h2>{info.label} no seu escritório</h2></div><Sparkles size={21} aria-hidden="true" /></div>
        <ul className="upgrade-benefits">{info.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
        <p className="support-footnote">Este recurso faz parte dos planos {withModule.map((plan) => plan.name).join(', ') || 'superiores'}. O plano atual ({currentPlan?.name ?? '—'}) não o inclui.</p>
      </section>
      <section className="support-card"><div className="support-card-heading"><div><span className="eyebrow">PLANOS COM ESTE RECURSO</span><h2>Escolha como continuar</h2></div></div>
        {withModule.length ? <div className="billing-plan-list">{withModule.map((plan) => <article className="billing-plan-card" key={plan.id}><div><h3>{plan.name}</h3><p>{plan.description || 'Recursos para o seu escritório jurídico.'}</p></div><strong>{plan.monthlyPriceKz === null ? 'Preço sob consulta' : `${formatKz(plan.monthlyPriceKz)} / mês`}</strong>{plan.annualPriceKz !== null && <small>{formatKz(plan.annualPriceKz)} / ano</small>}</article>)}</div> : <div className="support-empty"><p>Contacte a equipa NSIKU para configurar um plano com este recurso.</p></div>}
        {isFirmAdmin
          ? <Link className="button-primary" href="/workspace/billing" style={{ marginTop: 16, display: 'inline-flex' }}>Gerir plano e pagamentos <span aria-hidden="true">→</span></Link>
          : <p className="support-footnote" style={{ marginTop: 16 }}>A mudança de plano é feita pelo administrador do escritório. Fale com a administração para ativar este recurso.</p>}
      </section>
    </div>
  </WorkspaceShell>
}