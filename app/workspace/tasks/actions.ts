'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmApprovalSteps,
  lawFirmApprovalWorkflows,
  lawFirmDepartments,
  lawFirmMemberDepartments,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  lawFirmNotifications,
  lawFirmRolePermissions,
  lawFirmRoles,
  lawFirmTaskApprovalEvents,
  lawFirmTaskCollaborators,
  lawFirmTaskComments,
  lawFirmTasks,
  user as userTable,
} from '@/lib/db/schema'
import {
  auditTaskAction,
  canUpdateTask,
  getTaskForUser,
  getTaskParticipants,
  notifyUsers,
  setTenantContext,
} from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const taskPath = '/workspace/tasks'

function field(formData: FormData, key: string, maxLength = 500) {
  return String(formData.get(key) ?? '').trim().slice(0, maxLength)
}

function selectedFields(formData: FormData, key: string, max = 20) {
  return [...new Set(formData.getAll(key).map((value) => String(value).trim()).filter(Boolean))].slice(0, max)
}

function returnToTasks(formData: FormData, result: string): never {
  const view = field(formData, 'returnView', 16)
  redirect(`${taskPath}?view=${['kanban', 'list', 'calendar'].includes(view) ? view : 'kanban'}&result=${result}`)
}

async function getAuthorizedApproverIds(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], tenantId: string, userIds: string[]) {
  if (!userIds.length) return []
  const rows = await tx
    .select({ userId: lawFirmMemberships.userId })
    .from(lawFirmMemberships)
    .innerJoin(
      lawFirmMemberProfiles,
      and(
        eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
        eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
        eq(lawFirmMemberProfiles.status, 'active'),
      ),
    )
    .innerJoin(
      lawFirmRoles,
      and(
        eq(lawFirmRoles.tenantId, lawFirmMemberships.tenantId),
        eq(lawFirmRoles.code, lawFirmMemberships.role),
      ),
    )
    .innerJoin(
      lawFirmRolePermissions,
      and(
        eq(lawFirmRolePermissions.tenantId, lawFirmRoles.tenantId),
        eq(lawFirmRolePermissions.roleId, lawFirmRoles.id),
        eq(lawFirmRolePermissions.permissionKey, 'approvals.manage'),
        eq(lawFirmRolePermissions.granted, true),
      ),
    )
    .where(and(eq(lawFirmMemberships.tenantId, tenantId), inArray(lawFirmMemberships.userId, userIds)))
  return rows.map(({ userId }) => userId)
}

async function validateAssignment(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], tenantId: string, assignee: string) {
  const [kind, id] = assignee.split(':', 2)
  if (kind === 'user' && id && id.length <= 255) {
    const [member] = await tx
      .select({ userId: lawFirmMemberships.userId })
      .from(lawFirmMemberships)
      .innerJoin(
        lawFirmMemberProfiles,
        and(
          eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
          eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
          eq(lawFirmMemberProfiles.status, 'active'),
        ),
      )
      .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.userId, id)))
      .limit(1)
    return member ? { userId: id, departmentId: null } : null
  }
  if (kind === 'department' && id && uuidPattern.test(id)) {
    const [department] = await tx
      .select({ id: lawFirmDepartments.id })
      .from(lawFirmDepartments)
      .where(and(eq(lawFirmDepartments.tenantId, tenantId), eq(lawFirmDepartments.id, id), eq(lawFirmDepartments.status, 'active')))
      .limit(1)
    return department ? { userId: null, departmentId: id } : null
  }
  return null
}

