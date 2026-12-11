import { and, asc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ManagementHeading, MembersPanel } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import {
  lawFirmDepartments,
  lawFirmJobPositions,
  lawFirmMemberDepartments,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  lawFirmRoles,
  user as userTable,
} from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Equipa do escritório | NSIKU' }

type SearchParams = Promise<{ result?: string }>

export default async function MembersPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireWorkspacePermission('members.read')
  const { result } = await searchParams
  const canReadDepartments = context.permissions.includes('departments.read')
  const canReadPositions = context.permissions.includes('positions.read')
  const canReadRoles = context.permissions.includes('roles.read') || context.permissions.includes('roles.manage')
  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    const members = await tx
      .select({
        userId: lawFirmMemberships.userId,
        role: lawFirmMemberships.role,
        name: userTable.name,
        email: userTable.email,
        status: lawFirmMemberProfiles.status,
        positionId: lawFirmMemberProfiles.positionId,
        supervisorUserId: lawFirmMemberProfiles.supervisorUserId,
        patronoUserId: lawFirmMemberProfiles.patronoUserId,
        barCardNumber: lawFirmMemberProfiles.barCardNumber,
        barCardIssuedAt: lawFirmMemberProfiles.barCardIssuedAt,
        internshipDurationMonths: lawFirmMemberProfiles.internshipDurationMonths,
        internshipEvaluationStatus: lawFirmMemberProfiles.internshipEvaluationStatus,
        internshipEvaluationNotes: lawFirmMemberProfiles.internshipEvaluationNotes,
      })
      .from(lawFirmMemberships)
      .innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId))
      .leftJoin(lawFirmMemberProfiles, and(eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId), eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId)))
      .where(eq(lawFirmMemberships.tenantId, context.workspace.tenantId))
      .orderBy(asc(userTable.name))
    const roles = canReadRoles
      ? await tx.select({ id: lawFirmRoles.id, code: lawFirmRoles.code, name: lawFirmRoles.name, description: lawFirmRoles.description, isSystem: lawFirmRoles.isSystem }).from(lawFirmRoles).where(eq(lawFirmRoles.tenantId, context.workspace.tenantId)).orderBy(asc(lawFirmRoles.name))
      : []
    const departments = canReadDepartments
      ? await tx.select({ id: lawFirmDepartments.id, name: lawFirmDepartments.name, code: lawFirmDepartments.code, description: lawFirmDepartments.description, status: lawFirmDepartments.status, parentId: lawFirmDepartments.parentId }).from(lawFirmDepartments).where(eq(lawFirmDepartments.tenantId, context.workspace.tenantId)).orderBy(asc(lawFirmDepartments.name))
      : []
    const positions = canReadPositions
      ? await tx.select({ id: lawFirmJobPositions.id, title: lawFirmJobPositions.title, code: lawFirmJobPositions.code, description: lawFirmJobPositions.description, status: lawFirmJobPositions.status, departmentId: lawFirmJobPositions.departmentId }).from(lawFirmJobPositions).where(eq(lawFirmJobPositions.tenantId, context.workspace.tenantId)).orderBy(asc(lawFirmJobPositions.title))
      : []
    const assignments = canReadDepartments
      ? await tx.select({ userId: lawFirmMemberDepartments.userId, departmentId: lawFirmMemberDepartments.departmentId, isPrimary: lawFirmMemberDepartments.isPrimary }).from(lawFirmMemberDepartments).where(eq(lawFirmMemberDepartments.tenantId, context.workspace.tenantId))
      : []
    return {
      members: members.map((member) => {
        const memberAssignments = assignments.filter((assignment) => assignment.userId === member.userId)
        return {
          ...member,
          status: member.status ?? 'active',
          positionId: member.positionId ?? null,
          supervisorUserId: member.supervisorUserId ?? null,
          patronoUserId: member.patronoUserId ?? null,
          barCardNumber: member.barCardNumber ?? null,
          barCardIssuedAt: member.barCardIssuedAt ?? null,
          internshipDurationMonths: member.internshipDurationMonths ?? 24,
          internshipEvaluationStatus: member.internshipEvaluationStatus ?? 'in_progress',
          internshipEvaluationNotes: member.internshipEvaluationNotes ?? '',
          departmentIds: memberAssignments.map(({ departmentId }) => departmentId),
          primaryDepartmentId: memberAssignments.find(({ isPrimary }) => isPrimary)?.departmentId ?? null,
        }
      }),
      roles,
      departments,
      positions,
    }
  })

  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <ManagementHeading eyebrow="GESTÃO DA EQUIPA" title="Pessoas e responsabilidades." description="Associe membros existentes aos papéis, departamentos e cargos adequados ao seu trabalho." icon="users" />
    <MembersPanel members={data.members} roles={data.roles} departments={data.departments} positions={data.positions} result={result} canManage={context.permissions.includes('members.manage')} canManageRoles={context.permissions.includes('roles.manage')} canReadDepartments={canReadDepartments} canReadPositions={canReadPositions} />
  </WorkspaceShell>
}
