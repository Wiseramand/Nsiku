import Link from 'next/link'
import { count, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { CheckCircle2 } from 'lucide-react'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmDocuments, lawFirmInvitations, lawFirmMemberships, lawFirms, nsikuFirmProfiles } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'
import { saveFirmProfile } from './actions'

export const metadata = { title: 'Primeiros passos | NSIKU' }

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('dashboard.read')
  const firm = context.workspace.firm
  if (!firm) notFound()
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId

  const { firmRow, profile, memberCount, pendingInvites, caseCount, documentCount } = await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, tenantId)
    const [firmRow] = await tx.select({ name: lawFirms.name, nif: lawFirms.nif, email: lawFirms.email, phone: lawFirms.phone, address: lawFirms.address, website: lawFirms.website }).from(lawFirms).where(eq(lawFirms.id, tenantId)).limit(1)
    const [profile] = await tx.select().from(nsikuFirmProfiles).where(eq(nsikuFirmProfiles.firmId, tenantId)).limit(1)
    const [members] = await tx.select({ n: count() }).from(lawFirmMemberships).where(eq(lawFirmMemberships.tenantId, tenantId))
    const [invites] = await tx.select({ n: count() }).from(lawFirmInvitations).where(eq(lawFirmInvitations.tenantId, tenantId))
    const [cases] = await tx.select({ n: count() }).from(lawFirmCases).where(eq(lawFirmCases.tenantId, tenantId))
    const [documents] = await tx.select({ n: count() }).from(lawFirmDocuments).where(eq(lawFirmDocuments.tenantId, tenantId))
    return {
      firmRow,
      profile,
      memberCount: Number(members?.n ?? 0),
      pendingInvites: Number(invites?.n ?? 0),
      caseCount: Number(cases?.n ?? 0),
      documentCount: Number(documents?.n ?? 0),
    }
  })

  // Conclusão detetada automaticamente a partir dos dados reais do escritório.
  // O perfil institucional canónico vive em law_firms (partilhado com a página "Perfil do escritório").
  const profileDone = Boolean(firmRow?.name && (firmRow.email || firmRow.phone || firmRow.nif))
  const teamDone = memberCount >= 2
  const caseDone = caseCount >= 1
  const documentDone = documentCount >= 1
  const securityDone = profileDone && memberCount >= 1 && pendingInvites === 0

  const steps = [
    { id: 'profile', title: 'Complete o perfil do escritório', description: 'Registe os dados institucionais e os contactos oficiais.', done: profileDone, href: '#perfil', cta: 'Preencher perfil' },
    { id: 'team', title: 'Convide a sua equipa', description: 'Adicione os membros e atribua apenas os acessos necessários.', done: teamDone, href: '/workspace/members', cta: 'Convidar equipa' },
    { id: 'case', title: 'Registe o primeiro processo', description: 'Organize o caso, os responsáveis e os prazos num único espaço.', done: caseDone, href: '/workspace/cases', cta: 'Abrir processo' },
    { id: 'document', title: 'Prepare um documento', description: 'Crie um rascunho e encaminhe-o para revisão antes de partilhar.', done: documentDone, href: '/workspace/documents', cta: 'Criar documento' },
    { id: 'security', title: 'Reveja os acessos', description: 'Confirme os papéis, permissões e práticas de segurança da equipa.', done: securityDone, href: '/workspace/members', cta: 'Rever acessos' },
  ]
  const completedCount = steps.filter((s) => s.done).length
  const percent = Math.round(completedCount / steps.length * 100)
  const canEdit = context.workspace.roleCode === 'firm_admin'

  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
    <div className="workspace-heading"><div><span className="eyebrow">CONFIGURAÇÃO DO ESCRITÓRIO</span><h1>Primeiros passos.</h1><p>O progresso é detetado automaticamente à medida que usa o NSIKU. Sem caixas para marcar.</p></div><span className="date-chip">{percent}% CONCLUÍDO</span></div>
    {result === 'profile-saved' && <p className="support-notice" role="status">Perfil do escritório atualizado.</p>}
    {result === 'invalid' && <p className="support-notice support-notice--error" role="alert">Verifique o nome e o endereço de e-mail informado.</p>}
    {result === 'forbidden' && <p className="support-notice support-notice--error" role="alert">Apenas a administração do escritório pode alterar esta configuração.</p>}
    <div className="onboarding-progress"><span style={{ width: `${percent}%` }} /><small>{completedCount} de {steps.length} etapas</small></div>
    <div className="support-layout onboarding-layout">
      <section className="support-card"><div className="support-card-heading"><div><span className="eyebrow">ETAPAS RECOMENDADAS</span><h2>Uma base pronta para trabalhar</h2></div><span className="support-count">{completedCount}/{steps.length}</span></div>
        <ol className="onboarding-checklist">{steps.map((step, index) => (
          <li key={step.id} className={step.done ? 'is-complete' : ''}>
            <span className="onboarding-step-mark" aria-hidden="true">{step.done ? <CheckCircle2 size={18} /> : String(index + 1).padStart(2, '0')}</span>
            <div><strong>{step.title}</strong><p>{step.description}</p>{!step.done && <Link className="onboarding-step-cta" href={step.href}>{step.cta} →</Link>}</div>
            {step.done && <span className="onboarding-step-done">Concluído</span>}
          </li>
        ))}</ol>
      </section>
      <section className="support-card" id="perfil"><div className="support-card-heading"><div><span className="eyebrow">IDENTIDADE INSTITUCIONAL</span><h2>Perfil do escritório</h2></div></div>
        <form action={saveFirmProfile} className="support-form onboarding-form">
          <label>Denominação legal<input name="legalName" defaultValue={firmRow?.name || firm.name} required maxLength={180} /></label>
          <div className="support-form-row"><label>NIF<input name="nif" defaultValue={firmRow?.nif ?? ''} maxLength={40} /></label><label>Província<input name="province" defaultValue={profile?.province ?? ''} maxLength={80} placeholder="Luanda" /></label></div>
          <div className="support-form-row"><label>Telefone<input name="phone" defaultValue={firmRow?.phone ?? ''} maxLength={40} /></label><label>E-mail de contacto<input type="email" name="contactEmail" defaultValue={firmRow?.email ?? ''} maxLength={254} /></label></div>
          <label>Morada<input name="address" defaultValue={firmRow?.address ?? ''} maxLength={240} /></label>
          <label>Website<input type="url" name="website" defaultValue={firmRow?.website ?? ''} maxLength={200} placeholder="https://" /></label>
          <button className="button-primary" disabled={!canEdit}>{canEdit ? 'Guardar perfil' : 'Apenas leitura para este perfil'}</button>
        </form>
      </section>
    </div>
  </WorkspaceShell>
}