export async function createTask(formData: FormData) {
  const context = await requireWorkspacePermission('tasks.manage')
  const title = field(formData, 'title', 140)
  const description = field(formData, 'description', 4000)
  const assignee = field(formData, 'assignee', 300)
  const priority = field(formData, 'priority', 16)
  const dueValue = field(formData, 'dueAt', 40)
  const supervisorUserId = field(formData, 'supervisorUserId', 255)
  const relatedCaseReference = field(formData, 'relatedCaseReference', 80)
  const workflowId = field(formData, 'workflowId', 36)
  const collaborators = selectedFields(formData, 'collaborator', 20)
  const dueAt = dueValue ? new Date(dueValue) : null
  if (
    title.length < 4 ||
    !assignee ||
    !['low', 'normal', 'high', 'urgent'].includes(priority) ||
    (dueAt && Number.isNaN(dueAt.getTime())) ||
    (workflowId && !uuidPattern.test(workflowId))
  ) {
    returnToTasks(formData, 'invalid')
  }

  let createdTaskId = ''
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const assignment = await validateAssignment(tx, tenantId, assignee)
      if (!assignment) throw new Error('invalid-assignee')
      if (supervisorUserId) {
        if (supervisorUserId === actorId || supervisorUserId === assignment.userId) throw new Error('invalid-supervisor')
        const [supervisor] = await tx
          .select({ userId: lawFirmMemberships.userId })
          .from(lawFirmMemberships)
          .innerJoin(
            lawFirmMemberProfiles,
            and(
              eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
              eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
              eq(lawFirmMemberProfiles.status, 'active'),
            ),
          )
          .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.userId, supervisorUserId)))
          .limit(1)
        if (!supervisor) throw new Error('invalid-supervisor')
      }
      if (collaborators.length) {
        const activeCollaborators = await tx
          .select({ userId: lawFirmMemberships.userId })
          .from(lawFirmMemberships)
          .innerJoin(
            lawFirmMemberProfiles,
            and(
              eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
              eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
              eq(lawFirmMemberProfiles.status, 'active'),
            ),
          )
          .where(and(eq(lawFirmMemberships.tenantId, tenantId), inArray(lawFirmMemberships.userId, collaborators)))
        if (activeCollaborators.length !== collaborators.length) throw new Error('invalid-collaborator')
      }

      if (workflowId) {
        const [workflow] = await tx
          .select({ id: lawFirmApprovalWorkflows.id })
          .from(lawFirmApprovalWorkflows)
          .where(and(eq(lawFirmApprovalWorkflows.id, workflowId), eq(lawFirmApprovalWorkflows.tenantId, tenantId), eq(lawFirmApprovalWorkflows.isActive, true)))
          .limit(1)
        const [firstStep] = await tx
          .select({ id: lawFirmApprovalSteps.id })
          .from(lawFirmApprovalSteps)
          .where(and(eq(lawFirmApprovalSteps.tenantId, tenantId), eq(lawFirmApprovalSteps.workflowId, workflowId)))
          .orderBy(asc(lawFirmApprovalSteps.stepNumber))
          .limit(1)
        if (!workflow || !firstStep) throw new Error('invalid-workflow')
      }

      const [task] = await tx
        .insert(lawFirmTasks)
        .values({
          tenantId,
          title,
          description,
          createdBy: actorId,
          assigneeUserId: assignment.userId,
          assigneeDepartmentId: assignment.departmentId,
          supervisorUserId: supervisorUserId || null,
          relatedCaseReference: relatedCaseReference || null,
          priority,
          approvalWorkflowId: workflowId || null,
          dueAt,
        })
        .returning({ id: lawFirmTasks.id })
      createdTaskId = task.id

      if (collaborators.length) {
        await tx.insert(lawFirmTaskCollaborators).values(
          collaborators.map((userId) => ({ tenantId, taskId: task.id, userId })),
        )
      }

      const recipients = new Set(collaborators)
      if (assignment.userId) recipients.add(assignment.userId)
      if (assignment.departmentId) {
        const members = await tx
          .select({ userId: lawFirmMemberDepartments.userId })
          .from(lawFirmMemberDepartments)
          .innerJoin(
            lawFirmMemberProfiles,
            and(
              eq(lawFirmMemberProfiles.tenantId, lawFirmMemberDepartments.tenantId),
              eq(lawFirmMemberProfiles.userId, lawFirmMemberDepartments.userId),
              eq(lawFirmMemberProfiles.status, 'active'),
            ),
          )
          .where(and(eq(lawFirmMemberDepartments.tenantId, tenantId), eq(lawFirmMemberDepartments.departmentId, assignment.departmentId)))
        members.forEach(({ userId }) => recipients.add(userId))
      }
      await notifyUsers(tx, {
        tenantId,
        taskId: task.id,
        userIds: [...recipients],
        type: 'task.assigned',
        title: 'Nova tarefa atribuída',
        body: title,
        excludeUserId: actorId,
      })
      await auditTaskAction(tx, context, 'task.created', 'task', task.id, {
        title,
        priority,
        assigneeUserId: assignment.userId,
        assigneeDepartmentId: assignment.departmentId,
        approvalWorkflowId: workflowId || null,
      })
    })
  } catch {
    returnToTasks(formData, 'assignment-error')
  }

  revalidatePath(taskPath)
  revalidatePath('/workspace')
  redirect(`${taskPath}?view=${field(formData, 'returnView', 16) || 'kanban'}&result=task-created&task=${createdTaskId}`)
}

