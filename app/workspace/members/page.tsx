import { headers } from 'next/headers'
import { and, asc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ManagementHeading, MembersPanel } from '@/components/workspace/management-panels'
import { PendingInvitations } from '@/components/workspace/pending-invitations'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { InvitationForm } from '@/components/workspace/invitation-form'
import { db } from '@/lib/db'
import {
  lawFirmDepartments,
  lawFirmInvitations,
  lawFirmJobPositions,
  lawFirmMemberDepartments,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  lawFirmRoles,
  user as userTable,
} from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Equipa do escritório | NSIKU' }

type SearchParams = Promise<{ result?: string }>

const inviteNotices: Record<string, string> = {
  'invite-revoked': 'Convite revogado.',
  'invite-revoke-error': 'Não foi possível revogar o convite.',
}

export default async function MembersPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireWorkspacePermission('members.read')
  const { result } = await searchParams
  const canManage = context.permissions.includes('members.manage')
  const canReadDepartments = context.permissions.includes('departments.read')
  const canReadPositions = context.permissions.includes('positions.read')
  const canReadRoles = context.permissions.includes('roles.read') || context.permissions.includes('roles.manage')
  const headerStore = await headers()
  const configuredOrigin = process.env.BETTER_AUTH_URL?.replace(/\/$/, '')
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host')
  const origin = configuredOrigin || (host ? `${headerStore.get('x-forwarded-proto') ?? 'http'}://${host}` : 'http://localhost:3000')
  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    if (canManage) await tx.execute(sql`select set_config('app.manage_members', 'on', true)`)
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
        internshipStartedAt: lawFirmMemberProfiles.internshipStartedAt,
        internshipDurationMonths: lawFirmMemberProfiles.internshipDurationMonths,
        internshipEvaluationStatus: lawFirmMemberProfiles.internshipEvaluationStatus,
        internshipEvaluationNotes: lawFirmMemberProfiles.internshipEvaluationNotes,
      })
      .from(lawFirmMemberships)
      .innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId))
      .leftJoin(lawFirmMemberProfiles, and(eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId), eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId)))
      .where(eq(lawFirmMemberships.tenantId, context.workspace.tenantId))
      .orderBy(asc(userTable.name))
    const roles = canReadRoles || canManage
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
    const invitations = canManage
      ? await tx
          .select({
            id: lawFirmInvitations.id,
            email: lawFirmInvitations.email,
            role: lawFirmInvitations.role,
            token: lawFirmInvitations.token,
            expiresAt: lawFirmInvitations.expiresAt,
          })
          .from(lawFirmInvitations)
          .where(and(
            eq(lawFirmInvitations.tenantId, context.workspace.tenantId),
            eq(lawFirmInvitations.status, 'pending'),
            sql`${lawFirmInvitations.expiresAt} > NOW()`,
          ))
          .orderBy(asc(lawFirmInvitations.email))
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
          internshipStartedAt: member.internshipStartedAt ?? null,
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
      invitations,
    }
  })

  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <ManagementHeading eyebrow="GESTÃO DA EQUIPA" title="Pessoas e responsabilidades." description="Convide pessoas para a lista de pessoal e associe papéis, departamentos e cargos ao trabalho de cada uma." icon="users" />
    {result && inviteNotices[result] && <p className={`management-result${result.endsWith('error') ? ' management-result--error' : ''}`} role="status">{inviteNotices[result]}</p>}
    {canManage && (
      <section className="management-card members-invite-card">
        <InvitationForm roles={data.roles.filter((role) => role.code !== 'firm_admin' && role.code !== 'client').map(({ code, name, description }) => ({ code, name, description }))} firmName={context.workspace.firm.name} patronos={data.members.filter((member) => member.status === 'active' && member.role !== 'trainee_lawyer' && member.role !== 'client').map((member) => ({ userId: member.userId, name: member.name }))} />
        <PendingInvitations firmName={context.workspace.firm.name} invitations={data.invitations.map((invitation) => ({
          id: invitation.id,
          email: invitation.email,
          roleName: data.roles.find((role) => role.code === invitation.role)?.name ?? defaultRoles.find((role) => role.code === invitation.role)?.name ?? invitation.role,
          expiresAt: new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(invitation.expiresAt),
          url: `${origin}/convite/${invitation.token}`,
        }))} />
      </section>
    )}
    <MembersPanel members={data.members} roles={data.roles} departments={data.departments} positions={data.positions} result={result && inviteNotices[result] ? undefined : result} canManage={canManage} canManageRoles={context.permissions.includes('roles.manage')} canReadDepartments={canReadDepartments} canReadPositions={canReadPositions} />
  </WorkspaceShell>
}
