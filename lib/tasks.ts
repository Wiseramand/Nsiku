import 'server-only'

import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmMemberDepartments,
  lawFirmTaskApprovalEvents,
  lawFirmTaskCollaborators,
  lawFirmTasks,
  lawFirmNotifications,
} from '@/lib/db/schema'
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
export type TaskContext = {
  session: { user: { id: string } }
  workspace: { tenantId: string }
  permissions: string[]
}

export async function setTenantContext(tx: Transaction, userId: string, tenantId: string) {
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
  await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
}

export async function getTaskForUser(
  tx: Transaction,
  context: TaskContext,
  taskId: string,
) {
  const tenantId = context.workspace.tenantId
  const userId = context.session.user.id
  const [task] = await tx
    .select()
    .from(lawFirmTasks)
    .where(and(eq(lawFirmTasks.id, taskId), eq(lawFirmTasks.tenantId, tenantId)))
    .limit(1)
    .for('update')

  if (!task) return null
  if (context.permissions.includes('tasks.manage')) return task
  if (
    task.createdBy === userId ||
    task.assigneeUserId === userId ||
    task.supervisorUserId === userId
  ) {
    return task
  }

  const [collaboration] = await tx
    .select({ id: lawFirmTaskCollaborators.id })
    .from(lawFirmTaskCollaborators)
    .where(
      and(
        eq(lawFirmTaskCollaborators.tenantId, tenantId),
        eq(lawFirmTaskCollaborators.taskId, task.id),
        eq(lawFirmTaskCollaborators.userId, userId),
      ),
    )
    .limit(1)
  if (collaboration) return task

  if (task.assigneeDepartmentId) {
    const [departmentMembership] = await tx
      .select({ userId: lawFirmMemberDepartments.userId })
      .from(lawFirmMemberDepartments)
      .where(
        and(
          eq(lawFirmMemberDepartments.tenantId, tenantId),
          eq(lawFirmMemberDepartments.departmentId, task.assigneeDepartmentId),
          eq(lawFirmMemberDepartments.userId, userId),
        ),
      )
      .limit(1)
    if (departmentMembership) return task
  }

  const [pendingApproval] = await tx
    .select({ id: lawFirmTaskApprovalEvents.id })
    .from(lawFirmTaskApprovalEvents)
    .where(
      and(
        eq(lawFirmTaskApprovalEvents.tenantId, tenantId),
        eq(lawFirmTaskApprovalEvents.taskId, task.id),
        eq(lawFirmTaskApprovalEvents.attempt, task.approvalAttempt),
        eq(lawFirmTaskApprovalEvents.approverUserId, userId),
        eq(lawFirmTaskApprovalEvents.decision, 'pending'),
      ),
    )
    .limit(1)
  return pendingApproval ? task : null
}

export async function canUpdateTask(
  tx: Transaction,
  context: TaskContext,
  task: typeof lawFirmTasks.$inferSelect,
) {
  if (context.permissions.includes('tasks.manage')) return true
  const userId = context.session.user.id
  if (
    task.createdBy === userId ||
    task.assigneeUserId === userId ||
    task.supervisorUserId === userId
  ) {
    return true
  }

  const [collaboration] = await tx
    .select({ id: lawFirmTaskCollaborators.id })
    .from(lawFirmTaskCollaborators)
    .where(
      and(
        eq(lawFirmTaskCollaborators.tenantId, context.workspace.tenantId),
        eq(lawFirmTaskCollaborators.taskId, task.id),
        eq(lawFirmTaskCollaborators.userId, userId),
      ),
    )
    .limit(1)
  if (collaboration) return true

  if (task.assigneeDepartmentId) {
    const [departmentMembership] = await tx
      .select({ userId: lawFirmMemberDepartments.userId })
      .from(lawFirmMemberDepartments)
      .where(
        and(
          eq(lawFirmMemberDepartments.tenantId, context.workspace.tenantId),
          eq(lawFirmMemberDepartments.departmentId, task.assigneeDepartmentId),
          eq(lawFirmMemberDepartments.userId, userId),
        ),
      )
      .limit(1)
    return Boolean(departmentMembership)
  }

  return false
}

export async function getTaskParticipants(
  tx: Transaction,
  tenantId: string,
  task: typeof lawFirmTasks.$inferSelect,
) {
  const participants = new Set<string>([task.createdBy])
  if (task.assigneeUserId) participants.add(task.assigneeUserId)
  if (task.supervisorUserId) participants.add(task.supervisorUserId)

  const collaborators = await tx
    .select({ userId: lawFirmTaskCollaborators.userId })
    .from(lawFirmTaskCollaborators)
    .where(
      and(
        eq(lawFirmTaskCollaborators.tenantId, tenantId),
        eq(lawFirmTaskCollaborators.taskId, task.id),
      ),
    )
  for (const { userId } of collaborators) participants.add(userId)

  if (task.assigneeDepartmentId) {
    const departmentMembers = await tx
      .select({ userId: lawFirmMemberDepartments.userId })
      .from(lawFirmMemberDepartments)
      .where(
        and(
          eq(lawFirmMemberDepartments.tenantId, tenantId),
          eq(lawFirmMemberDepartments.departmentId, task.assigneeDepartmentId),
        ),
      )
    for (const { userId } of departmentMembers) participants.add(userId)
  }

  const approvers = await tx
    .select({ userId: lawFirmTaskApprovalEvents.approverUserId })
    .from(lawFirmTaskApprovalEvents)
    .where(
      and(
        eq(lawFirmTaskApprovalEvents.tenantId, tenantId),
        eq(lawFirmTaskApprovalEvents.taskId, task.id),
        eq(lawFirmTaskApprovalEvents.attempt, task.approvalAttempt),
      ),
    )
  for (const { userId } of approvers) participants.add(userId)
  return [...participants]
}

export async function notifyUsers(
  tx: Transaction,
  input: {
    tenantId: string
    taskId: string | null
    userIds: string[]
    type: string
    title: string
    body?: string
    excludeUserId?: string
  },
) {
  const userIds = [...new Set(input.userIds)].filter(
    (userId) => userId && userId !== input.excludeUserId,
  )
  if (!userIds.length) return
  await tx.insert(lawFirmNotifications).values(
    userIds.map((userId) => ({
      tenantId: input.tenantId,
      userId,
      taskId: input.taskId,
      notificationType: input.type,
      title: input.title,
      body: input.body ?? '',
    })),
  )
}

export async function auditTaskAction(
  tx: Transaction,
  context: TaskContext,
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