export async function updateTaskStatus(formData: FormData) {
  const context = await requireWorkspacePermission('tasks.update')
  const taskId = field(formData, 'taskId', 36)
  const status = field(formData, 'status', 20)
  if (!uuidPattern.test(taskId) || !['in_progress', 'completed', 'cancelled'].includes(status)) {
    returnToTasks(formData, 'invalid')
  }

  let result = 'task-updated'
  try {
    await db.transaction(async (tx) => {
      await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
      const task = await getTaskForUser(tx, context, taskId)
      if (!task || !(await canUpdateTask(tx, context, task))) throw new Error('task-unavailable')
      const isManager = context.permissions.includes('tasks.manage')
      if (status === 'cancelled' && !isManager) throw new Error('manager-only')
      if (status === 'completed' && task.approvalWorkflowId) throw new Error('approval-required')
      if (status === 'completed' && !['pending', 'in_progress', 'rejected'].includes(task.status)) throw new Error('invalid-transition')
      if (status === 'in_progress' && !['pending', 'rejected'].includes(task.status)) throw new Error('invalid-transition')
      if (status === 'cancelled' && ['completed', 'cancelled'].includes(task.status)) throw new Error('invalid-transition')

      await tx
        .update(lawFirmTasks)
        .set({ status, completedAt: status === 'completed' ? new Date() : null, updatedAt: new Date() })
        .where(and(eq(lawFirmTasks.id, task.id), eq(lawFirmTasks.tenantId, context.workspace.tenantId)))
      if (status === 'cancelled') {
        await tx
          .update(lawFirmTaskApprovalEvents)
          .set({ decision: 'cancelled' })
          .where(and(eq(lawFirmTaskApprovalEvents.tenantId, context.workspace.tenantId), eq(lawFirmTaskApprovalEvents.taskId, task.id), eq(lawFirmTaskApprovalEvents.decision, 'pending')))
      }
      const recipients = await getTaskParticipants(tx, context.workspace.tenantId, task)
      await notifyUsers(tx, {
        tenantId: context.workspace.tenantId,
        taskId: task.id,
        userIds: recipients,
        type: status === 'completed' ? 'task.completed' : 'task.updated',
        title: status === 'completed' ? 'Tarefa concluída' : status === 'cancelled' ? 'Tarefa cancelada' : 'Tarefa atualizada',
        body: task.title,
        excludeUserId: context.session.user.id,
      })
      await auditTaskAction(tx, context, `task.${status}`, 'task', task.id, { previousStatus: task.status })
    })
  } catch (error) {
    result = error instanceof Error && error.message === 'approval-required' ? 'approval-required' : 'task-unavailable'
  }

  revalidatePath(taskPath)
  if (result !== 'task-updated') returnToTasks(formData, result)
  returnToTasks(formData, result)
}

