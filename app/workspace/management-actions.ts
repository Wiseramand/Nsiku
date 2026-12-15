'use server'

import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { and, count, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmDepartments,
  lawFirmJobPositions,
  lawFirmMemberDepartments,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  lawFirmRolePermissions,
  lawFirmRoles,
  user as userTable,
} from '@/lib/db/schema'
import { permissionKeys } from '@/lib/permissions'
import { maybePromoteIntern } from '@/lib/internships'
import { getWorkspaceContext, requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function field(formData: FormData, key: string, maxLength = 500) {
  return String(formData.get(key) ?? '').trim().slice(0, maxLength)
}

function makeCode(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function setTenantContext(tx: Transaction, userId: string, tenantId: string) {
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
  await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
}

async function audit(
  tx: Transaction,
  context: Awaited<ReturnType<typeof requireWorkspacePermission>>,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>,
) {
  await tx.insert(lawFirmAuditLogs).values({
    tenantId: context.workspace.tenantId,
    actorUserId: context.session.user.id,
    action,
    entityType,
    entityId,
    details,
  })
}

export async function createDepartment(formData: FormData) {
  const context = await requireWorkspacePermission('departments.manage')
  const name = field(formData, 'name', 100)
  const description = field(formData, 'description')
  const parentId = field(formData, 'parentId', 36)
  const code = makeCode(name)
  if (name.length < 2 || !code || (parentId && !uuidPattern.test(parentId))) {
    redirect('/workspace/departments?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      if (parentId) {
        const [parent] = await tx
          .select({ id: lawFirmDepartments.id })
          .from(lawFirmDepartments)
          .where(and(eq(lawFirmDepartments.id, parentId), eq(lawFirmDepartments.tenantId, context.workspace.tenantId), eq(lawFirmDepartments.status, 'active')))
          .limit(1)
        if (!parent) throw new Error('invalid-parent')
      }
      const [department] = await tx
        .insert(lawFirmDepartments)
        .values({ tenantId: context.workspace.tenantId, name, code, description, parentId: parentId || null })
        .returning({ id: lawFirmDepartments.id })
      await audit(tx, context, 'department.created', 'department', department.id, { name })
    })
  } catch {
    redirect('/workspace/departments?result=duplicate')
  }

  revalidatePath('/workspace/departments')
  redirect('/workspace/departments?result=department-created')
}

export async function updateDepartment(formData: FormData) {
  const context = await requireWorkspacePermission('departments.manage')
  const id = field(formData, 'id', 36)
  const name = field(formData, 'name', 100)
  const description = field(formData, 'description')
  const status = field(formData, 'status', 10)
  const code = makeCode(name)
  if (!uuidPattern.test(id) || name.length < 2 || !code || !['active', 'inactive'].includes(status)) {
    redirect('/workspace/departments?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      const [updated] = await tx
        .update(lawFirmDepartments)
        .set({ name, code, description, status, updatedAt: new Date() })
        .where(and(eq(lawFirmDepartments.id, id), eq(lawFirmDepartments.tenantId, context.workspace.tenantId)))
        .returning({ id: lawFirmDepartments.id })
      if (!updated) throw new Error('not-found')
      await audit(tx, context, status === 'active' ? 'department.updated' : 'department.deactivated', 'department', id, { name, status })
    })
  } catch {
    redirect('/workspace/departments?result=duplicate')
  }

  revalidatePath('/workspace/departments')
  redirect('/workspace/departments?result=department-updated')
}

export async function createPosition(formData: FormData) {
  const context = await requireWorkspacePermission('positions.manage')
  const title = field(formData, 'title', 100)
  const description = field(formData, 'description')
  const departmentId = field(formData, 'departmentId', 36)
  const code = makeCode(title)
  if (title.length < 2 || !code || (departmentId && !uuidPattern.test(departmentId))) {
    redirect('/workspace/departments?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      if (departmentId) {
        const [department] = await tx
          .select({ id: lawFirmDepartments.id })
          .from(lawFirmDepartments)
          .where(and(eq(lawFirmDepartments.id, departmentId), eq(lawFirmDepartments.tenantId, context.workspace.tenantId), eq(lawFirmDepartments.status, 'active')))
          .limit(1)
        if (!department) throw new Error('invalid-department')
      }
      const [position] = await tx
        .insert(lawFirmJobPositions)
        .values({ tenantId: context.workspace.tenantId, title, code, description, departmentId: departmentId || null })
        .returning({ id: lawFirmJobPositions.id })
      await audit(tx, context, 'position.created', 'position', position.id, { title, departmentId: departmentId || null })
    })
  } catch {
    redirect('/workspace/departments?result=duplicate')
  }

  revalidatePath('/workspace/departments')
  revalidatePath('/workspace/members')
  redirect('/workspace/departments?result=position-created')
}

