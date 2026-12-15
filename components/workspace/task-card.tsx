'use client'

import { useOptimistic, useTransition } from 'react'
import { ArrowDownToLine, Check, CheckCircle2, ChevronRight, ClipboardCheck, Clock3, FileText, RotateCcw, ShieldCheck, UsersRound } from 'lucide-react'
import {
  addTaskComment,
  decideTaskApproval,
  reviewTask,
  submitTaskForApproval,
  updateTaskStatus,
} from '@/app/workspace/tasks/actions'
import { TaskAttachmentUploader } from '@/components/workspace/task-attachments'
import { formatDate, priorityLabels, statusLabels, type TaskBoardData, type TaskItem, type TaskStatus, type TaskView } from '@/components/workspace/task-types'

export function TaskCard({ task, data, view }: { task: TaskItem; data: TaskBoardData; view: TaskView }) {
  const [isPending, startTransition] = useTransition()
  const [optimisticStatus, setOptimisticStatus] = useOptimistic(task.status)
  const status = optimisticStatus
  const overdue = Boolean(task.dueAt && task.dueAt < new Date() && !['completed', 'cancelled'].includes(status))
  const currentStep = task.currentApproval?.approverUserId === data.currentUserId
  const canDecide = data.canApprove && currentStep && task.status === 'awaiting_approval'
  const returnView = view
  const latestApproval = task.approvals.filter((approval) => approval.attempt === task.approvalAttempt)

  function quickAction(event: React.FormEvent<HTMLFormElement>, next: string, action: (formData: FormData) => Promise<void>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      setOptimisticStatus(next)
      await action(formData)
    })
  }

  return (
    <article id={`task-${task.id}`} className={`task-card task-card--${status}${overdue ? ' task-card--overdue' : ''}${isPending ? ' task-card--pending' : ''}`}>
      <div className="task-card-topline">
        <span className={`task-priority task-priority--${task.priority}`}><span aria-hidden="true" />{priorityLabels[task.priority] ?? task.priority}</span>
        <span className={`task-status task-status--${status}`}>{statusLabels[status as TaskStatus] ?? status}{isPending && <span className="task-status-spin" aria-hidden="true" />}</span>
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

      {task.canUpdate && !['completed', 'cancelled'].includes(status) && (
        <div className="task-actions">
          {status === 'pending' && <form onSubmit={(e) => quickAction(e, 'in_progress', updateTaskStatus)}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="status" value="in_progress" /><input type="hidden" name="returnView" value={returnView} /><button className="button-secondary" type="submit" disabled={isPending}><Clock3 aria-hidden="true" /> Iniciar</button></form>}
          {['in_progress', 'rejected', 'pending'].includes(status) && (task.approvalWorkflowId || task.supervisorUserId) && (
            <form onSubmit={(e) => quickAction(e, task.supervisorUserId ? 'awaiting_review' : 'awaiting_approval', submitTaskForApproval)}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="returnView" value={returnView} /><button className="button-secondary" type="submit" disabled={isPending}><ClipboardCheck aria-hidden="true" /> {task.supervisorUserId ? 'Submeter para revisão' : 'Submeter para aprovação'}</button></form>
          )}
          {['in_progress', 'rejected', 'pending'].includes(status) && !task.approvalWorkflowId && !task.supervisorUserId && (
            <form onSubmit={(e) => quickAction(e, 'completed', updateTaskStatus)}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="status" value="completed" /><input type="hidden" name="returnView" value={returnView} /><button className="button-primary task-complete-button" type="submit" disabled={isPending}><Check aria-hidden="true" /> Concluir</button></form>
          )}
          {data.canManage && <form onSubmit={(e) => quickAction(e, 'cancelled', updateTaskStatus)}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="status" value="cancelled" /><input type="hidden" name="returnView" value={returnView} /><button className="task-cancel-button" type="submit" disabled={isPending}>Cancelar</button></form>}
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