export async function submitTaskForApproval(formData: FormData) {
  const context = await requireWorkspacePermission('tasks.update')
  const taskId = field(formData, 'taskId', 36)
  if (!uuidPattern.test(taskId)) returnToTasks(formData, 'invalid')

  let result = 'approval-requested'
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const task = await getTaskForUser(tx, context, taskId)
      if (!task || !(await canUpdateTask(tx, context, task))) throw new Error('task-unavailable')
      if (!['pending', 'in_progress', 'rejected'].includes(task.status) || (!task.approvalWorkflowId && !task.supervisorUserId)) {
        throw new Error('workflow-unavailable')
      }

      const attempt = task.approvalAttempt + 1
      if (task.supervisorUserId) {
        if (task.supervisorUserId === task.createdBy || task.supervisorUserId === task.assigneeUserId) throw new Error('workflow-needs-update')
        if (task.approvalWorkflowId) {
          const [workflow] = await tx
            .select({ id: lawFirmApprovalWorkflows.id, isActive: lawFirmApprovalWorkflows.isActive })
            .from(lawFirmApprovalWorkflows)
            .where(and(eq(lawFirmApprovalWorkflows.id, task.approvalWorkflowId), eq(lawFirmApprovalWorkflows.tenantId, tenantId)))
            .limit(1)
          if (!workflow?.isActive) throw new Error('workflow-unavailable')
        }
        await tx.insert(lawFirmTaskApprovalEvents).values({
          tenantId,
          taskId: task.id,
          attempt,
          stepNumber: 0,
          approverUserId: task.supervisorUserId,
          decision: 'pending',
        })
        await tx
          .update(lawFirmTasks)
          .set({ status: 'awaiting_review', approvalAttempt: attempt, updatedAt: new Date() })
          .where(and(eq(lawFirmTasks.id, task.id), eq(lawFirmTasks.tenantId, tenantId)))
        await notifyUsers(tx, {
          tenantId,
          taskId: task.id,
          userIds: [task.supervisorUserId],
          type: 'task.review.requested',
          title: 'Revisão interna pendente',
          body: task.title,
        })
        await auditTaskAction(tx, context, 'task.review.requested', 'task', task.id, { attempt, workflowId: task.approvalWorkflowId })
        result = 'review-requested'
        return
      }

      const [workflow] = await tx
        .select({ id: lawFirmApprovalWorkflows.id, isActive: lawFirmApprovalWorkflows.isActive })
        .from(lawFirmApprovalWorkflows)
        .where(and(eq(lawFirmApprovalWorkflows.id, task.approvalWorkflowId!), eq(lawFirmApprovalWorkflows.tenantId, tenantId)))
        .limit(1)
      if (!workflow?.isActive) throw new Error('workflow-unavailable')
      const steps = await tx
        .select({ stepNumber: lawFirmApprovalSteps.stepNumber, approverUserId: lawFirmApprovalSteps.approverUserId })
        .from(lawFirmApprovalSteps)
        .where(and(eq(lawFirmApprovalSteps.tenantId, tenantId), eq(lawFirmApprovalSteps.workflowId, workflow.id)))
        .orderBy(asc(lawFirmApprovalSteps.stepNumber))
      const approverIds = steps.map(({ approverUserId }) => approverUserId)
      const authorizedApprovers = await getAuthorizedApproverIds(tx, tenantId, approverIds)
      if (!steps.length || authorizedApprovers.length !== steps.length || new Set(approverIds).size !== approverIds.length || approverIds.includes(task.createdBy) || (task.assigneeUserId && approverIds.includes(task.assigneeUserId))) {
        throw new Error('workflow-needs-update')
      }

      await tx.insert(lawFirmTaskApprovalEvents).values(
        steps.map(({ stepNumber, approverUserId }) => ({ tenantId, taskId: task.id, attempt, stepNumber, approverUserId, decision: 'pending' })),
      )
      await tx
        .update(lawFirmTasks)
        .set({ status: 'awaiting_approval', approvalAttempt: attempt, updatedAt: new Date() })
        .where(and(eq(lawFirmTasks.id, task.id), eq(lawFirmTasks.tenantId, tenantId)))
      await notifyUsers(tx, { tenantId, taskId: task.id, userIds: [steps[0].approverUserId], type: 'approval.requested', title: 'Aprovação pendente', body: task.title })
      await auditTaskAction(tx, context, 'task.approval.requested', 'task', task.id, { attempt, workflowId: workflow.id, stepCount: steps.length })
    })
  } catch (error) {
    result = error instanceof Error && error.message === 'workflow-needs-update' ? 'workflow-needs-update' : error instanceof Error && error.message === 'task-unavailable' ? 'task-unavailable' : 'workflow-unavailable'
  }

  revalidatePath(taskPath)
  returnToTasks(formData, result)
}

