import Link from 'next/link'
import { ArrowDownToLine, Bell, CalendarDays, Check, CheckCircle2, ChevronRight, CircleAlert, ClipboardCheck, Clock3, FileText, List, Plus, RotateCcw, ShieldCheck, SquareKanban, UserRound, UsersRound } from 'lucide-react'
import {
  addTaskComment,
  createTask,
  decideTaskApproval,
  markNotificationRead,
  reviewTask,
  submitTaskForApproval,
  updateTaskStatus,
} from '@/app/workspace/tasks/actions'
import { TaskAttachmentUploader } from '@/components/workspace/task-attachments'

type TaskView = 'kanban' | 'list' | 'calendar'
type TaskStatus = 'pending' | 'in_progress' | 'awaiting_review' | 'awaiting_approval' | 'completed' | 'rejected' | 'cancelled'

type TaskComment = { id: string; body: string; userId: string; userName: string; createdAt: Date }
type TaskApproval = { id: string; attempt: number; stepNumber: number; approverUserId: string; approverName: string; decision: string; comment: string; actedAt: Date | null }
type TaskAttachment = { id: string; fileName: string; contentType: string; sizeBytes: number; createdAt: Date }
type TaskItem = {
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

type TaskBoardData = {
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

const statusLabels: Record<TaskStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em curso',
  awaiting_review: 'Aguarda revisão',
  awaiting_approval: 'Aguarda aprovação',
  completed: 'Concluída',
  rejected: 'Rejeitada',
  cancelled: 'Cancelada',
}

const priorityLabels: Record<string, string> = {
  low: 'Baixa',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente',
}

const resultMessages: Record<string, string> = {
  'task-created': 'Tarefa criada e distribuída à equipa.',
  'task-updated': 'Estado da tarefa atualizado.',
  'approval-requested': 'Pedido enviado para a próxima etapa de aprovação.',
  'review-requested': 'Tarefa encaminhada ao supervisor para revisão.',
  'review-recorded': 'Revisão registada e a tarefa avançou para a etapa seguinte.',
  'review-not-assigned': 'Esta etapa de revisão não está atribuída ao seu perfil.',
  'approval-recorded': 'Decisão registada. A sequência de aprovação foi atualizada.',
  'comment-added': 'Comentário adicionado à tarefa.',
  'notification-read': 'Notificação marcada como lida.',
  'comment-required': 'Indique o motivo da rejeição ou o que precisa de revisão.',
  'approval-not-current': 'Esta etapa ainda não está disponível para a sua aprovação.',
  'approval-required': 'Esta tarefa só pode ser concluída depois da aprovação configurada.',
  'workflow-needs-update': 'A cadeia de aprovação precisa de ser atualizada antes do envio.',
  'workflow-unavailable': 'O fluxo de aprovação não está ativo ou já não está disponível.',
  'assignment-error': 'Não foi possível validar a atribuição. Confirme a equipa e tente novamente.',
  'task-unavailable': 'A tarefa mudou ou não está disponível para o seu perfil.',
  invalid: 'Verifique os campos e tente novamente.',
}

function formatDate(value: Date | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return 'Sem prazo'
  return new Intl.DateTimeFormat('pt-AO', options ?? { day: '2-digit', month: 'short', year: 'numeric' }).format(value)
}

function isOverdue(task: TaskItem) {
  return Boolean(task.dueAt && task.dueAt < new Date() && !['completed', 'cancelled'].includes(task.status))
}

function TaskCard({ task, data, view }: { task: TaskItem; data: TaskBoardData; view: TaskView }) {
  const overdue = isOverdue(task)
  const currentStep = task.currentApproval?.approverUserId === data.currentUserId
  const canDecide = data.canApprove && currentStep && task.status === 'awaiting_approval'
  const returnView = view
  const latestApproval = task.approvals.filter((approval) => approval.attempt === task.approvalAttempt)

  return (
    <article id={`task-${task.id}`} className={`task-card task-card--${task.status}${overdue ? ' task-card--overdue' : ''}`}>
      <div className="task-card-topline">
        <span className={`task-priority task-priority--${task.priority}`}><span aria-hidden="true" />{priorityLabels[task.priority] ?? task.priority}</span>
        <span className={`task-status task-status--${task.status}`}>{statusLabels[task.status as TaskStatus] ?? task.status}</span>
      </div>
      <h3>{task.title}</h3>
      {task.description && <p className="task-description">{task.description}</p>}
      <div className="task-meta-grid">
        <div><span>Atribuída a</span><strong>{task.assigneeName}</strong></div>
        <div><span>Prazo</span><strong className={overdue ? 'task-deadline task-deadline--overdue' : 'task-deadline'}>{task.dueAt ? formatDate(task.dueAt, { day: '2-digit', month: 'short' }) : 'Sem prazo'}{overdue && <span className="overdue-pill">Em atraso</span>}</strong></div>
      </div>
      {(task.relatedCaseReference || task.supervisorName) && (
        <div className="task-reference-row">
          {task.relatedCaseReference && <span><FileText aria-hidden="true" /> Processo {task.relatedCaseReference}</span>}
          {task.supervisorName && <span><ShieldCheck aria-hidden="true" /> {task.supervisorName}</span>}
        </div>
      )}
      {task.collaborators.length > 0 && (
        <div className="task-collaborators"><UsersRound aria-hidden="true" /><span>{task.collaborators.map(({ name }) => name).join(', ')}</span></div>
      )}

      {task.canUpdate && !['completed', 'cancelled'].includes(task.status) && (
        <div className="task-actions">
          {task.status === 'pending' && <form action={updateTaskStatus}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="status" value="in_progress" /><input type="hidden" name="returnView" value={returnView} /><button className="button-secondary" type="submit"><Clock3 aria-hidden="true" /> Iniciar</button></form>}
          {['in_progress', 'rejected', 'pending'].includes(task.status) && (task.approvalWorkflowId || task.supervisorUserId) && (
            <form action={submitTaskForApproval}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="returnView" value={returnView} /><button className="button-secondary" type="submit"><ClipboardCheck aria-hidden="true" /> {task.supervisorUserId ? 'Submeter para revisão' : 'Submeter para aprovação'}</button></form>
          )}
          {['in_progress', 'rejected', 'pending'].includes(task.status) && !task.approvalWorkflowId && !task.supervisorUserId && (
            <form action={updateTaskStatus}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="status" value="completed" /><input type="hidden" name="returnView" value={returnView} /><button className="button-primary task-complete-button" type="submit"><Check aria-hidden="true" /> Concluir</button></form>
          )}
          {data.canManage && <form action={updateTaskStatus}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="status" value="cancelled" /><input type="hidden" name="returnView" value={returnView} /><button className="task-cancel-button" type="submit">Cancelar</button></form>}
        </div>
      )}
      {task.canUpdate && task.status === 'awaiting_review' && (data.canManage || task.supervisorUserId === data.currentUserId) && (
        <form action={reviewTask} className="approval-decision-form">
          <input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="returnView" value={returnView} />
          <label className="task-field-label">Comentário <span className="optional-label">OBRIGATÓRIO PARA REJEITAR OU DEVOLVER</span><textarea className="management-input management-textarea" name="comment" maxLength={2000} placeholder="Registe a revisão ou indique as alterações necessárias." /></label>
          <div className="approval-decision-buttons"><button className="button-primary task-complete-button" type="submit" name="decision" value="approved"><CheckCircle2 aria-hidden="true" /> Validar revisão</button><button className="button-secondary" type="submit" name="decision" value="revision_requested"><RotateCcw aria-hidden="true" /> Pedir alteração</button><button className="task-reject-button" type="submit" name="decision" value="rejected">Rejeitar</button></div>
        </form>
      )}

      {(task.status === 'awaiting_approval' || task.status === 'awaiting_review') && task.currentApproval && (
        <div className={canDecide || (task.status === 'awaiting_review' && task.supervisorUserId === data.currentUserId) ? 'approval-current approval-current--mine' : 'approval-current'}>
          <div className="approval-current-copy"><span>{task.status === 'awaiting_review' ? (task.supervisorUserId === data.currentUserId ? 'A sua revisão é a próxima' : 'Revisão interna') : canDecide ? 'A sua decisão é a próxima' : 'Etapa atual'}</span><strong>{task.currentApproval.approverName}</strong></div>
          <span className="approval-step-count">{task.currentApproval.stepNumber === 0 ? 'REVISÃO' : `ETAPA ${task.currentApproval.stepNumber}`}</span>
        </div>
      )}
      {canDecide && (
        <form action={decideTaskApproval} className="approval-decision-form">
          <input type="hidden" name="taskId" value={task.id} />
          <input type="hidden" name="returnView" value={returnView} />
          <label className="task-field-label">Comentário <span className="optional-label">OBRIGATÓRIO PARA REJEITAR OU DEVOLVER</span><textarea className="management-input management-textarea" name="comment" maxLength={2000} placeholder="Registe a decisão ou indique as alterações necessárias." /></label>
          <div className="approval-decision-buttons">
            <button className="button-primary task-complete-button" type="submit" name="decision" value="approved"><CheckCircle2 aria-hidden="true" /> Aprovar</button>
            <button className="button-secondary" type="submit" name="decision" value="revision_requested"><RotateCcw aria-hidden="true" /> Pedir revisão</button>
            <button className="task-reject-button" type="submit" name="decision" value="rejected">Rejeitar</button>
          </div>
        </form>
      )}

      {task.approvals.length > 0 && (
        <details className="task-subsection task-approval-history">
          <summary><ClipboardCheck aria-hidden="true" /><span>Histórico de revisão e aprovação</span><ChevronRight aria-hidden="true" /></summary>
          <ol className="approval-timeline">
            {latestApproval.map((approval) => (
              <li key={approval.id} className={`approval-event approval-event--${approval.decision}`}>
                <span className="approval-event-dot" />
                <div><strong>{approval.approverName}</strong><span>{approval.stepNumber === 0 ? 'Revisão interna' : `Etapa ${approval.stepNumber}`} · {approval.decision === 'pending' ? 'Pendente' : approval.decision === 'revision_requested' ? 'Revisão solicitada' : approval.decision === 'cancelled' ? 'Interrompida' : approval.decision === 'approved' ? 'Aprovada' : 'Rejeitada'}</span>
                  {approval.comment && <p>{approval.comment}</p>}
                  {approval.actedAt && <small>{formatDate(approval.actedAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>}
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}

      <details className="task-subsection task-activity">
        <summary><span>Atividade</span><span className="task-activity-count">{task.comments.length + task.attachments.length}</span><ChevronRight aria-hidden="true" /></summary>
        <div className="task-activity-content">
          {task.attachments.length > 0 && (
            <div className="task-attachment-list">
              {task.attachments.map((attachment) => (
                <a className="task-attachment-link" href={`/api/workspace/attachments/${attachment.id}`} key={attachment.id}>
                  <FileText aria-hidden="true" /><span><strong>{attachment.fileName}</strong><small>{(attachment.sizeBytes / 1024 / 1024).toFixed(1)} MB</small></span><ArrowDownToLine aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
          {task.canUpdate && <TaskAttachmentUploader taskId={task.id} />}
          <div className="task-comment-list">
            {task.comments.map((comment) => (
              <div className="task-comment" key={comment.id}><span className="task-comment-avatar">{comment.userName.slice(0, 1).toUpperCase()}</span><div><strong>{comment.userName}<small>{formatDate(comment.createdAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></strong><p>{comment.body}</p></div></div>
            ))}
            {!task.comments.length && <p className="task-empty-activity">Ainda não há comentários.</p>}
          </div>
          <form action={addTaskComment} className="task-comment-form">
            <input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="returnView" value={returnView} />
            <label className="sr-only" htmlFor={`comment-${task.id}`}>Adicionar comentário à tarefa {task.title}</label>
            <textarea id={`comment-${task.id}`} className="management-input management-textarea" name="body" maxLength={2000} minLength={2} placeholder="Escreva uma atualização para a equipa…" required />
            <button className="button-secondary" type="submit">Comentar</button>
          </form>
        </div>
      </details>
      <div className="task-card-footer"><span>Criada por {task.creatorName}</span><span>{formatDate(task.createdAt)}</span></div>
    </article>
  )
}

function NewTaskForm({ data, view }: { data: TaskBoardData; view: TaskView }) {
  return (
    <details className="task-create-panel" open={data.canManage}>
      <summary><span className="task-create-icon"><Plus aria-hidden="true" /></span><span><strong>Nova tarefa</strong><small>Distribua trabalho com contexto e prazo.</small></span><ChevronRight aria-hidden="true" /></summary>
      <form action={createTask} className="task-create-form">
        <input type="hidden" name="returnView" value={view} />
        <label className="task-field-label">Título<input className="management-input" name="title" minLength={4} maxLength={140} placeholder="Ex.: Preparar minuta de resposta" required /></label>
        <label className="task-field-label">Descrição<textarea className="management-input management-textarea" name="description" maxLength={4000} placeholder="Indique o resultado esperado e o contexto." /></label>
        <div className="task-form-row">
          <label className="task-field-label">Atribuir a<select className="management-input" name="assignee" required defaultValue=""><option value="" disabled>Selecione</option><optgroup label="Pessoas">{data.members.map((member) => <option key={member.id} value={`user:${member.id}`}>{member.name}</option>)}</optgroup>{data.departments.length > 0 && <optgroup label="Departamentos">{data.departments.map((department) => <option key={department.id} value={`department:${department.id}`}>{department.name}</option>)}</optgroup>}</select></label>
          <label className="task-field-label">Prioridade<select className="management-input" name="priority" defaultValue="normal"><option value="low">Baixa</option><option value="normal">Normal</option><option value="high">Alta</option><option value="urgent">Urgente</option></select></label>
        </div>
        <div className="task-form-row">
          <label className="task-field-label">Prazo<input className="management-input" type="datetime-local" name="dueAt" /></label>
          <label className="task-field-label">Referência do processo <span className="optional-label">OPCIONAL</span><input className="management-input" name="relatedCaseReference" maxLength={80} placeholder="Ex.: NS-2026/014" /></label>
        </div>
        <label className="task-field-label">Supervisor revisor <span className="optional-label">OPCIONAL</span><select className="management-input" name="supervisorUserId" defaultValue=""><option value="">Sem revisão interna</option>{data.approvers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
        {data.members.length > 1 && <label className="task-field-label">Colaboradores <span className="optional-label">OPCIONAL · CTRL/CMD PARA ESCOLHER MAIS DE UM</span><select className="management-input task-multi-select" name="collaborator" multiple size={Math.min(data.members.length, 4)}>{data.members.filter((member) => member.id !== data.currentUserId).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>}
        <label className="task-field-label">Fluxo de aprovação <span className="optional-label">OPCIONAL</span><select className="management-input" name="workflowId" defaultValue=""><option value="">Sem aprovação obrigatória</option>{data.workflows.map((workflow) => <option key={workflow.id} value={workflow.id}>{workflow.name} · {workflow.steps.length} {workflow.steps.length === 1 ? 'etapa' : 'etapas'}</option>)}</select></label>
        {!data.workflows.length && data.canReadApprovals && <p className="task-form-note">Pode configurar etapas de revisão em <Link href="/workspace/tasks/workflows">Fluxos de aprovação</Link>.</p>}
        <button className="button-primary task-create-submit" type="submit"><Plus aria-hidden="true" /> Criar tarefa</button>
      </form>
    </details>
  )
}

function TaskViewLinks({ current }: { current: TaskView }) {
  const views: { id: TaskView; label: string; icon: typeof SquareKanban }[] = [
    { id: 'kanban', label: 'Quadro', icon: SquareKanban },
    { id: 'list', label: 'Lista', icon: List },
    { id: 'calendar', label: 'Calendário', icon: CalendarDays },
  ]
  return <nav className="task-view-tabs" aria-label="Visualização de tarefas">{views.map(({ id, label, icon: Icon }) => <Link key={id} href={`/workspace/tasks?view=${id}`} className={current === id ? 'task-view-link task-view-link--active' : 'task-view-link'} aria-current={current === id ? 'page' : undefined}><Icon aria-hidden="true" />{label}</Link>)}</nav>
}

function TaskViews({ tasks, data, view }: { tasks: TaskItem[]; data: TaskBoardData; view: TaskView }) {
  if (!tasks.length) {
    return <div className="task-empty-state"><span><ClipboardCheck aria-hidden="true" /></span><h2>O quadro começa aqui</h2><p>As tarefas atribuídas a si ou à sua equipa aparecerão nesta área, com prazos e etapas de aprovação.</p></div>
  }
  if (view === 'kanban') {
    const columns = [
      { id: 'pending', title: 'A iniciar', statuses: ['pending', 'rejected'] },
      { id: 'in_progress', title: 'Em curso', statuses: ['in_progress'] },
      { id: 'awaiting_approval', title: 'Em aprovação', statuses: ['awaiting_approval', 'awaiting_review'] },
      { id: 'completed', title: 'Concluídas', statuses: ['completed'] },
    ]
    return <div className="task-kanban">{columns.map((column) => {
      const items = tasks.filter((task) => column.statuses.includes(task.status))
      return <section className="task-kanban-column" key={column.id} aria-label={column.title}><header><span><i className={`task-column-dot task-column-dot--${column.id}`} />{column.title}</span><strong>{items.length}</strong></header><div className="task-kanban-stack">{items.length ? items.map((task) => <TaskCard key={task.id} task={task} data={data} view={view} />) : <p className="task-column-empty">Sem tarefas nesta etapa.</p>}</div></section>
    })}</div>
  }
  if (view === 'list') {
    const ordered = [...tasks].sort((a, b) => (a.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER))
    return <div className="task-list-view">{ordered.map((task) => <TaskCard key={task.id} task={task} data={data} view={view} />)}</div>
  }
  const dated = [...tasks].sort((a, b) => (a.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER))
  const groups = new Map<string, TaskItem[]>()
  for (const task of dated) {
    const key = task.dueAt ? new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'long', year: 'numeric' }).format(task.dueAt) : 'Sem prazo definido'
    groups.set(key, [...(groups.get(key) ?? []), task])
  }
  return <div className="task-calendar-view">{[...groups.entries()].map(([date, items]) => <section className="task-calendar-day" key={date}><div className="task-calendar-date"><CalendarDays aria-hidden="true" /><h2>{date}</h2><span>{items.length} {items.length === 1 ? 'tarefa' : 'tarefas'}</span></div><div className="task-calendar-items">{items.map((task) => <TaskCard key={task.id} task={task} data={data} view={view} />)}</div></section>)}</div>
}

function NotificationList({ data, view }: { data: TaskBoardData; view: TaskView }) {
  const dueTasks = data.tasks.filter((task) => task.dueAt && !['completed', 'cancelled'].includes(task.status) && task.dueAt.getTime() < Date.now() + 24 * 60 * 60 * 1000)
  return (
    <aside className="task-side-stack">
      <section className="task-side-card task-notification-card">
        <div className="task-side-heading"><span className="task-side-icon"><Bell aria-hidden="true" /></span><div><span className="management-card-kicker">CENTRO DE ATIVIDADE</span><h2>Notificações</h2></div><span className="task-notification-count">{data.notifications.length + dueTasks.length}</span></div>
        <div className="task-notification-list">
          {dueTasks.slice(0, 3).map((task) => <div className={`task-notification task-notification--${isOverdue(task) ? 'overdue' : 'due'}`} key={`due-${task.id}`}><span className="task-notification-mark"><CircleAlert aria-hidden="true" /></span><div><strong>{isOverdue(task) ? 'Prazo ultrapassado' : 'Prazo nas próximas 24 horas'}</strong><span>{task.title}</span><small>{formatDate(task.dueAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div></div>)}
          {data.notifications.map((notification) => <div className="task-notification" key={notification.id}><span className="task-notification-mark"><Bell aria-hidden="true" /></span><div><strong>{notification.title}</strong><span>{notification.body}</span><small>{formatDate(notification.createdAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>{notification.taskId && <Link href={`/workspace/tasks?view=${view}#task-${notification.taskId}`}>Ver tarefa</Link>}</div><form action={markNotificationRead}><input type="hidden" name="notificationId" value={notification.id} /><input type="hidden" name="returnView" value={view} /><button type="submit" aria-label={`Marcar como lida: ${notification.title}`}><Check aria-hidden="true" /></button></form></div>)}
          {!data.notifications.length && !dueTasks.length && <p className="task-notification-empty">Está em dia. As novas atribuições e aprovações vão aparecer aqui.</p>}
        </div>
      </section>
      {data.canReadApprovals && <Link className="task-workflow-link" href="/workspace/tasks/workflows"><span className="task-workflow-link-icon"><ClipboardCheck aria-hidden="true" /></span><span><strong>Fluxos de aprovação</strong><small>Configure revisores e etapas hierárquicas.</small></span><ChevronRight aria-hidden="true" /></Link>}
      <section className="task-side-card task-privacy-note"><div className="task-side-heading"><span className="task-side-icon"><ShieldCheck aria-hidden="true" /></span><div><span className="management-card-kicker">ACESSO POR RESPONSABILIDADE</span><h2>Visibilidade segura</h2></div></div><p>O quadro mostra apenas tarefas da sua equipa, as que lhe foram atribuídas e as etapas de aprovação sob a sua responsabilidade.</p></section>
    </aside>
  )
}

export function TaskBoard({ data, view, result }: { data: TaskBoardData; view: TaskView; result: string }) {
  const openTasks = data.tasks.filter((task) => !['completed', 'cancelled'].includes(task.status))
  const approvalTasks = data.tasks.filter((task) => ['awaiting_review', 'awaiting_approval'].includes(task.status))
  const overdueTasks = openTasks.filter(isOverdue)
  const dueSoonTasks = openTasks.filter((task) => task.dueAt && task.dueAt.getTime() >= Date.now() && task.dueAt.getTime() < Date.now() + 24 * 60 * 60 * 1000)
  const visibleResult = resultMessages[result] ?? ''
  const viewFilteredTasks = data.tasks.filter((task) => view !== 'kanban' || task.status !== 'cancelled')
  return (
    <div className="tasks-page">
      <div className="workspace-heading management-heading task-page-heading">
        <div><span className="eyebrow">OPERAÇÕES DO ESCRITÓRIO</span><h1>Tarefas e aprovações</h1><p>Organize responsabilidades, acompanhe prazos e encaminhe decisões.</p></div>
        <span className="task-phase-tag"><span /> FASE 03</span>
      </div>
      {visibleResult && <div className={`management-result${['invalid', 'comment-required', 'approval-not-current', 'approval-required', 'workflow-needs-update', 'workflow-unavailable', 'assignment-error', 'task-unavailable'].includes(result) ? ' management-result--error' : ''}`} role="status">{visibleResult}</div>}
      <section className="task-stats" aria-label="Resumo de tarefas">
        <article><span className="task-stat-icon"><SquareKanban aria-hidden="true" /></span><div><span>Tarefas ativas</span><strong>{openTasks.length}</strong><small>no seu espaço autorizado</small></div></article>
        <article><span className="task-stat-icon task-stat-icon--gold"><Clock3 aria-hidden="true" /></span><div><span>Prazo próximo</span><strong>{dueSoonTasks.length}</strong><small>nas próximas 24 horas</small></div></article>
        <article><span className="task-stat-icon task-stat-icon--violet"><ClipboardCheck aria-hidden="true" /></span><div><span>Em aprovação</span><strong>{approvalTasks.length}</strong><small>na cadeia de revisão</small></div></article>
        <article><span className="task-stat-icon task-stat-icon--rose"><CircleAlert aria-hidden="true" /></span><div><span>Em atraso</span><strong>{overdueTasks.length}</strong><small>requerem acompanhamento</small></div></article>
      </section>
      <div className="task-main-grid">
        <section className="task-primary-column">
          <div className="task-toolbar"><div><span className="management-card-kicker">GESTÃO DE TRABALHO</span><h2>Quadro da equipa</h2></div><TaskViewLinks current={view} /></div>
          <TaskViews tasks={viewFilteredTasks} data={data} view={view} />
        </section>
        <div className="task-secondary-column">
          {data.canManage && <NewTaskForm data={data} view={view} />}
          <NotificationList data={data} view={view} />
        </div>
      </div>
      <div className="task-capacity-note"><UserRound aria-hidden="true" /><span>A lista está limitada às 250 tarefas mais recentes visíveis para o seu perfil.</span><span className="task-capacity-mark">NSIKU · GESTÃO</span></div>
    </div>
  )
}
