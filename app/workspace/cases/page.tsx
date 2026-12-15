import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { CasesPanel } from '@/components/workspace/legal-panels'
import { ManagementHeading } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmCaseEvents, lawFirmCaseMembers, lawFirmCases, lawFirmClients, lawFirmMemberProfiles, lawFirmMemberships, user as userTable } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Processos | NSIKU' }

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('cases.read')
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId
  const userId = context.session.user.id
  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
    const clients = await tx.select({ id: lawFirmClients.id, name: lawFirmClients.fullName }).from(lawFirmClients)
      .where(and(eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active')))
      .orderBy(asc(lawFirmClients.fullName)).limit(250)
    const members = await tx.select({ id: userTable.id, name: userTable.name }).from(lawFirmMemberships)
      .innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId))
      .innerJoin(lawFirmMemberProfiles, and(
        eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
        eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
        eq(lawFirmMemberProfiles.status, 'active'),
      ))
      .where(eq(lawFirmMemberships.tenantId, tenantId)).orderBy(asc(userTable.name)).limit(250)
    const accessFilter = context.permissions.includes('cases.manage') ? undefined : sql`(
      ${lawFirmCases.assignedLawyerId} = ${userId}
      OR EXISTS (SELECT 1 FROM public.law_firm_case_members AS member
        WHERE member.tenant_id = ${tenantId}::uuid AND member.case_id = ${lawFirmCases.id} AND member.user_id = ${userId})
    )`
    const rows = await tx.select({
      id: lawFirmCases.id, caseReference: lawFirmCases.caseReference, title: lawFirmCases.title,
      clientId: lawFirmCases.clientId, clientName: lawFirmClients.fullName,
      courtCaseNumber: lawFirmCases.courtCaseNumber, opposingParty: lawFirmCases.opposingParty,
      courtName: lawFirmCases.courtName, areaOfLaw: lawFirmCases.areaOfLaw, caseType: lawFirmCases.caseType,
      assignedLawyerId: lawFirmCases.assignedLawyerId, assignedLawyerName: userTable.name,
      status: lawFirmCases.status, description: lawFirmCases.description, openedAt: lawFirmCases.openedAt,
      nextHearingAt: lawFirmCases.nextHearingAt, nextDeadlineAt: lawFirmCases.nextDeadlineAt,
      createdAt: lawFirmCases.createdAt,
    }).from(lawFirmCases)
      .innerJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmCases.clientId), eq(lawFirmClients.tenantId, tenantId)))
      .leftJoin(userTable, eq(userTable.id, lawFirmCases.assignedLawyerId))
      .where(and(eq(lawFirmCases.tenantId, tenantId), ...(accessFilter ? [accessFilter] : [])))
      .orderBy(desc(lawFirmCases.updatedAt)).limit(250)
    const ids = rows.map(({ id }) => id)
    const membersRows = ids.length ? await tx.select({ caseId: lawFirmCaseMembers.caseId, id: userTable.id, name: userTable.name, role: lawFirmCaseMembers.memberRole })
      .from(lawFirmCaseMembers).innerJoin(userTable, eq(userTable.id, lawFirmCaseMembers.userId))
      .where(and(eq(lawFirmCaseMembers.tenantId, tenantId), inArray(lawFirmCaseMembers.caseId, ids))) : []
    const events = ids.length ? await tx.select({ id: lawFirmCaseEvents.id, caseId: lawFirmCaseEvents.caseId, title: lawFirmCaseEvents.title, description: lawFirmCaseEvents.description, eventAt: lawFirmCaseEvents.eventAt, eventType: lawFirmCaseEvents.eventType })
      .from(lawFirmCaseEvents).where(and(eq(lawFirmCaseEvents.tenantId, tenantId), inArray(lawFirmCaseEvents.caseId, ids)))
      .orderBy(desc(lawFirmCaseEvents.eventAt)).limit(500) : []
    return {
      clients,
      members,
      cases: rows.map((item) => {
        const caseMembers = membersRows.filter((member) => member.caseId === item.id)
        return {
          ...item,
          canUpdate: context.permissions.includes('cases.update') && (context.permissions.includes('cases.manage') || item.assignedLawyerId === userId || caseMembers.some((member) => member.id === userId)),
          members: caseMembers.map(({ id, name, role }) => ({ id, name, role })),
          events: events.filter((event) => event.caseId === item.id).slice(0, 12),
        }
      }),
    }
  })
  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <div className="legal-page">
      <ManagementHeading eyebrow="GESTÃO JURÍDICA" title="Cada processo, com contexto e responsabilidade." description="Acompanhe clientes, equipa, estado processual, audiências, prazos e cronologia num espaço seguro." icon="building" />
      <CasesPanel cases={data.cases} clients={data.clients} members={data.members} result={result} canCreate={context.permissions.includes('cases.create')} />
    </div>
  </WorkspaceShell>
}
