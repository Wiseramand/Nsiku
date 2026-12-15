import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { LeaveSessionButton } from '@/components/auth/leave-session-button'
import { FirmSetupForm } from '@/components/auth/firm-setup-form'
import { ActionDashboard } from '@/components/workspace/action-dashboard'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirms, nsikuPlans, nsikuServiceContracts } from '@/lib/db/schema'
import { getActionDashboard } from '@/lib/dashboard'
import { defaultRoles } from '@/lib/permissions'
import { hasPlatformAdminAccess } from '@/lib/platform-admin'
import { getFirmBilling } from '@/lib/subscription'
import { getWorkspaceContext } from '@/lib/workspace-context'

export const metadata = { title: 'Espaço de trabalho | NSIKU' }

export default async function WorkspacePage() {
  const context = await getWorkspaceContext()
  if (!context.session?.user) redirect('/sign-in')
  if (context.workspace && (context.workspace.memberStatus !== 'active' || context.workspace.firm?.status !== 'active')) notFound()
  if (context.workspace && !context.workspace.firm) notFound()
  if (context.workspace && !context.permissions.includes('dashboard.read')) notFound()
  const firm = context.workspace?.firm ?? null
  const isPlatformAdmin = await hasPlatformAdminAccess(context.session.user.id)

  if (!firm) {
    // Admin da plataforma sem escritório: redireciona para o painel correcto
    if (isPlatformAdmin) {
      redirect('/platform-admin')
    }

    const email = context.session.user.email.trim().toLowerCase()
    const [contract] = await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${context.session!.user.id}, true)`)
      await tx.execute(sql`select set_config('app.user_email', ${email}, true)`)
      return tx
        .select({ planName: nsikuPlans.name })
        .from(nsikuServiceContracts)
        .innerJoin(nsikuPlans, eq(nsikuPlans.id, nsikuServiceContracts.planId))
        .where(and(
          sql`lower(${nsikuServiceContracts.email}) = ${email}`,
          eq(nsikuServiceContracts.status, 'active'),
          isNull(nsikuServiceContracts.firmId),
        ))
        .limit(1)
    })

    if (contract) {
      return (
        <main className="onboarding-page">
          <div className="onboarding-top"><span>NSIKU <span className="gold-dot">/</span> PRIMEIROS PASSOS</span><span className="secure-label">AMBIENTE PROTEGIDO</span></div>
          <section className="onboarding-card">
            <span className="eyebrow">CONTRATO ACTIVO · {contract.planName.toUpperCase()}</span>
            <h1>Crie o espaço do escritório.</h1>
            <p>Este e-mail tem um contrato da NSIKU por utilizar. Ao criar o escritório, fica administrador e pode convidar a equipa.</p>
            <FirmSetupForm />
          </section>
        </main>
      )
    }

    return (
      <main className="onboarding-page">
        <div className="onboarding-top"><span>NSIKU <span className="gold-dot">/</span> PRIMEIROS PASSOS</span><span className="secure-label">AMBIENTE PROTEGIDO</span></div>
        <section className="onboarding-card">
          <span className="eyebrow">ACESSO POR CONVITE</span>
          <h1>O escritório abre-se por convite.</h1>
          <p>Peça ao administrador do escritório um link de convite para entrar na lista de pessoal.</p>
          <p>Se contratou a NSIKU e não vê o formulário de criar o escritório, confirme que o contrato foi activado para {email}.</p>
          <LeaveSessionButton />
        </section>
      </main>
    )
  }

  // Estado comercial central (lib/subscription): avaliação, ativo, tolerância, suspenso.
  const billing = await getFirmBilling(firm.id)
  if (billing.suspended) redirect('/workspace/suspended')
  const daysRemaining = billing.daysRemaining

  const subscriptionLabel = billing.state === 'trial' ? 'Período de teste'
    : billing.state === 'pending' ? 'A aguardar pagamento'
    : billing.state === 'grace' ? 'Período de tolerância'
    : billing.state === 'cancelled' ? 'Subscrição cancelada'
    : billing.state === 'expired' ? 'Subscrição expirada'
    : 'Plano ativo'

  const isAmber = billing.state === 'grace' || billing.state === 'pending' || (daysRemaining !== null && daysRemaining <= 7)
  const isCancelled = billing.state === 'cancelled'
  const panelBg = isCancelled ? '#f6f3ee' : isAmber ? '#fffae6' : '#f0f8f4'
  const panelBorder = isCancelled ? '#e2dccc' : isAmber ? '#e6d5af' : '#c8e6d7'
  const panelHeader = billing.state === 'pending' ? 'Pedido pendente'
    : isCancelled ? 'Subscrição cancelada'
    : billing.state === 'grace' ? 'Renovação necessária'
    : billing.state === 'trial' ? 'Período de teste'
    : 'Subscrição Ativa'
  const panelDetail = billing.state === 'pending'
    ? 'A aguardar confirmação do pagamento pela equipa NSIKU.'
    : isCancelled
    ? 'O plano foi cancelado. Contacte a equipa NSIKU para reativar.'
    : billing.state === 'grace' && billing.graceEndsAt
    ? `A subscrição expirou. Renove até ${new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(billing.graceEndsAt)} para manter o acesso.`
    : daysRemaining !== null && daysRemaining > 0
    ? `${daysRemaining} ${daysRemaining === 1 ? 'dia restante' : 'dias restantes'}`
    : daysRemaining === 0
    ? 'Expira hoje'
    : 'Plano ativo.'

  const dashboard = await getActionDashboard({
    userId: context.session.user.id,
    tenantId: firm.id,
    roleCode: context.workspace?.roleCode ?? firm.role,
    permissions: context.permissions,
  })

  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
      <div className="workspace-heading">
        <div><span className="eyebrow">VISÃO GERAL</span><h1>O seu espaço de trabalho.</h1><p>{defaultRoles.find(({ code }) => code === firm.role)?.name ?? firm.role} · {firm.name}</p></div>
        <span className="date-chip">LUANDA, ANGOLA</span>
      </div>
      <section className="welcome-panel">
        <div className="welcome-copy"><span className="welcome-kicker">ESPAÇO DE TRABALHO</span><h2>{firm.name}</h2><p>Uma base segura para gerir o trabalho e a informação do seu escritório.</p><div className="welcome-status"><span className="status-indicator" /> Espaço ativo <span className="status-divider">·</span> {subscriptionLabel}</div></div>
        <div className="welcome-seal" aria-hidden="true"><span>NS</span><i /></div>
      </section>
      {billing.plan && (
        <section className="subscription-panel" style={{ background: panelBg, border: `1px solid ${panelBorder}`, borderRadius: 8, padding: 16, marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#8a867c' }}>{panelHeader}</span>
              <h3 style={{ margin: '8px 0 0', fontSize: 20, fontWeight: 600 }}>{billing.plan.name}</h3>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#7e7b73' }}>{panelDetail}</p>
            </div>
            {context.workspace?.roleCode === 'firm_admin' && (
              <Link href="/workspace/billing" className="button-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 36, padding: '0 14px', fontSize: 12, fontWeight: 600, textDecoration: 'none', background: '#fffefa', border: `1px solid ${panelBorder}`, borderRadius: 4, color: '#7e7b73' }}>
                Gerir plano
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </section>
      )}
      <ActionDashboard data={dashboard} firstName={context.session.user.name.split(' ')[0]} />
      {isPlatformAdmin && (
        <div className="workspace-shortcuts" style={{ marginTop: 20 }}>
          <Link className="button-secondary workspace-task-link" href="/platform-admin">Administração NSIKU <span aria-hidden="true">→</span></Link>
        </div>
      )}
    </WorkspaceShell>
  )
}
