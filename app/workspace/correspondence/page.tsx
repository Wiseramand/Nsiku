import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { CorrespondencePanel } from '@/components/workspace/correspondence-panel'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmClients, lawFirmCorrespondence } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Protocolo e Correspondência | NSIKU' }

export default async function CorrespondencePage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('documents.read')
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId

  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)

    const [items, clients, cases] = await Promise.all([
      tx.select({
        id: lawFirmCorrespondence.id,
        protocolNumber: lawFirmCorrespondence.protocolNumber,
        direction: lawFirmCorrespondence.direction,
        subject: lawFirmCorrespondence.subject,
        counterparty: lawFirmCorrespondence.counterparty,
        channel: lawFirmCorrespondence.channel,
        externalReference: lawFirmCorrespondence.externalReference,
        recordedDate: lawFirmCorrespondence.recordedDate,
        status: lawFirmCorrespondence.status,
        notes: lawFirmCorrespondence.notes,
        clientName: lawFirmClients.fullName,
        caseReference: lawFirmCases.caseReference,
      })
        .from(lawFirmCorrespondence)
        .leftJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmCorrespondence.clientId), eq(lawFirmClients.tenantId, tenantId)))
        .leftJoin(lawFirmCases, and(eq(lawFirmCases.id, lawFirmCorrespondence.caseId), eq(lawFirmCases.tenantId, tenantId)))
        .where(eq(lawFirmCorrespondence.tenantId, tenantId))
        .orderBy(desc(lawFirmCorrespondence.recordedDate), desc(lawFirmCorrespondence.createdAt))
        .limit(250),
      tx.select({ id: lawFirmClients.id, name: lawFirmClients.fullName })
        .from(lawFirmClients)
        .where(and(eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active')))
        .orderBy(asc(lawFirmClients.fullName))
        .limit(200),
      tx.select({ id: lawFirmCases.id, reference: lawFirmCases.caseReference, title: lawFirmCases.title })
        .from(lawFirmCases)
        .where(eq(lawFirmCases.tenantId, tenantId))
        .orderBy(asc(lawFirmCases.caseReference))
        .limit(200),
    ])

    return { items, clients, cases }
  })

  if (!context.workspace.firm) notFound()
  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <CorrespondencePanel
        items={data.items}
        clients={data.clients}
        cases={data.cases}
        canCreate={context.permissions.includes('documents.create')}
        result={result}
      />
    </WorkspaceShell>
  )
}
