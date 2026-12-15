import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { LeaveSessionButton } from '@/components/auth/leave-session-button'
import { FirmSetupForm } from '@/components/auth/firm-setup-form'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirms, nsikuFirmSubscriptions, nsikuPlans, nsikuServiceContracts } from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'
import { hasPlatformAdminAccess } from '@/lib/platform-admin'
import { getWorkspaceContext } from '@/lib/workspace-context'

export const metadata = { title: 'Espaço de trabalho | NSIKU' }

const roleGuidance: Record<string, string> = {
  firm_admin: 'Administre o escritório, acompanhe a equipa e mantenha os processos e serviços em ordem.',
  managing_partner: 'Coordene a equipa jurídica, acompanhe aprovações e supervisione os processos do escritório.',
  administrative: 'Organize os clientes, abra processos e mantenha documentos e tarefas operacionais atualizados.',
  secretariat: 'Priorize a agenda, as comunicações e o apoio diário à equipa jurídica.',
  associate_lawyer: 'Acompanhe os processos atribuídos, os prazos e as revisões jurídicas pendentes.',
  trainee_lawyer: 'Consulte o trabalho supervisionado, prepare documentos e acompanhe as tarefas atribuídas.',
  finance: 'Acompanhe a faturação, os pagamentos e os restantes registos financeiros autorizados.',
}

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

  // Buscar subscrição ativa do escritório
  const [subscription] = await db
    .select({
      planId: nsikuFirmSubscriptions.planId,
      planName: nsikuPlans.name,
      status: nsikuFirmSubscriptions.status,
      currentPeriodEnd: nsikuFirmSubscriptions.currentPeriodEnd,
    })
    .from(nsikuFirmSubscriptions)
    .innerJoin(nsikuPlans, eq(nsikuPlans.id, nsikuFirmSubscriptions.planId))
    .where(and(
      eq(nsikuFirmSubscriptions.firmId, firm.id),
      eq(nsikuFirmSubscriptions.status, 'active'),
    ))
    .limit(1)

  // Calcular dias restantes
  let daysRemaining: number | null = null
  let subscriptionStatus: 'active' | 'expiring-soon' | 'trial' | null = null
  
  if (subscription?.currentPeriodEnd) {
    const now = new Date()
    const remaining = Math.ceil((subscription.currentPeriodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    daysRemaining = Math.max(0, remaining)
    subscriptionStatus = subscription.status === 'trial' ? 'trial' : remaining <= 7 ? 'expiring-soon' : 'active'
  }

  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
      <div className="workspace-heading">
        <div><span className="eyebrow">VISÃO GERAL</span><h1>Bom dia, {context.session.user.name.split(' ')[0]}.</h1><p>O seu espaço jurídico está pronto para gerir relações, processos e prazos.</p></div>
        <span className="date-chip">LUANDA, ANGOLA</span>
      </div>
      <section className="welcome-panel">
        <div className="welcome-copy"><span className="welcome-kicker">ESPAÇO DE TRABALHO</span><h2>{firm.name}</h2><p>Uma base segura para gerir o trabalho e a informação do seu escritório.</p><div className="welcome-status"><span className="status-indicator" /> Espaço ativo <span className="status-divider">·</span> {subscription ? (subscriptionStatus === 'trial' ? 'Período de teste' : subscriptionStatus === 'expiring-soon' ? 'Expirando em breve' : 'Plano ativo') : 'Plano não configurado'}</div></div>
        <div className="welcome-seal" aria-hidden="true"><span>NS</span><i /></div>
      </section>
      {subscription && (
        <section className="subscription-panel" style={{ background: subscriptionStatus === 'expiring-soon' ? '#fffae6' : '#f0f8f4', border: `1px solid ${subscriptionStatus === 'expiring-soon' ? '#e6d5af' : '#c8e6d7'}`, borderRadius: 8, padding: 16, marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#8a867c' }}>Subscrição Ativa</span>
              <h3 style={{ margin: '8px 0 0', fontSize: 20, fontWeight: 600 }}>{subscription.planName}</h3>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#7e7b73' }}>
                {daysRemaining !== null && daysRemaining > 0
                  ? `${daysRemaining} dias restantes`
                  : daysRemaining === 0
                  ? 'Expira hoje'
                  : 'Expirado'}
              </p>
            </div>
            {context.workspace?.roleCode === 'firm_admin' && (
              <Link href="/workspace/billing" className="button-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 36, padding: '0 14px', fontSize: 12, fontWeight: 600, textDecoration: 'none', background: '#fffefa', border: `1px solid ${subscriptionStatus === 'expiring-soon' ? '#e6d5af' : '#c8e6d7'}`, borderRadius: 4, color: '#7e7b73' }}>
                Gerir plano
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </section>
      )}
      <section className="workspace-grid" aria-label="Informação do espaço">
        <article className="info-card">
          <div className="info-card-top"><span className="card-icon">ESCRITÓRIO</span><span className="card-state">CONFIGURADO</span></div>
          <h3>Identidade do escritório</h3><p>O espaço está isolado e identificado para a sua equipa.</p>
          <dl className="firm-details"><div><dt>Identificador</dt><dd>nsiku.ao/{firm.slug}</dd></div><div><dt>O seu perfil</dt><dd>{defaultRoles.find(({ code }) => code === firm.role)?.name ?? firm.role}</dd></div></dl>
        </article>
        <article className="info-card next-card">
          <div className="info-card-top"><span className="card-icon">PAPEL</span><span className="card-state card-state--quiet">ACESSO E RESPONSABILIDADES</span></div>
          <h3>O seu trabalho no NSIKU</h3><p>{roleGuidance[firm.role] ?? 'Aceda às ferramentas autorizadas para a sua função no escritório.'}</p>
          <div className="workspace-shortcuts">{context.permissions.includes('clients.manage') && <Link className="button-secondary workspace-task-link" href="/workspace/portal">Portal do cliente <span aria-hidden="true">→</span></Link>}{context.permissions.includes('clients.read') && <Link className="button-secondary workspace-task-link" href="/workspace/clients">Clientes <span aria-hidden="true">→</span></Link>}{context.permissions.includes('cases.read') && <Link className="button-secondary workspace-task-link" href="/workspace/cases">Processos <span aria-hidden="true">→</span></Link>}{context.permissions.includes('calendar.read') && <Link className="button-secondary workspace-task-link" href="/workspace/calendar">Agenda <span aria-hidden="true">→</span></Link>}{context.permissions.includes('finance.read') && <Link className="button-secondary workspace-task-link" href="/workspace/finance">Financeiro <span aria-hidden="true">→</span></Link>}{context.workspace?.roleCode === 'firm_admin' && <Link className="button-secondary workspace-task-link" href="/workspace/billing">Plano e pagamentos <span aria-hidden="true">→</span></Link>}{isPlatformAdmin && <Link className="button-secondary workspace-task-link" href="/platform-admin">Administração NSIKU <span aria-hidden="true">→</span></Link>}</div>
        </article>
      </section>
      <section className="foundation-note"><span className="foundation-icon">✓</span><div><strong>Base segura ativa</strong><p>Autenticação protegida e isolamento por escritório aplicados no servidor e na base de dados.</p></div><span className="foundation-end">NSIKU FOUNDATION</span></section>
    </WorkspaceShell>
  )
}
