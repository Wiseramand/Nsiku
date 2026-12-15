import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { nsikuFirmProfiles } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'
import { saveFirmProfile, toggleOnboardingStep } from './actions'

export const metadata = { title: 'Primeiros passos | NSIKU' }

const steps = [
  ['profile', 'Complete o perfil do escritório', 'Registe os dados institucionais e os contactos oficiais.'],
  ['team', 'Convide a sua equipa', 'Adicione os membros e atribua apenas os acessos necessários.'],
  ['case', 'Registe o primeiro processo', 'Organize o caso, os responsáveis e os prazos num único espaço.'],
  ['document', 'Prepare um documento', 'Crie um rascunho e encaminhe-o para revisão antes de partilhar.'],
  ['security', 'Reveja os acessos', 'Confirme os papéis, permissões e práticas de segurança da equipa.'],
] as const

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('dashboard.read')
  const firm = context.workspace.firm
  if (!firm) notFound()
  const { result } = await searchParams
  const [profile] = await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    return tx.select().from(nsikuFirmProfiles).where(eq(nsikuFirmProfiles.firmId, context.workspace.tenantId)).limit(1)
  })
  const completed = new Set(profile?.completedSteps ?? [])
  const percent = Math.round(completed.size / steps.length * 100)
  const canEdit = context.workspace.roleCode === 'firm_admin'

  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
    <div className="workspace-heading"><div><span className="eyebrow">CONFIGURAÇÃO DO ESCRITÓRIO</span><h1>Primeiros passos.</h1><p>Prepare o espaço jurídico da sua equipa, com segurança e ao seu ritmo.</p></div><span className="date-chip">{percent}% CONCLUÍDO</span></div>
    {result === 'profile-saved' && <p className="support-notice" role="status">Perfil do escritório atualizado.</p>}
    {result === 'invalid' && <p className="support-notice support-notice--error" role="alert">Verifique o nome e o endereço de e-mail informado.</p>}
    {result === 'forbidden' && <p className="support-notice support-notice--error" role="alert">Apenas a administração do escritório pode alterar esta configuração.</p>}
    <div className="onboarding-progress"><span style={{ width: `${percent}%` }} /><small>{completed.size} de {steps.length} etapas</small></div>
    <div className="support-layout onboarding-layout">
      <section className="support-card"><div className="support-card-heading"><div><span className="eyebrow">ETAPAS RECOMENDADAS</span><h2>Uma base pronta para trabalhar</h2></div><span className="support-count">{completed.size}/{steps.length}</span></div>
        <ol className="onboarding-checklist">{steps.map(([id, title, description], index) => <li key={id} className={completed.has(id) ? 'is-complete' : ''}><form action={toggleOnboardingStep}><input type="hidden" name="step" value={id} /><button type="submit" disabled={!canEdit} aria-label={`${completed.has(id) ? 'Desmarcar' : 'Concluir'}: ${title}`}><span>{completed.has(id) ? '✓' : String(index + 1).padStart(2, '0')}</span></button></form><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol>
      </section>
      <section className="support-card"><div className="support-card-heading"><div><span className="eyebrow">IDENTIDADE INSTITUCIONAL</span><h2>Perfil do escritório</h2></div></div>
        <form action={saveFirmProfile} className="support-form onboarding-form">
          <label>Denominação legal<input name="legalName" defaultValue={profile?.legalName || firm.name} required maxLength={180} /></label>
          <div className="support-form-row"><label>NIF<input name="nif" defaultValue={profile?.nif ?? ''} maxLength={40} /></label><label>Província<input name="province" defaultValue={profile?.province ?? ''} maxLength={80} placeholder="Luanda" /></label></div>
          <div className="support-form-row"><label>Telefone<input name="phone" defaultValue={profile?.phone ?? ''} maxLength={40} /></label><label>E-mail de contacto<input type="email" name="contactEmail" defaultValue={profile?.contactEmail ?? ''} maxLength={254} /></label></div>
          <label>Morada<input name="address" defaultValue={profile?.address ?? ''} maxLength={240} /></label>
          <label>Website<input type="url" name="website" defaultValue={profile?.website ?? ''} maxLength={200} placeholder="https://" /></label>
          <button className="button-primary" disabled={!canEdit}>{canEdit ? 'Guardar perfil' : 'Apenas leitura para este perfil'}</button>
        </form>
      </section>
    </div>
  </WorkspaceShell>
}
