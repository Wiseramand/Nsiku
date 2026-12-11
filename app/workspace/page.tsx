import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { FirmSetupForm } from '@/components/auth/firm-setup-form'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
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
    return (
      <main className="onboarding-page">
        <div className="onboarding-top"><span>NSIKU <span className="gold-dot">/</span> PRIMEIROS PASSOS</span><span className="secure-label">AMBIENTE PROTEGIDO</span></div>
        <section className="onboarding-card">
          <span className="eyebrow">CONFIGURAÇÃO DO ESCRITÓRIO</span>
          <h1>Vamos criar o seu espaço.</h1>
          <p>O espaço é isolado para a sua equipa. Os seus registos jurídicos e documentos não são partilhados com outros escritórios.</p>
          <FirmSetupForm />
          <div className="onboarding-assurance"><span className="assurance-mark">✓</span><span>O seu utilizador será o administrador inicial do escritório.</span></div>
          {isPlatformAdmin && <Link className="button-secondary workspace-task-link" href="/platform-admin">Administração NSIKU <span aria-hidden="true">→</span></Link>}
        </section>
      </main>
    )
  }

  return (
    <WorkspaceShell user={{ name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
      <div className="workspace-heading">
        <div><span className="eyebrow">VISÃO GERAL</span><h1>Bom dia, {context.session.user.name.split(' ')[0]}.</h1><p>O seu espaço jurídico está pronto para gerir relações, processos e prazos.</p></div>
        <span className="date-chip">LUANDA, ANGOLA</span>
      </div>
      <section className="welcome-panel">
        <div className="welcome-copy"><span className="welcome-kicker">ESPAÇO DE TRABALHO</span><h2>{firm.name}</h2><p>Uma base segura para gerir o trabalho e a informação do seu escritório.</p><div className="welcome-status"><span className="status-indicator" /> Espaço ativo <span className="status-divider">·</span> Plano inicial</div></div>
        <div className="welcome-seal" aria-hidden="true"><span>NS</span><i /></div>
      </section>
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