export async function updatePosition(formData: FormData) {
  const context = await requireWorkspacePermission('positions.manage')
  const id = field(formData, 'id', 36)
  const title = field(formData, 'title', 100)
  const description = field(formData, 'description')
  const departmentId = field(formData, 'departmentId', 36)
  const status = field(formData, 'status', 10)
  const code = makeCode(title)
  if (!uuidPattern.test(id) || title.length < 2 || !code || (departmentId && !uuidPattern.test(departmentId)) || !['active', 'inactive'].includes(status)) {
    redirect('/workspace/departments?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      if (departmentId) {
        const [department] = await tx
          .select({ id: lawFirmDepartments.id })
          .from(lawFirmDepartments)
          .where(and(eq(lawFirmDepartments.id, departmentId), eq(lawFirmDepartments.tenantId, context.workspace.tenantId), eq(lawFirmDepartments.status, 'active')))
          .limit(1)
        if (!department) throw new Error('invalid-department')
      }
      const [updated] = await tx
        .update(lawFirmJobPositions)
        .set({ title, code, description, departmentId: departmentId || null, status, updatedAt: new Date() })
        .where(and(eq(lawFirmJobPositions.id, id), eq(lawFirmJobPositions.tenantId, context.workspace.tenantId)))
        .returning({ id: lawFirmJobPositions.id })
      if (!updated) throw new Error('not-found')
      await audit(tx, context, status === 'active' ? 'position.updated' : 'position.deactivated', 'position', id, { title, status })
    })
  } catch {
    redirect('/workspace/departments?result=duplicate')
  }

  revalidatePath('/workspace/departments')
  revalidatePath('/workspace/members')
  redirect('/workspace/departments?result=position-updated')
}

export async function createRole(formData: FormData) {
  const context = await requireWorkspacePermission('roles.manage')
  const name = field(formData, 'name', 80)
  const description = field(formData, 'description')
  const code = `custom-${makeCode(name)}`
  if (name.length < 2 || code.length < 9) redirect('/workspace/roles?result=invalid')

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      const [role] = await tx
        .insert(lawFirmRoles)
        .values({ tenantId: context.workspace.tenantId, name, code, description, isSystem: false })
        .returning({ id: lawFirmRoles.id })
      await audit(tx, context, 'role.created', 'role', role.id, { name, code })
    })
  } catch {
    redirect('/workspace/roles?result=duplicate')
  }

  revalidatePath('/workspace/roles')
  revalidatePath('/workspace/permissions')
  redirect('/workspace/roles?result=role-created')
}

export async function updateRole(formData: FormData) {
  const context = await requireWorkspacePermission('roles.manage')
  const id = field(formData, 'id', 36)
  const name = field(formData, 'name', 80)
  const description = field(formData, 'description')
  if (!uuidPattern.test(id) || name.length < 2) redirect('/workspace/roles?result=invalid')

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      const [updated] = await tx
        .update(lawFirmRoles)
        .set({ name, description, updatedAt: new Date() })
        .where(and(eq(lawFirmRoles.id, id), eq(lawFirmRoles.tenantId, context.workspace.tenantId)))
        .returning({ id: lawFirmRoles.id })
      if (!updated) throw new Error('not-found')
      await audit(tx, context, 'role.updated', 'role', id, { name })
    })
  } catch {
    redirect('/workspace/roles?result=error')
  }

  revalidatePath('/workspace/roles')
  redirect('/workspace/roles?result=role-updated')
}

