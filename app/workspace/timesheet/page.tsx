import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { TimesheetPanel } from '@/components/workspace/timesheet-panel'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmClients, lawFirmTimeEntries, user as userTable } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Timesheet | NSIKU' }

export default async function TimesheetPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('cases.read')
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId

  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)

    const [entries, clients, cases] = await Promise.all([
      tx.select({
        id: lawFirmTimeEntries.id,
        userId: lawFirmTimeEntries.userId,
        userName: userTable.name,
        description: lawFirmTimeEntries.description,
        workDate: lawFirmTimeEntries.workDate,
        durationMinutes: lawFirmTimeEntries.durationMinutes,
        hourlyRate: lawFirmTimeEntries.hourlyRate,
        billable: lawFirmTimeEntries.billable,
        status: lawFirmTimeEntries.status,
        clientName: lawFirmClients.fullName,
        caseReference: lawFirmCases.caseReference,
      })
        .from(lawFirmTimeEntries)
        .leftJoin(userTable, eq(userTable.id, lawFirmTimeEntries.userId))
        .leftJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmTimeEntries.clientId), eq(lawFirmClients.tenantId, tenantId)))
        .leftJoin(lawFirmCases, and(eq(lawFirmCases.id, lawFirmTimeEntries.caseId), eq(lawFirmCases.tenantId, tenantId)))
        .where(eq(lawFirmTimeEntries.tenantId, tenantId))
        .orderBy(desc(lawFirmTimeEntries.workDate), desc(lawFirmTimeEntries.createdAt))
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

    return {
      entries: entries.map((e) => ({ ...e, hourlyRate: Number(e.hourlyRate) })),
      clients,
      cases,
    }
  })

  if (!context.workspace.firm) notFound()
  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <TimesheetPanel
        entries={data.entries}
        clients={data.clients}
        cases={data.cases}
        currentUserId={context.session.user.id}
        canBill={context.permissions.includes('finance.manage')}
        result={result}
      />
    </WorkspaceShell>
  )
}
