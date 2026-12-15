import 'server-only'

import { and, asc, count, eq, gte, isNull, lte, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmCalendarEvents,
  lawFirmCases,
  lawFirmFinancialRecords,
  lawFirmInvitations,
  lawFirmMemberships,
  lawFirmNotifications,
  lawFirmTaskApprovalEvents,
  lawFirmTasks,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'

export type DashboardTone = 'urgent' | 'action' | 'warn' | 'info' | 'ok'

export type DashboardAction = {
  id: string
  title: string
  subtitle: string
  when: string
  href: string
  tone: DashboardTone
  sort: number
}

export type DashboardStat = {
  label: string
  value: string
  hint: string
  href: string
  tone: DashboardTone
}

export type DashboardShortcut = { label: string; href: string }

export type ActionDashboard = {
  focus: string
  stats: DashboardStat[]
  actions: DashboardAction[]
  shortcuts: DashboardShortcut[]
  unreadNotifications: number
}

type DashboardContext = {
  userId: string
  tenantId: string
  roleCode: string
  permissions: string[]
}

const DAY = 24 * 60 * 60 * 1000

function formatWhen(date: Date | null, withTime = true): string {
  if (!date) return 'Sem data'
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.round((startOfTarget.getTime() - startOfToday.getTime()) / DAY)
  const time = new Intl.DateTimeFormat('pt-AO', { hour: '2-digit', minute: '2-digit' }).format(date)
  if (diffDays === 0) return withTime ? `Hoje · ${time}` : 'Hoje'
  if (diffDays === 1) return withTime ? `Amanhã · ${time}` : 'Amanhã'
  if (diffDays === -1) return withTime ? `Ontem · ${time}` : 'Ontem'
  const base = new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short' }).format(date)
  return withTime ? `${base} · ${time}` : base
}

function money(amount: number, currency = 'AOA'): string {
  return new Intl.NumberFormat('pt-AO', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount)
}

const roleFocus: Record<string, string> = {
  firm_admin: 'Administre o escritório, desbloqueie aprovações e mantenha a equipa e os serviços em ordem.',
  managing_partner: 'Coordene a equipa jurídica, decida aprovações e supervisione os processos e prazos do escritório.',
  administrative: 'Organize clientes, abra processos e mantenha documentos e tarefas operacionais em dia.',
  secretariat: 'Priorize a agenda, as comunicações e o apoio diário à equipa jurídica.',
  associate_lawyer: 'Acompanhe os seus processos, prazos e audiências, e decida as revisões pendentes.',
  trainee_lawyer: 'Prepare o trabalho supervisionado, acompanhe as tarefas atribuídas e os prazos sob orientação.',
  finance: 'Acompanhe a faturação, os pagamentos por receber e os registos financeiros autorizados.',
}

export async function getActionDashboard(context: DashboardContext): Promise<ActionDashboard> {
  const { userId, tenantId, roleCode, permissions } = context
  const has = (key: string) => permissions.includes(key)
  const now = new Date()
  const in7d = new Date(now.getTime() + 7 * DAY)
  const in48h = new Date(now.getTime() + 2 * DAY)

  return db.transaction(async (tx) => {
    await setTenantContext(tx, userId, tenantId)

    const actions: DashboardAction[] = []
    const stats: DashboardStat[] = []
    let unreadNotifications = 0

    // ── Notificações não lidas (todos os papéis) ──
    const [unread] = await tx
      .select({ n: count() })
      .from(lawFirmNotifications)
      .where(and(eq(lawFirmNotifications.tenantId, tenantId), eq(lawFirmNotifications.userId, userId), isNull(lawFirmNotifications.readAt)))
    unreadNotifications = Number(unread?.n ?? 0)

    // ── Tarefas atribuídas a mim / sob minha supervisão ──
    let myOverdue = 0
    let myDueSoon = 0
    let myOpen = 0
    let awaitingMyReview = 0
    if (has('tasks.read')) {
      const myTasks = await tx
        .select({ id: lawFirmTasks.id, title: lawFirmTasks.title, status: lawFirmTasks.status, dueAt: lawFirmTasks.dueAt, assigneeUserId: lawFirmTasks.assigneeUserId, supervisorUserId: lawFirmTasks.supervisorUserId })
        .from(lawFirmTasks)
        .where(and(
          eq(lawFirmTasks.tenantId, tenantId),
          or(eq(lawFirmTasks.assigneeUserId, userId), eq(lawFirmTasks.supervisorUserId, userId)),
          sql`${lawFirmTasks.status} NOT IN ('completed','cancelled')`,
        ))
        .orderBy(asc(lawFirmTasks.dueAt))
        .limit(100)

      for (const task of myTasks) {
        const isAssignee = task.assigneeUserId === userId
        const active = !['completed', 'cancelled'].includes(task.status)
        if (isAssignee && active) {
          myOpen += 1
          if (task.dueAt && task.dueAt < now) {
            myOverdue += 1
            actions.push({ id: `task-${task.id}`, title: task.title, subtitle: 'Tarefa em atraso', when: formatWhen(task.dueAt), href: `/workspace/tasks?view=list#task-${task.id}`, tone: 'urgent', sort: task.dueAt.getTime() - 10 * DAY })
          } else if (task.dueAt && task.dueAt < in48h) {
            myDueSoon += 1
            actions.push({ id: `task-${task.id}`, title: task.title, subtitle: 'Prazo nas próximas 48 horas', when: formatWhen(task.dueAt), href: `/workspace/tasks?view=list#task-${task.id}`, tone: 'warn', sort: task.dueAt.getTime() })
          }
        }
        if (task.supervisorUserId === userId && task.status === 'awaiting_review') {
          awaitingMyReview += 1
          actions.push({ id: `review-${task.id}`, title: task.title, subtitle: 'Aguarda a sua revisão', when: formatWhen(task.dueAt), href: `/workspace/tasks?view=kanban#task-${task.id}`, tone: 'action', sort: now.getTime() - 5 * DAY })
        }
      }
    }

    // ── Aprovações pendentes da minha responsabilidade ──
    let pendingApprovals = 0
    if (has('approvals.read') || has('tasks.read')) {
      const approvals = await tx
        .select({ taskId: lawFirmTaskApprovalEvents.taskId, title: lawFirmTasks.title })
        .from(lawFirmTaskApprovalEvents)
        .innerJoin(lawFirmTasks, and(eq(lawFirmTasks.id, lawFirmTaskApprovalEvents.taskId), eq(lawFirmTasks.tenantId, lawFirmTaskApprovalEvents.tenantId)))
        .where(and(
          eq(lawFirmTaskApprovalEvents.tenantId, tenantId),
          eq(lawFirmTaskApprovalEvents.approverUserId, userId),
          eq(lawFirmTaskApprovalEvents.decision, 'pending'),
          eq(lawFirmTaskApprovalEvents.attempt, lawFirmTasks.approvalAttempt),
          eq(lawFirmTasks.status, 'awaiting_approval'),
        ))
        .limit(20)
      pendingApprovals = approvals.length
      for (const approval of approvals.slice(0, 4)) {
        actions.push({ id: `approval-${approval.taskId}`, title: approval.title, subtitle: 'Aguarda a sua decisão', when: 'Aprovação', href: `/workspace/tasks?view=kanban#task-${approval.taskId}`, tone: 'action', sort: now.getTime() - 6 * DAY })
      }
    }

    // ── Agenda: próximos 7 dias ──
    let upcomingEvents = 0
    let todayEvents = 0
    if (has('calendar.read')) {
      const wide = has('calendar.manage') || has('cases.manage')
      const visibility = wide ? undefined : or(isNull(lawFirmCalendarEvents.caseId), eq(lawFirmCalendarEvents.assignedUserId, userId))
      const events = await tx
        .select({ id: lawFirmCalendarEvents.id, title: lawFirmCalendarEvents.title, eventType: lawFirmCalendarEvents.eventType, startsAt: lawFirmCalendarEvents.startsAt, allDay: lawFirmCalendarEvents.allDay })
        .from(lawFirmCalendarEvents)
        .where(and(
          eq(lawFirmCalendarEvents.tenantId, tenantId),
          eq(lawFirmCalendarEvents.status, 'scheduled'),
          gte(lawFirmCalendarEvents.startsAt, now),
          lte(lawFirmCalendarEvents.startsAt, in7d),
          visibility,
        ))
        .orderBy(asc(lawFirmCalendarEvents.startsAt))
        .limit(30)
      upcomingEvents = events.length
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const endOfToday = new Date(startOfToday.getTime() + DAY)
      todayEvents = events.filter((e) => e.startsAt >= startOfToday && e.startsAt < endOfToday).length
      const eventLabel: Record<string, string> = { hearing: 'Audiência', meeting: 'Reunião', deadline: 'Prazo', appointment: 'Atendimento', reminder: 'Lembrete' }
      for (const event of events.slice(0, 4)) {
        actions.push({ id: `event-${event.id}`, title: event.title, subtitle: eventLabel[event.eventType] ?? 'Compromisso', when: formatWhen(event.startsAt, !event.allDay), href: '/workspace/calendar', tone: event.eventType === 'hearing' || event.eventType === 'deadline' ? 'warn' : 'info', sort: event.startsAt.getTime() })
      }
    }

    // ── Processos: meus processos em curso + prazos/audiências próximos ──
    let openCases = 0
    let caseDeadlines = 0
    if (has('cases.read')) {
      const accessFilter = has('cases.manage') ? undefined : or(
        eq(lawFirmCases.assignedLawyerId, userId),
        sql`EXISTS (SELECT 1 FROM public.law_firm_case_members AS m WHERE m.tenant_id = ${tenantId}::uuid AND m.case_id = ${lawFirmCases.id} AND m.user_id = ${userId})`,
      )
      const cases = await tx
        .select({ id: lawFirmCases.id, caseReference: lawFirmCases.caseReference, title: lawFirmCases.title, nextHearingAt: lawFirmCases.nextHearingAt, nextDeadlineAt: lawFirmCases.nextDeadlineAt })
        .from(lawFirmCases)
        .where(and(eq(lawFirmCases.tenantId, tenantId), eq(lawFirmCases.status, 'open'), accessFilter))
        .limit(200)
      openCases = cases.length
      for (const item of cases) {
        if (item.nextDeadlineAt && item.nextDeadlineAt >= now && item.nextDeadlineAt <= in7d) {
          caseDeadlines += 1
          actions.push({ id: `case-deadline-${item.id}`, title: `${item.caseReference} · ${item.title}`, subtitle: 'Prazo do processo', when: formatWhen(item.nextDeadlineAt), href: '/workspace/cases', tone: 'warn', sort: item.nextDeadlineAt.getTime() })
        }
        if (item.nextHearingAt && item.nextHearingAt >= now && item.nextHearingAt <= in7d) {
          actions.push({ id: `case-hearing-${item.id}`, title: `${item.caseReference} · ${item.title}`, subtitle: 'Audiência', when: formatWhen(item.nextHearingAt), href: '/workspace/cases', tone: 'warn', sort: item.nextHearingAt.getTime() })
        }
      }
    }

    // ── Financeiro ──
    let outstanding = 0
    let overdueInvoices = 0
    let invoiceCount = 0
    if (has('finance.read')) {
      const records = await tx
        .select({ id: lawFirmFinancialRecords.id, recordType: lawFirmFinancialRecords.recordType, amount: lawFirmFinancialRecords.amount, status: lawFirmFinancialRecords.status, dueDate: lawFirmFinancialRecords.dueDate, relatedInvoiceId: lawFirmFinancialRecords.relatedInvoiceId })
        .from(lawFirmFinancialRecords)
        .where(eq(lawFirmFinancialRecords.tenantId, tenantId))
        .limit(400)
      const paymentsByInvoice = new Map<string, number>()
      for (const record of records) {
        if (record.recordType === 'payment' && record.relatedInvoiceId) {
          paymentsByInvoice.set(record.relatedInvoiceId, (paymentsByInvoice.get(record.relatedInvoiceId) ?? 0) + record.amount)
        }
      }
      const today = now.toISOString().slice(0, 10)
      for (const record of records) {
        if (record.recordType === 'invoice' && ['issued', 'partial'].includes(record.status)) {
          invoiceCount += 1
          outstanding += Math.max(0, record.amount - (paymentsByInvoice.get(record.id) ?? 0))
          if (record.dueDate && record.dueDate < today) overdueInvoices += 1
        }
      }
    }

    // ── Equipa / convites (gestão) ──
    let teamSize = 0
    let pendingInvites = 0
    if (has('members.read')) {
      const [members] = await tx.select({ n: count() }).from(lawFirmMemberships).where(eq(lawFirmMemberships.tenantId, tenantId))
      teamSize = Number(members?.n ?? 0)
      const [invites] = await tx.select({ n: count() }).from(lawFirmInvitations).where(and(eq(lawFirmInvitations.tenantId, tenantId), eq(lawFirmInvitations.status, 'pending')))
      pendingInvites = Number(invites?.n ?? 0)
    }

    // ── Montar estatísticas por cargo ──
    const push = (stat: DashboardStat) => stats.push(stat)
    if (roleCode === 'finance') {
      push({ label: 'Por receber', value: money(outstanding), hint: `${invoiceCount} faturas em aberto`, href: '/workspace/finance', tone: outstanding > 0 ? 'warn' : 'ok' })
      push({ label: 'Faturas vencidas', value: String(overdueInvoices), hint: 'prazo ultrapassado', href: '/workspace/finance', tone: overdueInvoices > 0 ? 'urgent' : 'ok' })
      push({ label: 'Notificações', value: String(unreadNotifications), hint: 'por ler', href: '/workspace/notifications', tone: unreadNotifications > 0 ? 'info' : 'ok' })
      push({ label: 'Tarefas', value: String(myOpen), hint: 'atribuídas a si', href: '/workspace/tasks', tone: 'info' })
    } else if (roleCode === 'secretariat') {
      push({ label: 'Agenda 7 dias', value: String(upcomingEvents), hint: `${todayEvents} hoje`, href: '/workspace/calendar', tone: todayEvents > 0 ? 'warn' : 'info' })
      push({ label: 'Tarefas', value: String(myOpen), hint: `${myOverdue} em atraso`, href: '/workspace/tasks', tone: myOverdue > 0 ? 'urgent' : 'info' })
      push({ label: 'Notificações', value: String(unreadNotifications), hint: 'por ler', href: '/workspace/notifications', tone: unreadNotifications > 0 ? 'info' : 'ok' })
      push({ label: 'Processos', value: String(openCases), hint: 'em curso', href: '/workspace/cases', tone: 'info' })
    } else if (roleCode === 'associate_lawyer' || roleCode === 'trainee_lawyer') {
      push({ label: 'Processos em curso', value: String(openCases), hint: 'sob sua responsabilidade', href: '/workspace/cases', tone: 'info' })
      push({ label: 'Prazos 7 dias', value: String(caseDeadlines), hint: 'audiências e prazos', href: '/workspace/cases', tone: caseDeadlines > 0 ? 'warn' : 'ok' })
      push({ label: 'Tarefas em atraso', value: String(myOverdue), hint: `${myOpen} ativas no total`, href: '/workspace/tasks', tone: myOverdue > 0 ? 'urgent' : 'ok' })
      push({ label: roleCode === 'trainee_lawyer' ? 'Aguarda revisão' : 'Aprovações', value: String(roleCode === 'trainee_lawyer' ? awaitingMyReview : pendingApprovals), hint: roleCode === 'trainee_lawyer' ? 'sob supervisão' : 'a sua decisão', href: '/workspace/tasks', tone: (roleCode === 'trainee_lawyer' ? awaitingMyReview : pendingApprovals) > 0 ? 'action' : 'ok' })
    } else if (roleCode === 'administrative') {
      push({ label: 'Processos em curso', value: String(openCases), hint: 'no escritório', href: '/workspace/cases', tone: 'info' })
      push({ label: 'Tarefas', value: String(myOpen), hint: `${myOverdue} em atraso`, href: '/workspace/tasks', tone: myOverdue > 0 ? 'urgent' : 'info' })
      push({ label: 'Agenda 7 dias', value: String(upcomingEvents), hint: `${todayEvents} hoje`, href: '/workspace/calendar', tone: 'info' })
      push({ label: 'Notificações', value: String(unreadNotifications), hint: 'por ler', href: '/workspace/notifications', tone: unreadNotifications > 0 ? 'info' : 'ok' })
    } else {
      // firm_admin / managing_partner
      push({ label: 'Aprovações pendentes', value: String(pendingApprovals), hint: 'a sua decisão', href: '/workspace/tasks?view=kanban', tone: pendingApprovals > 0 ? 'action' : 'ok' })
      push({ label: 'Processos em curso', value: String(openCases), hint: 'no escritório', href: '/workspace/cases', tone: 'info' })
      push({ label: 'Equipa', value: String(teamSize), hint: `${pendingInvites} convites pendentes`, href: '/workspace/members', tone: pendingInvites > 0 ? 'warn' : 'info' })
      push({ label: 'Prazos 7 dias', value: String(caseDeadlines + upcomingEvents), hint: 'audiências e prazos', href: '/workspace/calendar', tone: (caseDeadlines + upcomingEvents) > 0 ? 'warn' : 'ok' })
    }

    // ── Atalhos por cargo ──
    const shortcuts: DashboardShortcut[] = []
    const addShortcut = (label: string, href: string, permission?: string) => {
      if (!permission || has(permission)) shortcuts.push({ label, href })
    }
    if (roleCode === 'secretariat') {
      addShortcut('Novo evento', '/workspace/calendar', 'calendar.manage')
      addShortcut('Clientes', '/workspace/clients', 'clients.read')
      addShortcut('Protocolo', '/workspace/correspondence', 'documents.read')
      addShortcut('Chat interno', '/workspace/chat', 'chat.read')
    } else if (roleCode === 'finance') {
      addShortcut('Financeiro', '/workspace/finance', 'finance.read')
      addShortcut('Timesheet', '/workspace/timesheet', 'cases.read')
      addShortcut('Relatórios', '/workspace/reports', 'dashboard.read')
    } else if (roleCode === 'associate_lawyer' || roleCode === 'trainee_lawyer') {
      addShortcut('Os meus processos', '/workspace/cases', 'cases.read')
      addShortcut('Novo documento', '/workspace/documents', 'documents.create')
      addShortcut('Agenda', '/workspace/calendar', 'calendar.read')
      addShortcut('NSIKU Intelligence', '/workspace/intelligence', 'documents.read')
      if (has('interns.mentor')) addShortcut('Os meus estagiários', '/workspace/my-interns')
    } else if (roleCode === 'administrative') {
      addShortcut('Novo cliente', '/workspace/clients', 'clients.manage')
      addShortcut('Abrir processo', '/workspace/cases', 'cases.create')
      addShortcut('Documentos', '/workspace/documents', 'documents.read')
    } else {
      addShortcut('Aprovações', '/workspace/tasks?view=kanban', 'approvals.read')
      addShortcut('Equipa', '/workspace/members', 'members.read')
      addShortcut('Convidar', '/workspace/members', 'members.manage')
      addShortcut('Financeiro', '/workspace/finance', 'finance.read')
      addShortcut('Relatórios', '/workspace/reports', 'dashboard.read')
    }

    // Ordenar feed por urgência/data e limitar.
    actions.sort((a, b) => a.sort - b.sort)
    const seen = new Set<string>()
    const feed = actions.filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true))).slice(0, 8)

    return {
      focus: roleFocus[roleCode] ?? 'Aceda às ferramentas autorizadas para a sua função no escritório.',
      stats,
      actions: feed,
      shortcuts,
      unreadNotifications,
    }
  })
}