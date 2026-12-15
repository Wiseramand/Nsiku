import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { TaskBoard } from '@/components/workspace/task-board'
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
  lawFirmTaskAttachments,
  lawFirmTaskCollaborators,
  lawFirmTaskComments,
  lawFirmTasks,
  user as userTable,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Tarefas | NSIKU' }

const viewOptions = ['kanban', 'list', 'calendar'] as const

type TaskView = (typeof viewOptions)[number]

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; result?: string }> }) {
  const context = await requireWorkspacePermission('tasks.read')
  const params = await searchParams
  const view: TaskView = viewOptions.includes(params.view as TaskView) ? (params.view as TaskView) : 'kanban'
  const userId = context.session.user.id
  const tenantId = context.workspace.tenantId
  const data = await db.transaction(async (tx) => {
    await setTenantContext(tx, userId, tenantId)
    const members = await tx
      .select({ id: userTable.id, name: userTable.name, email: userTable.email, role: lawFirmMemberships.role })
      .from(lawFirmMemberships)
      .innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId))
      .innerJoin(
        lawFirmMemberProfiles,
        and(
          eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
          eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
          eq(lawFirmMemberProfiles.status, 'active'),
        ),
      )
      .where(eq(lawFirmMemberships.tenantId, tenantId))
      .orderBy(asc(userTable.name))

    const approvers = await tx
      .select({ id: lawFirmMemberships.userId, name: userTable.name, email: userTable.email, role: lawFirmMemberships.role })
      .from(lawFirmMemberships)
      .innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId))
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
        and(eq(lawFirmRoles.tenantId, lawFirmMemberships.tenantId), eq(lawFirmRoles.code, lawFirmMemberships.role)),
      )
      .innerJoin(
        lawFirmRolePermissions,
        and(
          eq(lawFirmRolePermissions.tenantId, tenantId),
          eq(lawFirmRolePermissions.roleId, lawFirmRoles.id),
          eq(lawFirmRolePermissions.permissionKey, 'approvals.manage'),
          eq(lawFirmRolePermissions.granted, true),
        ),
      )
      .where(eq(lawFirmMemberships.tenantId, tenantId))
      .orderBy(asc(userTable.name))

    const departments = await tx
      .select({ id: lawFirmDepartments.id, name: lawFirmDepartments.name })
      .from(lawFirmDepartments)
      .where(and(eq(lawFirmDepartments.tenantId, tenantId), eq(lawFirmDepartments.status, 'active')))
      .orderBy(asc(lawFirmDepartments.name))

    const memberDepartmentRows = await tx
      .select({ departmentId: lawFirmMemberDepartments.departmentId })
      .from(lawFirmMemberDepartments)
      .where(and(eq(lawFirmMemberDepartments.tenantId, tenantId), eq(lawFirmMemberDepartments.userId, userId)))
    const memberDepartmentIds = memberDepartmentRows.map(({ departmentId }) => departmentId)

    const visibility = context.permissions.includes('tasks.manage')
      ? undefined
      : sql`(
          ${lawFirmTasks.createdBy} = ${userId}
          OR ${lawFirmTasks.assigneeUserId} = ${userId}
          OR ${lawFirmTasks.supervisorUserId} = ${userId}
          OR EXISTS (
            SELECT 1 FROM public.law_firm_task_collaborators AS c
            WHERE c.tenant_id = ${tenantId}::uuid AND c.task_id = ${lawFirmTasks.id} AND c.user_id = ${userId}
          )
          OR EXISTS (
            SELECT 1 FROM public.law_firm_member_departments AS md
            WHERE md.tenant_id = ${tenantId}::uuid AND md.department_id = ${lawFirmTasks.assigneeDepartmentId} AND md.user_id = ${userId}
          )
          OR EXISTS (
            SELECT 1 FROM public.law_firm_task_approval_events AS a
            WHERE a.tenant_id = ${tenantId}::uuid AND a.task_id = ${lawFirmTasks.id}
              AND a.attempt = ${lawFirmTasks.approvalAttempt} AND a.approver_user_id = ${userId} AND a.decision = 'pending'
          )
        )`
    const taskRows = await tx
      .select()
      .from(lawFirmTasks)
      .where(and(eq(lawFirmTasks.tenantId, tenantId), ...(visibility ? [visibility] : [])))
      .orderBy(desc(lawFirmTasks.createdAt))
      .limit(250)

    const taskIds = taskRows.map(({ id }) => id)
    const workflows = await tx
      .select({ id: lawFirmApprovalWorkflows.id, name: lawFirmApprovalWorkflows.name, isActive: lawFirmApprovalWorkflows.isActive })
      .from(lawFirmApprovalWorkflows)
      .where(and(eq(lawFirmApprovalWorkflows.tenantId, tenantId), eq(lawFirmApprovalWorkflows.isActive, true)))
      .orderBy(asc(lawFirmApprovalWorkflows.name))

    const workflowSteps = workflows.length
      ? await tx
          .select({ workflowId: lawFirmApprovalSteps.workflowId, stepNumber: lawFirmApprovalSteps.stepNumber, approverUserId: lawFirmApprovalSteps.approverUserId, approverName: userTable.name })
          .from(lawFirmApprovalSteps)
          .innerJoin(userTable, eq(userTable.id, lawFirmApprovalSteps.approverUserId))
          .where(and(eq(lawFirmApprovalSteps.tenantId, tenantId), inArray(lawFirmApprovalSteps.workflowId, workflows.map(({ id }) => id))))
          .orderBy(asc(lawFirmApprovalSteps.stepNumber))
      : []

    const comments = taskIds.length
      ? await tx
          .select({ id: lawFirmTaskComments.id, taskId: lawFirmTaskComments.taskId, body: lawFirmTaskComments.body, userId: lawFirmTaskComments.userId, userName: userTable.name, createdAt: lawFirmTaskComments.createdAt })
          .from(lawFirmTaskComments)
          .innerJoin(userTable, eq(userTable.id, lawFirmTaskComments.userId))
          .where(and(eq(lawFirmTaskComments.tenantId, tenantId), inArray(lawFirmTaskComments.taskId, taskIds)))
          .orderBy(asc(lawFirmTaskComments.createdAt))
      : []

    const attachments = taskIds.length
      ? await tx
          .select({ id: lawFirmTaskAttachments.id, taskId: lawFirmTaskAttachments.taskId, fileName: lawFirmTaskAttachments.fileName, contentType: lawFirmTaskAttachments.contentType, sizeBytes: lawFirmTaskAttachments.sizeBytes, createdAt: lawFirmTaskAttachments.createdAt })
          .from(lawFirmTaskAttachments)
          .where(and(eq(lawFirmTaskAttachments.tenantId, tenantId), inArray(lawFirmTaskAttachments.taskId, taskIds)))
          .orderBy(asc(lawFirmTaskAttachments.createdAt))
      : []

    const approvalEvents = taskIds.length
      ? await tx
          .select({ id: lawFirmTaskApprovalEvents.id, taskId: lawFirmTaskApprovalEvents.taskId, attempt: lawFirmTaskApprovalEvents.attempt, stepNumber: lawFirmTaskApprovalEvents.stepNumber, approverUserId: lawFirmTaskApprovalEvents.approverUserId, approverName: userTable.name, decision: lawFirmTaskApprovalEvents.decision, comment: lawFirmTaskApprovalEvents.comment, actedAt: lawFirmTaskApprovalEvents.actedAt })
          .from(lawFirmTaskApprovalEvents)
          .innerJoin(userTable, eq(userTable.id, lawFirmTaskApprovalEvents.approverUserId))
          .where(and(eq(lawFirmTaskApprovalEvents.tenantId, tenantId), inArray(lawFirmTaskApprovalEvents.taskId, taskIds)))
          .orderBy(asc(lawFirmTaskApprovalEvents.attempt), asc(lawFirmTaskApprovalEvents.stepNumber))
      : []

    const notifications = await tx
      .select({ id: lawFirmNotifications.id, taskId: lawFirmNotifications.taskId, notificationType: lawFirmNotifications.notificationType, title: lawFirmNotifications.title, body: lawFirmNotifications.body, createdAt: lawFirmNotifications.createdAt })
      .from(lawFirmNotifications)
      .where(and(eq(lawFirmNotifications.tenantId, tenantId), eq(lawFirmNotifications.userId, userId), sql`${lawFirmNotifications.readAt} IS NULL`))
      .orderBy(desc(lawFirmNotifications.createdAt))
      .limit(8)

    const memberMap = new Map(members.map((member) => [member.id, member]))
    const departmentMap = new Map(departments.map((department) => [department.id, department.name]))
    const collaboratorRows = taskIds.length
      ? await tx
          .select({ taskId: lawFirmTaskCollaborators.taskId, userId: lawFirmTaskCollaborators.userId })
          .from(lawFirmTaskCollaborators)
          .where(and(eq(lawFirmTaskCollaborators.tenantId, tenantId), inArray(lawFirmTaskCollaborators.taskId, taskIds)))
      : []
    const collaboratorsByTask = new Map<string, string[]>()
    for (const row of collaboratorRows) {
      const group = collaboratorsByTask.get(row.taskId) ?? []
      group.push(row.userId)
      collaboratorsByTask.set(row.taskId, group)
    }
    const tasks = taskRows.map((task) => {
      const taskApprovals = approvalEvents.filter((event) => event.taskId === task.id && event.attempt === task.approvalAttempt)
      const nextApproval = taskApprovals.find((event) => event.decision === 'pending')
      const directAssignee = task.assigneeUserId ? memberMap.get(task.assigneeUserId) : null
      const taskCollaborators = collaboratorsByTask.get(task.id) ?? []
      const isDepartmentMember = Boolean(task.assigneeDepartmentId && memberDepartmentIds.includes(task.assigneeDepartmentId))
      const isParticipant = task.createdBy === userId || task.assigneeUserId === userId || task.supervisorUserId === userId || taskCollaborators.includes(userId) || isDepartmentMember
      return {
        id: task.id,
        title: task.title,
        description: task.description,
        createdBy: task.createdBy,
        creatorName: memberMap.get(task.createdBy)?.name ?? 'Membro da equipa',
        assigneeUserId: task.assigneeUserId,
        assigneeName: directAssignee?.name ?? (task.assigneeDepartmentId ? departmentMap.get(task.assigneeDepartmentId) ?? 'Departamento' : '—'),
        assignmentType: task.assigneeDepartmentId ? 'department' : 'user',
        supervisorUserId: task.supervisorUserId,
        supervisorName: task.supervisorUserId ? memberMap.get(task.supervisorUserId)?.name ?? 'Supervisor' : null,
        relatedCaseReference: task.relatedCaseReference,
        priority: task.priority,
        status: task.status,
        approvalWorkflowId: task.approvalWorkflowId,
        approvalAttempt: task.approvalAttempt,
        dueAt: task.dueAt,
        completedAt: task.completedAt,
        createdAt: task.createdAt,
        canUpdate: context.permissions.includes('tasks.update') && (context.permissions.includes('tasks.manage') || isParticipant),
        currentApproval: nextApproval ? { ...nextApproval } : null,
        approvals: taskApprovals,
        comments: comments.filter((comment) => comment.taskId === task.id),
        attachments: attachments.filter((attachment) => attachment.taskId === task.id),
        collaborators: taskCollaborators.map((id) => ({ id, name: memberMap.get(id)?.name ?? 'Colaborador' })),
      }
    })

    return {
      members,
      approvers,
      departments,
      workflows: workflows.map((workflow) => ({
        ...workflow,
        steps: workflowSteps
          .filter((step) => step.workflowId === workflow.id)
          .map(({ stepNumber, approverUserId, approverName }) => ({ stepNumber, approverUserId, approverName })),
      })),
      tasks,
      notifications,
      canManage: context.permissions.includes('tasks.manage'),
      canApprove: context.permissions.includes('approvals.manage'),
      canReadApprovals: context.permissions.includes('approvals.read'),
      memberDepartmentIds,
    }
  })

  const firm = context.workspace.firm
  if (!firm) notFound()

  return (
    <WorkspaceShell
      user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }}
      firm={firm}
      permissions={context.permissions}
    >
      <TaskBoard
        data={{ ...data, currentUserId: userId }}
        view={view}
        result={params.result ?? ''}
      />
    </WorkspaceShell>
  )
}