export async function reviewTask(formData: FormData) {
  const context = await requireWorkspacePermission('tasks.update')
  const taskId = field(formData, 'taskId', 36)
  const decision = field(formData, 'decision', 24)
  const comment = field(formData, 'comment', 2000)
  if (!uuidPattern.test(taskId) || !['approved', 'rejected', 'revision_requested'].includes(decision)) returnToTasks(formData, 'invalid')
  if (decision !== 'approved' && comment.length < 3) returnToTasks(formData, 'comment-required')

  let result = 'review-recorded'
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const task = await getTaskForUser(tx, context, taskId)
      if (!task || task.status !== 'awaiting_review' || !(await canUpdateTask(tx, context, task))) throw new Error('task-unavailable')
      if (task.supervisorUserId !== actorId && !context.permissions.includes('tasks.manage')) throw new Error('review-not-assigned')

      const [reviewEvent] = await tx
        .select()
        .from(lawFirmTaskApprovalEvents)
        .where(and(
          eq(lawFirmTaskApprovalEvents.tenantId, tenantId),
          eq(lawFirmTaskApprovalEvents.taskId, task.id),
          eq(lawFirmTaskApprovalEvents.attempt, task.approvalAttempt),
          eq(lawFirmTaskApprovalEvents.stepNumber, 0),
          eq(lawFirmTaskApprovalEvents.approverUserId, task.supervisorUserId ?? actorId),
          eq(lawFirmTaskApprovalEvents.decision, 'pending'),
        ))
        .limit(1)
      if (!reviewEvent) throw new Error('review-not-assigned')
      await tx.update(lawFirmTaskApprovalEvents).set({ decision, comment, actedAt: new Date() }).where(eq(lawFirmTaskApprovalEvents.id, reviewEvent.id))

      const participants = await getTaskParticipants(tx, tenantId, task)
      let taskStatus: string
      if (decision === 'rejected') taskStatus = 'rejected'
      else if (decision === 'revision_requested') taskStatus = 'in_progress'
      else if (task.approvalWorkflowId) {
        const [workflow] = await tx
          .select({ id: lawFirmApprovalWorkflows.id, isActive: lawFirmApprovalWorkflows.isActive })
          .from(lawFirmApprovalWorkflows)
          .where(and(eq(lawFirmApprovalWorkflows.id, task.approvalWorkflowId), eq(lawFirmApprovalWorkflows.tenantId, tenantId)))
          .limit(1)
        const steps = workflow?.isActive
          ? await tx
              .select({ stepNumber: lawFirmApprovalSteps.stepNumber, approverUserId: lawFirmApprovalSteps.approverUserId })
              .from(lawFirmApprovalSteps)
              .where(and(eq(lawFirmApprovalSteps.tenantId, tenantId), eq(lawFirmApprovalSteps.workflowId, workflow.id)))
              .orderBy(asc(lawFirmApprovalSteps.stepNumber))
          : []
        const approverIds = steps.map(({ approverUserId }) => approverUserId)
        const authorizedApprovers = await getAuthorizedApproverIds(tx, tenantId, approverIds)
        if (!steps.length || authorizedApprovers.length !== steps.length || approverIds.includes(task.createdBy) || approverIds.includes(task.supervisorUserId ?? actorId) || (task.assigneeUserId && approverIds.includes(task.assigneeUserId))) {
          throw new Error('workflow-needs-update')
        }
        await tx.insert(lawFirmTaskApprovalEvents).values(
          steps.map(({ stepNumber, approverUserId }) => ({ tenantId, taskId: task.id, attempt: task.approvalAttempt, stepNumber, approverUserId, decision: 'pending' })),
        )
        taskStatus = 'awaiting_approval'
        await notifyUsers(tx, { tenantId, taskId: task.id, userIds: [steps[0].approverUserId], type: 'approval.requested', title: 'Aprovação pendente', body: task.title })
      } else {
        taskStatus = 'completed'
      }

      await tx
        .update(lawFirmTasks)
        .set({ status: taskStatus, completedAt: taskStatus === 'completed' ? new Date() : null, updatedAt: new Date() })
        .where(and(eq(lawFirmTasks.id, task.id), eq(lawFirmTasks.tenantId, tenantId)))
      await notifyUsers(tx, {
        tenantId,
        taskId: task.id,
        userIds: participants,
        type: decision === 'approved' ? 'task.review.approved' : decision === 'rejected' ? 'task.review.rejected' : 'task.review.revision',
        title: decision === 'approved' ? (taskStatus === 'completed' ? 'Tarefa aprovada e concluída' : 'Revisão concluída') : decision === 'rejected' ? 'Tarefa rejeitada na revisão' : 'Revisão solicitada',
        body: comment || task.title,
        excludeUserId: actorId,
      })
      await auditTaskAction(tx, context, `task.review.${decision}`, 'task', task.id, { attempt: task.approvalAttempt, comment, nextStatus: taskStatus })
    })
  } catch (error) {
    result = error instanceof Error && error.message === 'workflow-needs-update' ? 'workflow-needs-update' : error instanceof Error && error.message === 'review-not-assigned' ? 'review-not-assigned' : 'task-unavailable'
  }

  revalidatePath(taskPath)
  returnToTasks(formData, result)
}

