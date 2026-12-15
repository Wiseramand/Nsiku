import 'server-only'

import { and, eq, gte, inArray, isNotNull, lte, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmCalendarEvents, lawFirmCaseMembers, lawFirmCases, lawFirmNotifications } from '@/lib/db/schema'
import { notifyUsers } from '@/lib/tasks'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const REMINDER_TYPES = ['case.deadline', 'case.hearing', 'calendar.deadline', 'calendar.hearing']
const DAY = 24 * 60 * 60 * 1000

/**
 * Gera notificações de prazo/audiência para os processos e eventos da agenda
 * que vencem nas próximas 48 horas (ou já venceram). Pensado para um cron
 * diário. Deduplica por (utilizador, tipo, título) nas últimas 24 horas para
 * não repetir alertas a cada execução. Devolve o número de notificações criadas.
 */
export async function runDeadlineReminders(tx: Tx, firmId: string): Promise<number> {
  const now = new Date()
  const horizon = new Date(now.getTime() + 2 * DAY)
  const dayAgo = new Date(now.getTime() - DAY)

  const recent = await tx
    .select({ userId: lawFirmNotifications.userId, type: lawFirmNotifications.notificationType, title: lawFirmNotifications.title })
    .from(lawFirmNotifications)
    .where(and(
      eq(lawFirmNotifications.tenantId, firmId),
      inArray(lawFirmNotifications.notificationType, REMINDER_TYPES),
      gte(lawFirmNotifications.createdAt, dayAgo),
    ))
  const seen = new Set(recent.map((r) => `${r.userId}|${r.type}|${r.title}`))
  let created = 0

  const emit = async (userIds: (string | null)[], type: string, title: string, body: string) => {
    const targets = [...new Set(userIds.filter((id): id is string => Boolean(id)))].filter((id) => !seen.has(`${id}|${type}|${title}`))
    if (!targets.length) return
    await notifyUsers(tx, { tenantId: firmId, taskId: null, userIds: targets, type, title, body })
    for (const id of targets) seen.add(`${id}|${type}|${title}`)
    created += targets.length
  }

  const cases = await tx
    .select({ id: lawFirmCases.id, caseReference: lawFirmCases.caseReference, title: lawFirmCases.title, assignedLawyerId: lawFirmCases.assignedLawyerId, nextHearingAt: lawFirmCases.nextHearingAt, nextDeadlineAt: lawFirmCases.nextDeadlineAt })
    .from(lawFirmCases)
    .where(and(
      eq(lawFirmCases.tenantId, firmId),
      eq(lawFirmCases.status, 'open'),
      or(
        and(isNotNull(lawFirmCases.nextDeadlineAt), lte(lawFirmCases.nextDeadlineAt, horizon)),
        and(isNotNull(lawFirmCases.nextHearingAt), lte(lawFirmCases.nextHearingAt, horizon)),
      ),
    ))
    .limit(500)

  const events = await tx
    .select({ id: lawFirmCalendarEvents.id, title: lawFirmCalendarEvents.title, eventType: lawFirmCalendarEvents.eventType, startsAt: lawFirmCalendarEvents.startsAt, caseId: lawFirmCalendarEvents.caseId, assignedUserId: lawFirmCalendarEvents.assignedUserId })
    .from(lawFirmCalendarEvents)
    .where(and(
      eq(lawFirmCalendarEvents.tenantId, firmId),
      eq(lawFirmCalendarEvents.status, 'scheduled'),
      inArray(lawFirmCalendarEvents.eventType, ['hearing', 'deadline']),
      lte(lawFirmCalendarEvents.startsAt, horizon),
    ))
    .limit(500)

  const caseIds = [...new Set([...cases.map((c) => c.id), ...events.map((e) => e.caseId).filter((id): id is string => Boolean(id))])]
  const members = caseIds.length
    ? await tx.select({ caseId: lawFirmCaseMembers.caseId, userId: lawFirmCaseMembers.userId }).from(lawFirmCaseMembers).where(and(eq(lawFirmCaseMembers.tenantId, firmId), inArray(lawFirmCaseMembers.caseId, caseIds)))
    : []
  const membersByCase = new Map<string, string[]>()
  for (const m of members) membersByCase.set(m.caseId, [...(membersByCase.get(m.caseId) ?? []), m.userId])
  const lawyerByCase = new Map(cases.map((c) => [c.id, c.assignedLawyerId]))

  for (const c of cases) {
    const recipients = [c.assignedLawyerId, ...(membersByCase.get(c.id) ?? [])]
    const title = `${c.caseReference} · ${c.title}`
    if (c.nextDeadlineAt && c.nextDeadlineAt <= horizon) {
      await emit(recipients, 'case.deadline', title, c.nextDeadlineAt < now ? 'Prazo do processo em atraso — requer acompanhamento.' : 'Prazo do processo nas próximas 48 horas.')
    }
    if (c.nextHearingAt && c.nextHearingAt <= horizon) {
      await emit(recipients, 'case.hearing', title, c.nextHearingAt < now ? 'Audiência do processo já passou — confirme o reagendamento.' : 'Audiência do processo nas próximas 48 horas.')
    }
  }

  for (const e of events) {
    const recipients: (string | null)[] = [e.assignedUserId]
    if (e.caseId) {
      recipients.push(lawyerByCase.get(e.caseId) ?? null, ...(membersByCase.get(e.caseId) ?? []))
      if (!lawyerByCase.has(e.caseId)) {
        const [c] = await tx.select({ assignedLawyerId: lawFirmCases.assignedLawyerId }).from(lawFirmCases).where(and(eq(lawFirmCases.id, e.caseId), eq(lawFirmCases.tenantId, firmId))).limit(1)
        recipients.push(c?.assignedLawyerId ?? null)
      }
    }
    const type = e.eventType === 'hearing' ? 'calendar.hearing' : 'calendar.deadline'
    await emit(recipients, type, e.title, e.startsAt < now ? 'Compromisso da agenda em atraso.' : 'Compromisso da agenda nas próximas 48 horas.')
  }

  return created
}