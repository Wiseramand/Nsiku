import { asc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ClientsPanel } from '@/components/workspace/legal-panels'
import { ManagementHeading } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmClients } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Clientes | NSIKU' }

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('clients.read')
  const { result } = await searchParams
  const clients = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    return tx.select({
      id: lawFirmClients.id,
      fullName: lawFirmClients.fullName,
      clientType: lawFirmClients.clientType,
      nif: lawFirmClients.nif,
      email: lawFirmClients.email,
      phone: lawFirmClients.phone,
      address: lawFirmClients.address,
      status: lawFirmClients.status,
      notes: lawFirmClients.notes,
      createdAt: lawFirmClients.createdAt,
    }).from(lawFirmClients)
      .where(eq(lawFirmClients.tenantId, context.workspace.tenantId))
      .orderBy(asc(lawFirmClients.fullName))
      .limit(250)
  })
  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <div className="legal-page">
      <ManagementHeading eyebrow="CLIENTES E RELAÇÕES" title="Relações bem cuidadas. Casos bem acompanhados." description="Mantenha os dados dos clientes organizados e associados ao trabalho jurídico do escritório." icon="users" />
      <ClientsPanel clients={clients} result={result} canManage={context.permissions.includes('clients.manage')} />
    </div>
  </WorkspaceShell>
}
