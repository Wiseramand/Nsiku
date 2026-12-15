import { notFound } from 'next/navigation'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { LegalAiAssistant } from '@/components/workspace/legal-ai-assistant'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'NSIKU Intelligence | NSIKU' }

export default async function IntelligencePage() {
  const context = await requireWorkspacePermission('documents.read', { module: 'intelligence' })
  if (!context.workspace.firm) notFound()

  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <LegalAiAssistant />
  </WorkspaceShell>
}