export async function deleteRole(formData: FormData) {
  const context = await requireWorkspacePermission('roles.manage')
  const id = field(formData, 'id', 36)
  if (!uuidPattern.test(id)) redirect('/workspace/roles?result=invalid')

  let result = 'role-deleted'
  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      const [role] = await tx
        .select({ id: lawFirmRoles.id, code: lawFirmRoles.code, isSystem: lawFirmRoles.isSystem, name: lawFirmRoles.name })
        .from(lawFirmRoles)
        .where(and(eq(lawFirmRoles.id, id), eq(lawFirmRoles.tenantId, context.workspace.tenantId)))
        .limit(1)
      if (!role || role.isSystem || role.code === 'firm_admin') {
        result = 'role-protected'
        return
      }
      const [usage] = await tx
        .select({ total: count() })
        .from(lawFirmMemberships)
        .where(and(eq(lawFirmMemberships.tenantId, context.workspace.tenantId), eq(lawFirmMemberships.role, role.code)))
      if (usage.total > 0) {
        result = 'role-in-use'
        return
      }
      await audit(tx, context, 'role.deleted', 'role', id, { name: role.name })
      await tx.delete(lawFirmRoles).where(and(eq(lawFirmRoles.id, id), eq(lawFirmRoles.tenantId, context.workspace.tenantId)))
    })
  } catch {
    result = 'error'
  }

  revalidatePath('/workspace/roles')
  revalidatePath('/workspace/permissions')
  redirect(`/workspace/roles?result=${result}`)
}

export async function updateRolePermissions(formData: FormData) {
  const context = await requireWorkspacePermission('permissions.manage')
  const roleId = field(formData, 'roleId', 36)
  const selected = Array.from(new Set(formData.getAll('permission').map((value) => String(value))))
  if (!uuidPattern.test(roleId) || selected.some((key) => !permissionKeys.includes(key as (typeof permissionKeys)[number]))) {
    redirect('/workspace/permissions?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      const [role] = await tx
        .select({ id: lawFirmRoles.id, code: lawFirmRoles.code, name: lawFirmRoles.name })
        .from(lawFirmRoles)
        .where(and(eq(lawFirmRoles.id, roleId), eq(lawFirmRoles.tenantId, context.workspace.tenantId)))
        .limit(1)
      if (!role || role.code === 'firm_admin') throw new Error('protected-role')

      await tx
        .delete(lawFirmRolePermissions)
        .where(and(eq(lawFirmRolePermissions.tenantId, context.workspace.tenantId), eq(lawFirmRolePermissions.roleId, roleId)))
      await tx.insert(lawFirmRolePermissions).values(
        permissionKeys.map((permissionKey) => ({
          tenantId: context.workspace.tenantId,
          roleId,
          permissionKey,
          granted: selected.includes(permissionKey),
        })),
      )
      await audit(tx, context, 'role.permissions.updated', 'role', roleId, { permissionCount: selected.length })
    })
  } catch {
    redirect('/workspace/permissions?result=error')
  }

  revalidatePath('/workspace/permissions')
  revalidatePath('/workspace')
  redirect(`/workspace/permissions?role=${roleId}&result=saved`)
}

export async function addExistingMember(formData: FormData) {
  const context = await requireWorkspacePermission('roles.manage')
  if (!context.permissions.includes('members.manage')) notFound()

  const email = field(formData, 'email', 254).toLowerCase()
  const roleCode = field(formData, 'roleCode', 64)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !roleCode) {
    redirect('/workspace/members?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      await tx.execute(sql`select set_config('app.manage_members', 'on', true)`)
      const [member] = await tx
        .select({ id: userTable.id })
        .from(userTable)
        .where(sql`lower(${userTable.email}) = ${email}`)
        .limit(1)
      const [role] = await tx
        .select({ code: lawFirmRoles.code })
        .from(lawFirmRoles)
        .where(and(eq(lawFirmRoles.tenantId, context.workspace.tenantId), eq(lawFirmRoles.code, roleCode)))
        .limit(1)
      if (!member || !role) throw new Error('member-or-role-unavailable')

      const [existing] = await tx
        .select({ id: lawFirmMemberships.id })
        .from(lawFirmMemberships)
        .where(and(eq(lawFirmMemberships.tenantId, context.workspace.tenantId), eq(lawFirmMemberships.userId, member.id)))
        .limit(1)
      if (existing) throw new Error('member-already-added')

      await tx.insert(lawFirmMemberships).values({ tenantId: context.workspace.tenantId, userId: member.id, role: role.code })
      await tx.insert(lawFirmMemberProfiles).values({ tenantId: context.workspace.tenantId, userId: member.id })
      await audit(tx, context, 'member.added', 'member', null, { roleCode: role.code })
    })
  } catch {
    redirect('/workspace/members?result=member-unavailable')
  }

  revalidatePath('/workspace/members')
  revalidatePath('/workspace/roles')
  redirect('/workspace/members?result=member-added')
}

