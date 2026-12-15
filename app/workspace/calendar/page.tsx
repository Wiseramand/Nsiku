import { and, asc, desc, eq, gte, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { CalendarPanel } from '@/components/workspace/legal-panels'
import { DeadlineCalculator } from '@/components/workspace/deadline-calculator'
import { ManagementHeading } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmCalendarEvents, lawFirmCaseMembers, lawFirmCases, lawFirmClients, lawFirmMemberProfiles, lawFirmMemberships, user as userTable } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Agenda jurídica | NSIKU' }

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('calendar.read')
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId
  const userId = context.session.user.id
  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
    const [cases, clients, members, events] = await Promise.all([
      tx.select({ id: lawFirmCases.id, reference: lawFirmCases.caseReference, title: lawFirmCases.title, assignedLawyerId: lawFirmCases.assignedLawyerId }).from(lawFirmCases)
        .where(and(eq(lawFirmCases.tenantId, tenantId), ...(context.permissions.includes('cases.manage') ? [] : [sql`(${lawFirmCases.assignedLawyerId} = ${userId} OR EXISTS (SELECT 1 FROM public.law_firm_case_members member WHERE member.tenant_id = ${tenantId}::uuid AND member.case_id = ${lawFirmCases.id} AND member.user_id = ${userId}))`])))
        .orderBy(asc(lawFirmCases.caseReference)).limit(250),
      tx.select({ id: lawFirmClients.id, name: lawFirmClients.fullName }).from(lawFirmClients).where(and(eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active'))).orderBy(asc(lawFirmClients.fullName)).limit(250),
      tx.select({ id: userTable.id, name: userTable.name }).from(lawFirmMemberships)
        .innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId))
        .innerJoin(lawFirmMemberProfiles, and(eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId), eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId), eq(lawFirmMemberProfiles.status, 'active')))
        .where(eq(lawFirmMemberships.tenantId, tenantId)).orderBy(asc(userTable.name)).limit(250),
      tx.select({
        id: lawFirmCalendarEvents.id, eventType: lawFirmCalendarEvents.eventType, title: lawFirmCalendarEvents.title,
        description: lawFirmCalendarEvents.description, startsAt: lawFirmCalendarEvents.startsAt, endsAt: lawFirmCalendarEvents.endsAt,
        allDay: lawFirmCalendarEvents.allDay, caseId: lawFirmCalendarEvents.caseId, clientId: lawFirmCalendarEvents.clientId,
        assignedUserId: lawFirmCalendarEvents.assignedUserId, location: lawFirmCalendarEvents.location, status: lawFirmCalendarEvents.status,
        caseReference: lawFirmCases.caseReference, clientName: lawFirmClients.fullName, assignedUserName: userTable.name,
      }).from(lawFirmCalendarEvents)
        .leftJoin(lawFirmCases, and(eq(lawFirmCases.id, lawFirmCalendarEvents.caseId), eq(lawFirmCases.tenantId, tenantId)))
        .leftJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmCalendarEvents.clientId), eq(lawFirmClients.tenantId, tenantId)))
        .leftJoin(userTable, eq(userTable.id, lawFirmCalendarEvents.assignedUserId))
        .where(and(
          eq(lawFirmCalendarEvents.tenantId, tenantId),
          gte(lawFirmCalendarEvents.startsAt, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
          context.permissions.includes('cases.manage') ? undefined : sql`(
            ${lawFirmCalendarEvents.caseId} IS NULL
            OR ${lawFirmCalendarEvents.assignedUserId} = ${userId}
            OR EXISTS (
              SELECT 1 FROM public.law_firm_case_members AS member
              WHERE member.tenant_id = ${tenantId}::uuid
                AND member.case_id = ${lawFirmCalendarEvents.caseId}
                AND member.user_id = ${userId}
            )
            OR EXISTS (
              SELECT 1 FROM public.law_firm_cases AS legal_case
              WHERE legal_case.id = ${lawFirmCalendarEvents.caseId}
                AND legal_case.tenant_id = ${tenantId}::uuid
                AND legal_case.assigned_lawyer_id = ${userId}
            )
          )`,
        ))
        .orderBy(asc(lawFirmCalendarEvents.startsAt)).limit(250),
    ])
    return { cases: cases.map(({ id, reference, title }) => ({ id, reference, title })), clients, members, events }
  })
  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <div className="legal-page">
      <ManagementHeading eyebrow="AGENDA JURÍDICA" title="Prazos claros. Compromissos no momento certo." description="Organize audiências, reuniões, atendimentos e datas críticas do escritório." icon="building" />
      <DeadlineCalculator cases={data.cases} canManage={context.permissions.includes('calendar.manage')} />
      <CalendarPanel events={data.events} cases={data.cases} clients={data.clients} members={data.members} result={result} canManage={context.permissions.includes('calendar.manage')} />
    </div>
  </WorkspaceShell>
}