export async function decideTaskApproval(formData: FormData) {
  const context = await requireWorkspacePermission('approvals.manage')
  const taskId = field(formData, 'taskId', 36)
  const decision = field(formData, 'decision', 24)
  const comment = field(formData, 'comment', 2000)
  if (!uuidPattern.test(taskId) || !['approved', 'rejected', 'revision_requested'].includes(decision)) {
    returnToTasks(formData, 'invalid')
  }
  if (decision !== 'approved' && comment.length < 3) returnToTasks(formData, 'comment-required')

  let result = 'approval-recorded'
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const [task] = await tx
        .select()
        .from(lawFirmTasks)
        .where(and(eq(lawFirmTasks.id, taskId), eq(lawFirmTasks.tenantId, tenantId), eq(lawFirmTasks.status, 'awaiting_approval')))
        .limit(1)
        .for('update')
      if (!task) throw new Error('task-unavailable')

      const events = await tx
        .select()
        .from(lawFirmTaskApprovalEvents)
        .where(and(eq(lawFirmTaskApprovalEvents.tenantId, tenantId), eq(lawFirmTaskApprovalEvents.taskId, task.id), eq(lawFirmTaskApprovalEvents.attempt, task.approvalAttempt)))
        .orderBy(asc(lawFirmTaskApprovalEvents.stepNumber))
      const currentIndex = events.findIndex(({ decision: eventDecision }) => eventDecision === 'pending')
      const current = events[currentIndex]
      if (!current || current.approverUserId !== actorId || events.slice(0, currentIndex).some(({ decision: priorDecision }) => priorDecision !== 'approved')) {
        throw new Error('approval-not-current')
      }

      await tx
        .update(lawFirmTaskApprovalEvents)
        .set({ decision, comment, actedAt: new Date() })
        .where(and(eq(lawFirmTaskApprovalEvents.id, current.id), eq(lawFirmTaskApprovalEvents.decision, 'pending')))

      const participants = await getTaskParticipants(tx, tenantId, task)
      let taskStatus: string
      if (decision === 'rejected') taskStatus = 'rejected'
      else if (decision === 'revision_requested') taskStatus = 'in_progress'
      else if (events.slice(currentIndex + 1).some(({ decision: nextDecision }) => nextDecision === 'pending')) taskStatus = 'awaiting_approval'
      else taskStatus = 'completed'

      if (decision !== 'approved') {
        await tx
          .update(lawFirmTaskApprovalEvents)
          .set({ decision: 'cancelled' })
          .where(and(
            eq(lawFirmTaskApprovalEvents.tenantId, tenantId),
            eq(lawFirmTaskApprovalEvents.taskId, task.id),
            eq(lawFirmTaskApprovalEvents.attempt, task.approvalAttempt),
            eq(lawFirmTaskApprovalEvents.decision, 'pending'),
          ))
      }
      await tx
        .update(lawFirmTasks)
        .set({ status: taskStatus, completedAt: taskStatus === 'completed' ? new Date() : null, updatedAt: new Date() })
        .where(and(eq(lawFirmTasks.id, task.id), eq(lawFirmTasks.tenantId, tenantId)))

      if (taskStatus === 'awaiting_approval') {
        const next = events.slice(currentIndex + 1).find(({ decision: nextDecision }) => nextDecision === 'pending')
        if (next) {
          await notifyUsers(tx, { tenantId, taskId: task.id, userIds: [next.approverUserId], type: 'approval.requested', title: 'Aprovação pendente', body: task.title })
        }
      } else {
        await notifyUsers(tx, {
          tenantId,
          taskId: task.id,
          userIds: participants,
          type: decision === 'approved' ? 'approval.completed' : decision === 'rejected' ? 'approval.rejected' : 'approval.revision',
          title: decision === 'approved' ? 'Aprovação concluída' : decision === 'rejected' ? 'Tarefa rejeitada' : 'Revisão solicitada',
          body: comment || task.title,
          excludeUserId: actorId,
        })
      }
      await auditTaskAction(tx, context, `task.approval.${decision}`, 'task', task.id, { attempt: task.approvalAttempt, stepNumber: current.stepNumber, comment })
    })
  } catch (error) {
    result = error instanceof Error && error.message === 'approval-not-current' ? 'approval-not-current' : 'task-unavailable'
  }

  revalidatePath(taskPath)
  returnToTasks(formData, result)
}

