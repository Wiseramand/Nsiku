import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ArchivesPanel } from '@/components/workspace/archives-panel'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmArchives, lawFirmCases, lawFirmClients, user as userTable } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Arquivos | NSIKU' }

export default async function ArchivesPage() {
  const context = await requireWorkspacePermission('documents.read')
  const tenantId = context.workspace.tenantId

  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)

    const [archives, clients, cases] = await Promise.all([
      tx.select({
        id: lawFirmArchives.id,
        title: lawFirmArchives.title,
        category: lawFirmArchives.category,
        fileName: lawFirmArchives.fileName,
        mimeType: lawFirmArchives.mimeType,
        fileSize: lawFirmArchives.fileSize,
        notes: lawFirmArchives.notes,
        createdAt: lawFirmArchives.createdAt,
        clientId: lawFirmArchives.clientId,
        clientName: lawFirmClients.fullName,
        caseReference: lawFirmCases.caseReference,
        uploadedByName: userTable.name,
      })
        .from(lawFirmArchives)
        .leftJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmArchives.clientId), eq(lawFirmClients.tenantId, tenantId)))
        .leftJoin(lawFirmCases, and(eq(lawFirmCases.id, lawFirmArchives.caseId), eq(lawFirmCases.tenantId, tenantId)))
        .leftJoin(userTable, eq(userTable.id, lawFirmArchives.uploadedBy))
        .where(eq(lawFirmArchives.tenantId, tenantId))
        .orderBy(desc(lawFirmArchives.createdAt))
        .limit(300),
      tx.select({ id: lawFirmClients.id, name: lawFirmClients.fullName })
        .from(lawFirmClients)
        .where(eq(lawFirmClients.tenantId, tenantId))
        .orderBy(asc(lawFirmClients.fullName))
        .limit(250),
      tx.select({ id: lawFirmCases.id, reference: lawFirmCases.caseReference, title: lawFirmCases.title })
        .from(lawFirmCases)
        .where(eq(lawFirmCases.tenantId, tenantId))
        .orderBy(asc(lawFirmCases.caseReference))
        .limit(250),
    ])

    return {
      archives: archives.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
      clients,
      cases,
    }
  })

  if (!context.workspace.firm) notFound()
  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <ArchivesPanel
        archives={data.archives}
        clients={data.clients}
        cases={data.cases}
        canCreate={context.permissions.includes('documents.create')}
        canManage={context.permissions.includes('documents.manage')}
      />
    </WorkspaceShell>
  )
}
