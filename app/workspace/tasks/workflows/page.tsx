import Link from 'next/link'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ArrowLeft, Check, GitBranch, ShieldCheck, UserRound } from 'lucide-react'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { createApprovalWorkflow, setApprovalWorkflowStatus } from '@/app/workspace/tasks/actions'
import { db } from '@/lib/db'
import {
  lawFirmApprovalSteps,
  lawFirmApprovalWorkflows,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  lawFirmRolePermissions,
  lawFirmRoles,
  user as userTable,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Fluxos de aprovação | NSIKU' }

const workflowMessages: Record<string, string> = {
  'workflow-created': 'Fluxo hierárquico criado e disponível nas novas tarefas.',
  'workflow-updated': 'Estado do fluxo atualizado.',
  invalid: 'Indique um nome e pelo menos um revisor. Cada etapa deve ter um revisor diferente.',
  'workflow-error': 'Não foi possível guardar o fluxo. Verifique o nome e as permissões dos revisores.',
}

export default async function ApprovalWorkflowsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('approvals.read')
  const params = await searchParams
  const tenantId = context.workspace.tenantId
  const userId = context.session.user.id
  const data = await db.transaction(async (tx) => {
    await setTenantContext(tx, userId, tenantId)
    const approvers = await tx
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
      .where(eq(lawFirmMemberships.tenantId, tenantId))
      .orderBy(asc(userTable.name))

    const workflows = await tx
      .select({ id: lawFirmApprovalWorkflows.id, name: lawFirmApprovalWorkflows.name, description: lawFirmApprovalWorkflows.description, isActive: lawFirmApprovalWorkflows.isActive, createdAt: lawFirmApprovalWorkflows.createdAt })
      .from(lawFirmApprovalWorkflows)
      .where(eq(lawFirmApprovalWorkflows.tenantId, tenantId))
      .orderBy(asc(lawFirmApprovalWorkflows.createdAt))
    const steps = workflows.length
      ? await tx
          .select({ workflowId: lawFirmApprovalSteps.workflowId, stepNumber: lawFirmApprovalSteps.stepNumber, approverUserId: lawFirmApprovalSteps.approverUserId, approverName: userTable.name, approverEmail: userTable.email })
          .from(lawFirmApprovalSteps)
          .innerJoin(userTable, eq(userTable.id, lawFirmApprovalSteps.approverUserId))
          .where(and(eq(lawFirmApprovalSteps.tenantId, tenantId), inArray(lawFirmApprovalSteps.workflowId, workflows.map(({ id }) => id))))
          .orderBy(asc(lawFirmApprovalSteps.stepNumber))
      : []
    return {
      approvers,
      workflows: workflows.map((workflow) => ({
        ...workflow,
        steps: steps.filter((step) => step.workflowId === workflow.id),
      })),
      canManage: context.permissions.includes('approvals.manage'),
    }
  })

  const firm = context.workspace.firm
  if (!firm) notFound()
  const resultMessage = workflowMessages[params.result ?? ''] ?? ''
  return (
    <WorkspaceShell
      user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }}
      firm={firm}
      permissions={context.permissions}
    >
      <div className="workspace-heading management-heading task-workflow-heading">
        <div><span className="eyebrow">GOVERNAÇÃO DO TRABALHO</span><h1>Fluxos de aprovação</h1><p>Defina uma sequência clara de revisores para tarefas que exigem controlo adicional.</p></div>
        <Link className="button-secondary task-back-link" href="/workspace/tasks"><ArrowLeft aria-hidden="true" /> Voltar às tarefas</Link>
      </div>
      {resultMessage && <div className={`management-result${['invalid', 'workflow-error'].includes(params.result ?? '') ? ' management-result--error' : ''}`} role="status">{resultMessage}</div>}
      <div className="workflow-layout">
        <section className="management-card workflow-create-card">
          <div className="management-card-heading"><div><span className="management-card-kicker">CONFIGURAÇÃO</span><h2>Novo fluxo</h2></div><span className="workflow-heading-icon"><GitBranch aria-hidden="true" /></span></div>
          <p className="management-intro">Cada decisão ocorre em ordem. Uma nova etapa só recebe a tarefa depois da aprovação da etapa anterior.</p>
          {data.canManage ? (
            <form action={createApprovalWorkflow} className="management-form workflow-form">
              <label className="task-field-label">Nome do fluxo<input className="management-input" name="name" minLength={3} maxLength={100} placeholder="Ex.: Revisão de peças processuais" required /></label>
              <label className="task-field-label">Descrição<textarea className="management-input management-textarea" name="description" maxLength={800} placeholder="Quando e por que este fluxo deve ser utilizado." /></label>
              <fieldset className="workflow-steps-fieldset"><legend>Etapas de revisão</legend><p>Selecione revisores em sequência. Os campos a partir do segundo são opcionais.</p>
                {Array.from({ length: 5 }, (_, index) => <label className="task-field-label workflow-approver-field" key={index}><span><i>{String(index + 1).padStart(2, '0')}</i> {index === 0 ? 'Primeiro revisor' : `Revisor ${index + 1}`} {index === 0 && <span className="optional-label">OBRIGATÓRIO</span>}</span><select className="management-input" name={`approver_${index + 1}`} defaultValue="" required={index === 0}><option value="">{index === 0 ? 'Selecione um revisor' : 'Terminar fluxo nesta etapa'}</option>{data.approvers.map((approver) => <option key={approver.id} value={approver.id}>{approver.name} · {approver.role.replaceAll('_', ' ')}</option>)}</select></label>)}
              </fieldset>
              {!data.approvers.length && <div className="management-result management-result--error"><ShieldCheck aria-hidden="true" /> Não há membros ativos com permissão para aprovar. Atribua <strong>approvals.manage</strong> a um papel primeiro.</div>}
              <button className="button-primary management-submit" type="submit" disabled={!data.approvers.length}><Check aria-hidden="true" /> Criar fluxo</button>
            </form>
          ) : <div className="workflow-readonly-note"><ShieldCheck aria-hidden="true" /><span>Apenas membros com permissão de aprovação podem criar ou alterar fluxos.</span></div>}
          <div className="workflow-security-note"><ShieldCheck aria-hidden="true" /><span>Revisores são validados no servidor e precisam manter a permissão de aprovação até à submissão da tarefa.</span></div>
        </section>
        <section className="management-card workflow-list-card">
          <div className="management-card-heading"><div><span className="management-card-kicker">BIBLIOTECA DO ESCRITÓRIO</span><h2>Fluxos configurados</h2></div><span className="management-count">{data.workflows.length}</span></div>
          <p className="management-intro">Fluxos inativos deixam de aparecer em novas tarefas. As etapas já iniciadas preservam o seu histórico.</p>
          {data.workflows.length ? <div className="workflow-list">{data.workflows.map((workflow) => <article className="workflow-card" key={workflow.id}>
            <div className="workflow-card-top"><div><h3>{workflow.name}</h3><span className={workflow.isActive ? 'management-status' : 'management-status management-status--inactive'}>{workflow.isActive ? 'ATIVO' : 'INATIVO'}</span></div>{data.canManage && <form action={setApprovalWorkflowStatus}><input type="hidden" name="workflowId" value={workflow.id} /><input type="hidden" name="isActive" value={workflow.isActive ? '0' : '1'} /><button className="button-secondary" type="submit">{workflow.isActive ? 'Desativar' : 'Ativar'}</button></form>}</div>
            {workflow.description && <p className="workflow-description">{workflow.description}</p>}
            {workflow.steps.length ? <ol className="workflow-step-list">{workflow.steps.map((step) => <li key={step.stepNumber}><span className="workflow-step-number">{String(step.stepNumber).padStart(2, '0')}</span><span className="workflow-step-line" aria-hidden="true" /><span className="workflow-step-avatar">{step.approverName.slice(0, 1).toUpperCase()}</span><span className="workflow-step-person"><strong>{step.approverName}</strong><small>{step.approverEmail}</small></span><span className="workflow-step-caption">REVISA</span></li>)}</ol> : <p className="management-empty">Este fluxo ainda não tem etapas.</p>}
            <div className="workflow-card-footer"><span><UserRound aria-hidden="true" /> Sequencial · {workflow.steps.length} {workflow.steps.length === 1 ? 'revisor' : 'revisores'}</span><small>Criado {new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short', year: 'numeric' }).format(workflow.createdAt)}</small></div>
          </article>)}</div> : <div className="task-empty-state workflow-empty"><span><GitBranch aria-hidden="true" /></span><h2>Nenhum fluxo configurado</h2><p>Crie a primeira cadeia de revisores para tarefas que precisam de aprovação formal.</p></div>}
        </section>
      </div>
      <p className="task-capacity-note"><ShieldCheck aria-hidden="true" /><span>As decisões são gravadas com o utilizador, a etapa, a data e o comentário no registo de auditoria do escritório.</span></p>
    </WorkspaceShell>
  )
}
