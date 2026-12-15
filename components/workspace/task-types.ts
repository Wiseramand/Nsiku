export type TaskView = 'kanban' | 'list' | 'calendar'
export type TaskStatus = 'pending' | 'in_progress' | 'awaiting_review' | 'awaiting_approval' | 'completed' | 'rejected' | 'cancelled'

export type TaskComment = { id: string; body: string; userId: string; userName: string; createdAt: Date }
export type TaskApproval = { id: string; attempt: number; stepNumber: number; approverUserId: string; approverName: string; decision: string; comment: string; actedAt: Date | null }
export type TaskAttachment = { id: string; fileName: string; contentType: string; sizeBytes: number; createdAt: Date }
export type TaskItem = {
  id: string
  title: string
  description: string
  createdBy: string
  creatorName: string
  assigneeUserId: string | null
  assigneeName: string
  assignmentType: string
  supervisorUserId: string | null
  supervisorName: string | null
  relatedCaseReference: string | null
  priority: string
  status: string
  approvalWorkflowId: string | null
  approvalAttempt: number
  dueAt: Date | null
  completedAt: Date | null
  createdAt: Date
  canUpdate: boolean
  currentApproval: TaskApproval | null
  approvals: TaskApproval[]
  comments: TaskComment[]
  attachments: TaskAttachment[]
  collaborators: { id: string; name: string }[]
}

export type TaskBoardData = {
  currentUserId: string
  members: { id: string; name: string; email: string; role: string }[]
  approvers: { id: string; name: string; email: string; role: string }[]
  departments: { id: string; name: string }[]
  workflows: { id: string; name: string; isActive: boolean; steps: { stepNumber: number; approverUserId: string; approverName: string }[] }[]
  tasks: TaskItem[]
  notifications: { id: string; taskId: string | null; notificationType: string; title: string; body: string; createdAt: Date }[]
  canManage: boolean
  canApprove: boolean
  canReadApprovals: boolean
}

export const statusLabels: Record<TaskStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em curso',
  awaiting_review: 'Aguarda revisão',
  awaiting_approval: 'Aguarda aprovação',
  completed: 'Concluída',
  rejected: 'Rejeitada',
  cancelled: 'Cancelada',
}

export const priorityLabels: Record<string, string> = {
  low: 'Baixa',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente',
}

export function formatDate(value: Date | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return 'Sem prazo'
  return new Intl.DateTimeFormat('pt-AO', options ?? { day: '2-digit', month: 'short', year: 'numeric' }).format(value)
}

export function isOverdue(task: TaskItem) {
  return Boolean(task.dueAt && task.dueAt < new Date() && !['completed', 'cancelled'].includes(task.status))
}