export async function updateMemberProfile(formData: FormData) {
  const context = await requireWorkspacePermission('members.manage')
  const userId = field(formData, 'userId', 255)
  const roleCode = field(formData, 'roleCode', 64)
  const positionId = field(formData, 'positionId', 36)
  const supervisorUserId = field(formData, 'supervisorUserId', 255)
  const patronoUserId = field(formData, 'patronoUserId', 255)
  const barCardNumber = field(formData, 'barCardNumber', 60)
  const barCardIssuedAt = field(formData, 'barCardIssuedAt', 10)
  const internshipStartedAt = field(formData, 'internshipStartedAt', 10)
  const durationRaw = Number.parseInt(field(formData, 'internshipDurationMonths', 4) || '24', 10)
  const internshipDurationMonths = Number.isFinite(durationRaw) ? Math.min(60, Math.max(6, durationRaw)) : 24
  const internshipEvaluationStatus = field(formData, 'internshipEvaluationStatus', 32) || 'in_progress'
  const internshipEvaluationNotes = field(formData, 'internshipEvaluationNotes', 1000)
  const status = field(formData, 'status', 10)
  const canEditDepartments = context.permissions.includes('departments.read') && field(formData, 'departmentAssignmentsEditable', 1) === '1'
  const canEditPositions = context.permissions.includes('positions.read')
  const departmentIds = canEditDepartments ? Array.from(new Set(formData.getAll('departmentId').map((value) => String(value)))) : []
  const primaryDepartmentId = canEditDepartments ? field(formData, 'primaryDepartmentId', 36) : ''
  if (!userId || userId.length > 255 || !roleCode || !['active', 'inactive'].includes(status)) {
    redirect('/workspace/members?result=invalid')
  }
  if ((positionId && !uuidPattern.test(positionId)) || departmentIds.some((id) => !uuidPattern.test(id)) || (primaryDepartmentId && !uuidPattern.test(primaryDepartmentId)) || (supervisorUserId && supervisorUserId === userId) || (patronoUserId && patronoUserId === userId)) {
    redirect('/workspace/members?result=invalid')
  }
  if (barCardIssuedAt && !/^\d{4}-\d{2}-\d{2}$/.test(barCardIssuedAt)) {
    redirect('/workspace/members?result=invalid')
  }
  if (internshipStartedAt && !/^\d{4}-\d{2}-\d{2}$/.test(internshipStartedAt)) {
    redirect('/workspace/members?result=invalid')
  }
  if (!['in_progress', 'ready_for_evaluation', 'approved', 'extended'].includes(internshipEvaluationStatus)) {
    redirect('/workspace/members?result=invalid')
  }
  if (primaryDepartmentId && !departmentIds.includes(primaryDepartmentId)) redirect('/workspace/members?result=invalid')

  let result = 'member-updated'
  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      const [target] = await tx
        .select({ id: lawFirmMemberships.id, role: lawFirmMemberships.role })
        .from(lawFirmMemberships)
        .where(and(eq(lawFirmMemberships.tenantId, context.workspace.tenantId), eq(lawFirmMemberships.userId, userId)))
        .limit(1)
      const [role] = await tx
        .select({ code: lawFirmRoles.code })
        .from(lawFirmRoles)
        .where(and(eq(lawFirmRoles.tenantId, context.workspace.tenantId), eq(lawFirmRoles.code, roleCode)))
        .limit(1)
      if (!target || !role) throw new Error('invalid-member-or-role')
      if (roleCode !== target.role && !context.permissions.includes('roles.manage')) throw new Error('role-assignment-forbidden')
      if (userId === context.session.user.id && status === 'inactive') {
        result = 'cannot-disable-self'
        return
      }
      if (departmentIds.length) {
        const departments = await tx
          .select({ id: lawFirmDepartments.id })
          .from(lawFirmDepartments)
          .where(and(eq(lawFirmDepartments.tenantId, context.workspace.tenantId), inArray(lawFirmDepartments.id, departmentIds), eq(lawFirmDepartments.status, 'active')))
        if (departments.length !== departmentIds.length) throw new Error('invalid-department')
      }
      const [existingProfile] = await tx
        .select({ positionId: lawFirmMemberProfiles.positionId })
        .from(lawFirmMemberProfiles)
        .where(and(eq(lawFirmMemberProfiles.tenantId, context.workspace.tenantId), eq(lawFirmMemberProfiles.userId, userId)))
        .limit(1)
      const effectivePositionId = canEditPositions ? positionId : (existingProfile?.positionId ?? '')
      if (canEditPositions && effectivePositionId) {
        const [position] = await tx
          .select({ id: lawFirmJobPositions.id })
          .from(lawFirmJobPositions)
          .where(and(eq(lawFirmJobPositions.id, effectivePositionId), eq(lawFirmJobPositions.tenantId, context.workspace.tenantId), eq(lawFirmJobPositions.status, 'active')))
          .limit(1)
        if (!position) throw new Error('invalid-position')
      }
      if (supervisorUserId) {
        const [supervisor] = await tx
          .select({ userId: lawFirmMemberships.userId })
          .from(lawFirmMemberships)
          .where(and(eq(lawFirmMemberships.tenantId, context.workspace.tenantId), eq(lawFirmMemberships.userId, supervisorUserId)))
          .limit(1)
        if (!supervisor) throw new Error('invalid-supervisor')
      }
      if (patronoUserId) {
        const [patrono] = await tx
          .select({ userId: lawFirmMemberships.userId })
          .from(lawFirmMemberships)
          .where(and(eq(lawFirmMemberships.tenantId, context.workspace.tenantId), eq(lawFirmMemberships.userId, patronoUserId)))
          .limit(1)
        if (!patrono) throw new Error('invalid-patrono')
      }

      if ((target.role === 'firm_admin' && (roleCode !== 'firm_admin' || status === 'inactive')) || (roleCode === 'firm_admin' && target.role !== 'firm_admin')) {
        const [activeAdmins] = await tx
          .select({ total: count() })
          .from(lawFirmMemberships)
          .innerJoin(
            lawFirmMemberProfiles,
            and(
              eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
              eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
              eq(lawFirmMemberProfiles.status, 'active'),
            ),
          )
          .where(and(eq(lawFirmMemberships.tenantId, context.workspace.tenantId), eq(lawFirmMemberships.role, 'firm_admin')))
        if (activeAdmins.total <= 1 && target.role === 'firm_admin') {
          result = 'last-admin'
          return
        }
      }

      await tx
        .update(lawFirmMemberships)
        .set({ role: roleCode })
        .where(and(eq(lawFirmMemberships.tenantId, context.workspace.tenantId), eq(lawFirmMemberships.userId, userId)))
      const evaluatedAt = ['ready_for_evaluation', 'approved'].includes(internshipEvaluationStatus) ? new Date() : null
      await tx
        .insert(lawFirmMemberProfiles)
        .values({
          tenantId: context.workspace.tenantId,
          userId,
          positionId: effectivePositionId || null,
          supervisorUserId: supervisorUserId || null,
          patronoUserId: patronoUserId || null,
          barCardNumber: barCardNumber || null,
          barCardIssuedAt: barCardIssuedAt || null,
          internshipStartedAt: internshipStartedAt || null,
          internshipDurationMonths,
          internshipEvaluationStatus,
          internshipEvaluationNotes,
          internshipEvaluatedAt: evaluatedAt,
          status,
        })
        .onConflictDoUpdate({
          target: [lawFirmMemberProfiles.tenantId, lawFirmMemberProfiles.userId],
          set: {
            positionId: effectivePositionId || null,
            supervisorUserId: supervisorUserId || null,
            patronoUserId: patronoUserId || null,
            barCardNumber: barCardNumber || null,
            barCardIssuedAt: barCardIssuedAt || null,
            internshipStartedAt: internshipStartedAt || null,
            internshipDurationMonths,
            internshipEvaluationStatus,
            internshipEvaluationNotes,
            internshipEvaluatedAt: evaluatedAt,
            status,
            updatedAt: new Date(),
          },
        })
      if (canEditDepartments) {
        await tx
          .delete(lawFirmMemberDepartments)
          .where(and(eq(lawFirmMemberDepartments.tenantId, context.workspace.tenantId), eq(lawFirmMemberDepartments.userId, userId)))
        if (departmentIds.length) {
          await tx.insert(lawFirmMemberDepartments).values(
            departmentIds.map((departmentId) => ({
              tenantId: context.workspace.tenantId,
              userId,
              departmentId,
              isPrimary: departmentId === primaryDepartmentId,
            })),
          )
        }
      }
      await audit(tx, context, 'member.profile.updated', 'member', null, { roleCode, status, departmentCount: canEditDepartments ? departmentIds.length : null })
      const promoted = await maybePromoteIntern(tx, context.workspace.tenantId, userId, context.session.user.id)
      if (promoted) result = 'member-promoted'
    })
  } catch {
    result = 'error'
  }

  revalidatePath('/workspace/members')
  revalidatePath('/workspace')
  redirect(`/workspace/members?result=${result}`)
}