export async function addTaskComment(formData: FormData) {
  const context = await requireWorkspacePermission('tasks.read')
  const taskId = field(formData, 'taskId', 36)
  const body = field(formData, 'body', 2000)
  if (!uuidPattern.test(taskId) || body.length < 2) returnToTasks(formData, 'invalid')

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      const task = await getTaskForUser(tx, context, taskId)
      if (!task) throw new Error('task-unavailable')
      await tx.insert(lawFirmTaskComments).values({ tenantId, taskId: task.id, userId, body })
      await notifyUsers(tx, {
        tenantId,
        taskId: task.id,
        userIds: await getTaskParticipants(tx, tenantId, task),
        type: 'task.comment',
        title: 'Novo comentário numa tarefa',
        body: task.title,
        excludeUserId: userId,
      })
      await auditTaskAction(tx, context, 'task.comment.added', 'task', task.id, { commentLength: body.length })
    })
  } catch {
    returnToTasks(formData, 'task-unavailable')
  }

  revalidatePath(taskPath)
  returnToTasks(formData, 'comment-added')
}

export async function markNotificationRead(formData: FormData) {
  const context = await requireWorkspacePermission('tasks.read')
  const id = field(formData, 'notificationId', 36)
  if (!uuidPattern.test(id)) returnToTasks(formData, 'invalid')
  await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    await tx
      .update(lawFirmNotifications)
      .set({ readAt: new Date() })
      .where(and(
        eq(lawFirmNotifications.id, id),
        eq(lawFirmNotifications.tenantId, context.workspace.tenantId),
        eq(lawFirmNotifications.userId, context.session.user.id),
      ))
  })
  revalidatePath(taskPath)
  returnToTasks(formData, 'notification-read')
}

export async function createApprovalWorkflow(formData: FormData) {
  const context = await requireWorkspacePermission('approvals.manage')
  const name = field(formData, 'name', 100)
  const description = field(formData, 'description', 800)
  const approverIds = Array.from({ length: 5 }, (_, index) => field(formData, `approver_${index + 1}`, 255)).filter(Boolean)
  if (name.length < 3 || !approverIds.length || new Set(approverIds).size !== approverIds.length) {
    redirect('/workspace/tasks/workflows?result=invalid')
  }

  let result = 'workflow-created'
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const authorizedApprovers = await getAuthorizedApproverIds(tx, tenantId, approverIds)
      if (authorizedApprovers.length !== approverIds.length) throw new Error('invalid-approver')
      const [workflow] = await tx
        .insert(lawFirmApprovalWorkflows)
        .values({ tenantId, name, description, createdBy: actorId })
        .returning({ id: lawFirmApprovalWorkflows.id })
      await tx.insert(lawFirmApprovalSteps).values(
        approverIds.map((approverUserId, index) => ({ tenantId, workflowId: workflow.id, stepNumber: index + 1, approverUserId })),
      )
      await auditTaskAction(tx, context, 'approval.workflow.created', 'approval_workflow', workflow.id, { name, stepCount: approverIds.length })
    })
  } catch {
    result = 'workflow-error'
  }
  revalidatePath('/workspace/tasks/workflows')
  redirect(`/workspace/tasks/workflows?result=${result}`)
}

export async function setApprovalWorkflowStatus(formData: FormData) {
  const context = await requireWorkspacePermission('approvals.manage')
  const id = field(formData, 'workflowId', 36)
  const isActive = field(formData, 'isActive', 1) === '1'
  if (!uuidPattern.test(id)) redirect('/workspace/tasks/workflows?result=invalid')

  await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    const [workflow] = await tx
      .update(lawFirmApprovalWorkflows)
      .set({ isActive, updatedAt: new Date() })
      .where(and(eq(lawFirmApprovalWorkflows.id, id), eq(lawFirmApprovalWorkflows.tenantId, context.workspace.tenantId)))
      .returning({ id: lawFirmApprovalWorkflows.id, name: lawFirmApprovalWorkflows.name })
    if (workflow) {
      await auditTaskAction(tx, context, isActive ? 'approval.workflow.activated' : 'approval.workflow.deactivated', 'approval_workflow', id, { name: workflow.name })
    }
  })
  revalidatePath('/workspace/tasks/workflows')
  revalidatePath(taskPath)
  redirect('/workspace/tasks/workflows?result=workflow-updated')
}
