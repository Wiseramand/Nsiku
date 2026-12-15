import { notFound } from 'next/navigation'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { SecurityPanel } from '@/components/workspace/security-panel'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Segurança da conta | NSIKU' }

export default async function SecurityPage() {
  const context = await requireWorkspacePermission('dashboard.read', { allowWhenSuspended: true })
  const firm = context.workspace.firm
  if (!firm) notFound()
  const twoFactorEnabled = Boolean((context.session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled)

  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
    <div className="workspace-heading"><div><span className="eyebrow">ACESSO E SEGURANÇA</span><h1>Segurança da conta.</h1><p>Proteja o seu acesso com a verificação de dois factores (2FA).</p></div><span className="date-chip">CONTA PESSOAL</span></div>
    <SecurityPanel enabled={twoFactorEnabled} email={context.session.user.email} />
  </WorkspaceShell>
}