export async function evaluateInternByPatrono(formData: FormData) {
  const context = await getWorkspaceContext()
  if (!context.session?.user) redirect('/sign-in')
  if (!context.workspace || context.workspace.memberStatus !== 'active' || context.workspace.firm?.status !== 'active') redirect('/workspace')

  const internUserId = field(formData, 'internUserId', 255)
  const internshipEvaluationStatus = field(formData, 'internshipEvaluationStatus', 32)
  const internshipEvaluationNotes = field(formData, 'internshipEvaluationNotes', 1000)
  if (!internUserId || !['in_progress', 'ready_for_evaluation', 'approved', 'extended'].includes(internshipEvaluationStatus)) {
    redirect('/workspace/my-interns?result=invalid')
  }

  let result = 'evaluation-saved'
  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session!.user.id, context.workspace!.tenantId)
      const [profile] = await tx
        .select({ patronoUserId: lawFirmMemberProfiles.patronoUserId })
        .from(lawFirmMemberProfiles)
        .where(and(eq(lawFirmMemberProfiles.tenantId, context.workspace!.tenantId), eq(lawFirmMemberProfiles.userId, internUserId)))
        .limit(1)
      if (!profile || profile.patronoUserId !== context.session!.user.id) throw new Error('not-your-intern')

      const evaluatedAt = ['ready_for_evaluation', 'approved'].includes(internshipEvaluationStatus) ? new Date() : null
      await tx
        .update(lawFirmMemberProfiles)
        .set({ internshipEvaluationStatus, internshipEvaluationNotes, internshipEvaluatedAt: evaluatedAt, updatedAt: new Date() })
        .where(and(eq(lawFirmMemberProfiles.tenantId, context.workspace!.tenantId), eq(lawFirmMemberProfiles.userId, internUserId)))
      await tx.insert(lawFirmAuditLogs).values({
        tenantId: context.workspace!.tenantId,
        actorUserId: context.session!.user.id,
        action: 'member.internship.evaluated',
        entityType: 'member',
        entityId: null,
        details: { internUserId, internshipEvaluationStatus },
      })
      const promoted = await maybePromoteIntern(tx, context.workspace!.tenantId, internUserId, context.session!.user.id)
      if (promoted) result = 'intern-promoted'
    })
  } catch {
    result = 'error'
  }

  revalidatePath('/workspace/my-interns')
  revalidatePath('/workspace/members')
  redirect(`/workspace/my-interns?result=${result}`)
}
