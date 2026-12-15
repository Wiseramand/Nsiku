'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmCalendarEvents,
  lawFirmCaseEvents,
  lawFirmCaseMembers,
  lawFirmCases,
  lawFirmClientMessages,
  lawFirmClientPortalAccess,
  lawFirmClients,
  lawFirmDocuments,
  lawFirmFinancialRecords,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  user as userTable,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { generateLegalText, isAiEnabled } from '@/lib/intelligence'
import { consumeAiCall } from '@/lib/usage'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const caseStatuses = ['open', 'on_hold', 'closed'] as const
const calendarStatuses = ['scheduled', 'completed', 'cancelled'] as const
const eventTypes = ['hearing', 'meeting', 'deadline', 'appointment', 'reminder'] as const

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

function value(formData: FormData, key: string, max = 500) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

function selected(formData: FormData, key: string, max = 20) {
  return [...new Set(formData.getAll(key).map((entry) => String(entry).trim()).filter(Boolean))].slice(0, max)
}

function parseDateTime(input: string) {
  if (!input) return null
  const parsed = new Date(input)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

async function audit(tx: Tx, context: Awaited<ReturnType<typeof requireWorkspacePermission>>, action: string, entityType: string, entityId: string, details: Record<string, unknown>) {
  await tx.insert(lawFirmAuditLogs).values({
    tenantId: context.workspace.tenantId,
    actorUserId: context.session.user.id,
    action,
    entityType,
    entityId,
    details,
  })
}

async function hasCaseAccess(tx: Tx, tenantId: string, userId: string, caseId: string, assignedLawyerId: string | null, permissions: string[]) {
  if (permissions.includes('cases.manage') || assignedLawyerId === userId) return true
  const [member] = await tx.select({ id: lawFirmCaseMembers.id }).from(lawFirmCaseMembers).where(and(
    eq(lawFirmCaseMembers.tenantId, tenantId),
    eq(lawFirmCaseMembers.caseId, caseId),
    eq(lawFirmCaseMembers.userId, userId),
  )).limit(1)
  return Boolean(member)
}

async function getActiveMember(tx: Tx, tenantId: string, userId: string) {
  const [member] = await tx
    .select({ id: lawFirmMemberships.userId })
    .from(lawFirmMemberships)
    .innerJoin(lawFirmMemberProfiles, and(
      eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
      eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
      eq(lawFirmMemberProfiles.status, 'active'),
    ))
    .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.userId, userId)))
    .limit(1)
  return member ?? null
}

export async function createClient(formData: FormData) {
  const context = await requireWorkspacePermission('clients.manage')
  const fullName = value(formData, 'fullName', 160).replace(/\s+/g, ' ')
  const clientType = value(formData, 'clientType', 20)
  const nif = value(formData, 'nif', 40)
  const email = value(formData, 'email', 254).toLowerCase()
  const phone = value(formData, 'phone', 50)
  const address = value(formData, 'address', 400)
  const notes = value(formData, 'notes', 1500)
  if (fullName.length < 2 || !['individual', 'company'].includes(clientType) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    redirect('/workspace/clients?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      const [client] = await tx.insert(lawFirmClients).values({
        tenantId, fullName, clientType, nif: nif || null, email: email || null, phone: phone || null,
        address: address || null, notes, createdBy: context.session.user.id,
      }).returning({ id: lawFirmClients.id })
      await audit(tx, context, 'client.created', 'client', client.id, { clientType })
    })
  } catch {
    redirect('/workspace/clients?result=error')
  }
  revalidatePath('/workspace/clients')
  redirect('/workspace/clients?result=client-created')
}

export async function updateClient(formData: FormData) {
  const context = await requireWorkspacePermission('clients.manage')
  const id = value(formData, 'clientId', 36)
  const fullName = value(formData, 'fullName', 160).replace(/\s+/g, ' ')
  const nif = value(formData, 'nif', 40)
  const email = value(formData, 'email', 254).toLowerCase()
  const phone = value(formData, 'phone', 50)
  const status = value(formData, 'status', 16)
  const notes = value(formData, 'notes', 1500)
  if (!uuidPattern.test(id) || fullName.length < 2 || !['active', 'inactive', 'suspended'].includes(status) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    redirect('/workspace/clients?result=invalid')
  }
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      const [updated] = await tx.update(lawFirmClients).set({
        fullName, nif: nif || null, email: email || null, phone: phone || null, notes, status, updatedAt: new Date(),
      }).where(and(eq(lawFirmClients.id, id), eq(lawFirmClients.tenantId, tenantId))).returning({ id: lawFirmClients.id })
      if (!updated) throw new Error('client-not-found')
      await audit(tx, context, 'client.updated', 'client', id, { status })
    })
  } catch {
    redirect('/workspace/clients?result=error')
  }
  revalidatePath('/workspace/clients')
  revalidatePath('/workspace/cases')
  redirect('/workspace/clients?result=client-updated')
}

export async function deleteClient(formData: FormData) {
  const context = await requireWorkspacePermission('clients.manage')
  const id = value(formData, 'clientId', 36)
  if (!uuidPattern.test(id)) {
    redirect('/workspace/clients?result=invalid')
  }
  let outcome = 'client-deleted'
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      const [existing] = await tx.select({ id: lawFirmClients.id, fullName: lawFirmClients.fullName })
        .from(lawFirmClients)
        .where(and(eq(lawFirmClients.id, id), eq(lawFirmClients.tenantId, tenantId)))
        .limit(1)
      if (!existing) throw new Error('client-not-found')

      const [[linkedCase], [linkedDoc], [linkedFinance], [linkedEvent]] = await Promise.all([
        tx.select({ id: lawFirmCases.id }).from(lawFirmCases).where(and(eq(lawFirmCases.tenantId, tenantId), eq(lawFirmCases.clientId, id))).limit(1),
        tx.select({ id: lawFirmDocuments.id }).from(lawFirmDocuments).where(and(eq(lawFirmDocuments.tenantId, tenantId), eq(lawFirmDocuments.clientId, id))).limit(1),
        tx.select({ id: lawFirmFinancialRecords.id }).from(lawFirmFinancialRecords).where(and(eq(lawFirmFinancialRecords.tenantId, tenantId), eq(lawFirmFinancialRecords.clientId, id))).limit(1),
        tx.select({ id: lawFirmCalendarEvents.id }).from(lawFirmCalendarEvents).where(and(eq(lawFirmCalendarEvents.tenantId, tenantId), eq(lawFirmCalendarEvents.clientId, id))).limit(1),
      ])

      if (linkedCase || linkedDoc || linkedFinance || linkedEvent) {
        outcome = 'client-has-records'
        return
      }

      await tx.delete(lawFirmClientMessages).where(and(eq(lawFirmClientMessages.tenantId, tenantId), eq(lawFirmClientMessages.clientId, id)))
      await tx.delete(lawFirmClientPortalAccess).where(and(eq(lawFirmClientPortalAccess.tenantId, tenantId), eq(lawFirmClientPortalAccess.clientId, id)))
      await tx.delete(lawFirmClients).where(and(eq(lawFirmClients.id, id), eq(lawFirmClients.tenantId, tenantId)))
      await audit(tx, context, 'client.deleted', 'client', id, { fullName: existing.fullName })
    })
  } catch {
    redirect('/workspace/clients?result=error')
  }
  revalidatePath('/workspace/clients')
  revalidatePath('/workspace/cases')
  redirect(`/workspace/clients?result=${outcome}`)
}

export async function createCase(formData: FormData) {
  const context = await requireWorkspacePermission('cases.create')
  const title = value(formData, 'title', 180)
  const caseReference = value(formData, 'caseReference', 80).toUpperCase()
  const clientId = value(formData, 'clientId', 36)
  const areaOfLaw = value(formData, 'areaOfLaw', 80)
  const caseType = value(formData, 'caseType', 30)
  const assignedLawyerId = value(formData, 'assignedLawyerId', 255)
  const courtCaseNumber = value(formData, 'courtCaseNumber', 100)
  const courtName = value(formData, 'courtName', 160)
  const opposingParty = value(formData, 'opposingParty', 160)
  const description = value(formData, 'description', 3000)
  const openedAt = value(formData, 'openedAt', 10)
  const hearing = parseDateTime(value(formData, 'nextHearingAt', 40))
  const deadline = parseDateTime(value(formData, 'nextDeadlineAt', 40))
  const collaborators = selected(formData, 'collaborator', 20)
  if (title.length < 3 || caseReference.length < 3 || !uuidPattern.test(clientId) || areaOfLaw.length < 2 || !['civil', 'criminal', 'commercial', 'labour', 'administrative', 'family', 'other'].includes(caseType) || !/^\d{4}-\d{2}-\d{2}$/.test(openedAt) || (value(formData, 'nextHearingAt', 40) && !hearing) || (value(formData, 'nextDeadlineAt', 40) && !deadline) || (assignedLawyerId && assignedLawyerId.length > 255) || collaborators.some((id) => id.length > 255)) {
    redirect('/workspace/cases?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const [client] = await tx.select({ id: lawFirmClients.id }).from(lawFirmClients).where(and(
        eq(lawFirmClients.id, clientId), eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active'),
      )).limit(1)
      if (!client) throw new Error('invalid-client')
      if (assignedLawyerId && !(await getActiveMember(tx, tenantId, assignedLawyerId))) throw new Error('invalid-assignee')
      const people = [...new Set([actorId, assignedLawyerId, ...collaborators].filter(Boolean))]
      const activePeople = await tx.select({ id: lawFirmMemberships.userId }).from(lawFirmMemberships)
        .innerJoin(lawFirmMemberProfiles, and(
          eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
          eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
          eq(lawFirmMemberProfiles.status, 'active'),
        ))
        .where(and(eq(lawFirmMemberships.tenantId, tenantId), inArray(lawFirmMemberships.userId, people)))
      if (activePeople.length !== people.length) throw new Error('invalid-collaborator')

      const [legalCase] = await tx.insert(lawFirmCases).values({
        tenantId, caseReference, title, clientId, courtCaseNumber: courtCaseNumber || null,
        opposingParty: opposingParty || null, courtName: courtName || null, jurisdiction: 'Angola',
        areaOfLaw, caseType, assignedLawyerId: assignedLawyerId || null, description, openedAt,
        nextHearingAt: hearing, nextDeadlineAt: deadline, createdBy: actorId,
      }).returning({ id: lawFirmCases.id })
      await tx.insert(lawFirmCaseMembers).values(people.map((userId) => ({
        tenantId, caseId: legalCase.id, userId,
        memberRole: userId === assignedLawyerId ? 'assigned_lawyer' : userId === actorId ? 'case_creator' : 'collaborator',
      })))
      await tx.insert(lawFirmCaseEvents).values({
        tenantId, caseId: legalCase.id, eventType: 'case.opened', title: 'Processo aberto',
        description: `Processo ${caseReference} criado.`, createdBy: actorId,
      })
      await audit(tx, context, 'case.created', 'case', legalCase.id, { caseReference, clientId, areaOfLaw })
    })
  } catch {
    redirect('/workspace/cases?result=case-error')
  }
  revalidatePath('/workspace/cases')
  revalidatePath('/workspace/calendar')
  revalidatePath('/workspace')
  redirect('/workspace/cases?result=case-created')
}

export async function updateCaseStatus(formData: FormData) {
  const context = await requireWorkspacePermission('cases.update')
  const id = value(formData, 'caseId', 36)
  const status = value(formData, 'status', 20)
  if (!uuidPattern.test(id) || !caseStatuses.includes(status as (typeof caseStatuses)[number])) redirect('/workspace/cases?result=invalid')
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const [legalCase] = await tx.select().from(lawFirmCases).where(and(
        eq(lawFirmCases.id, id), eq(lawFirmCases.tenantId, tenantId),
      )).limit(1)
      if (!legalCase || !(await hasCaseAccess(tx, tenantId, actorId, id, legalCase.assignedLawyerId, context.permissions))) throw new Error('case-unavailable')
      const closedAt = status === 'closed' ? new Date().toISOString().slice(0, 10) : null
      await tx.update(lawFirmCases).set({ status, closedAt, updatedAt: new Date() }).where(and(
        eq(lawFirmCases.id, id), eq(lawFirmCases.tenantId, tenantId),
      ))
      await tx.insert(lawFirmCaseEvents).values({
        tenantId, caseId: id, eventType: `case.${status}`, title: status === 'closed' ? 'Processo encerrado' : status === 'on_hold' ? 'Processo suspenso' : 'Processo reaberto',
        createdBy: actorId,
      })
      await audit(tx, context, `case.${status}`, 'case', id, { previousStatus: legalCase.status })
    })
  } catch {
    redirect('/workspace/cases?result=case-unavailable')
  }
  revalidatePath('/workspace/cases')
  revalidatePath('/workspace/calendar')
  redirect('/workspace/cases?result=case-updated')
}

export async function updateCaseSchedule(formData: FormData) {
  const context = await requireWorkspacePermission('cases.update')
  const id = value(formData, 'caseId', 36)
  if (!uuidPattern.test(id)) redirect('/workspace/cases?result=invalid')
  const hearingInput = value(formData, 'nextHearingAt', 40)
  const deadlineInput = value(formData, 'nextDeadlineAt', 40)
  const nextHearingAt = parseDateTime(hearingInput)
  const nextDeadlineAt = parseDateTime(deadlineInput)
  if ((hearingInput && !nextHearingAt) || (deadlineInput && !nextDeadlineAt)) redirect('/workspace/cases?result=invalid')
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const [legalCase] = await tx.select().from(lawFirmCases).where(and(
        eq(lawFirmCases.id, id), eq(lawFirmCases.tenantId, tenantId),
      )).limit(1)
      if (!legalCase || !(await hasCaseAccess(tx, tenantId, actorId, id, legalCase.assignedLawyerId, context.permissions))) throw new Error('case-unavailable')
      await tx.update(lawFirmCases).set({ nextHearingAt, nextDeadlineAt, updatedAt: new Date() }).where(and(
        eq(lawFirmCases.id, id), eq(lawFirmCases.tenantId, tenantId),
      ))
      const fmt = (d: Date | null) => d ? new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d) : 'não definido'
      await tx.insert(lawFirmCaseEvents).values({
        tenantId, caseId: id, eventType: 'case.schedule', title: 'Prazos e audiências atualizados',
        description: `Audiência: ${fmt(nextHearingAt)} · Prazo: ${fmt(nextDeadlineAt)}`,
        createdBy: actorId,
      })
      await audit(tx, context, 'case.schedule', 'case', id, { nextHearingAt, nextDeadlineAt })
    })
  } catch {
    redirect('/workspace/cases?result=case-unavailable')
  }
  revalidatePath('/workspace/cases')
  revalidatePath('/workspace/calendar')
  revalidatePath('/portal')
  redirect('/workspace/cases?result=schedule-updated')
}

function documentText(content: unknown): string {
  if (!content || typeof content !== 'object') return ''
  const node = content as { text?: unknown; content?: unknown[] }
  const own = typeof node.text === 'string' ? node.text : ''
  return [own, ...(Array.isArray(node.content) ? node.content.map(documentText) : [])].filter(Boolean).join(' ')
}

export async function generateCaseSummary(formData: FormData) {
  const context = await requireWorkspacePermission('cases.update')
  const id = value(formData, 'caseId', 36)
  if (!uuidPattern.test(id)) redirect('/workspace/cases?result=invalid')
  if (!isAiEnabled()) redirect('/workspace/cases?result=ai-not-configured')
  const aiLimit = context.billing.plan?.aiMonthlyLimit ?? null
  const aiAllowed = await db.transaction((tx) => consumeAiCall(tx, context.workspace.tenantId, aiLimit))
  if (!aiAllowed) redirect('/workspace/cases?result=ai-quota-exceeded')
  const fmt = (d: Date | string | null) => d ? new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d)) : 'não definido'
  let prompt = ''
  try {
    prompt = await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      const [legalCase] = await tx.select().from(lawFirmCases).where(and(eq(lawFirmCases.id, id), eq(lawFirmCases.tenantId, tenantId))).limit(1)
      if (!legalCase || !(await hasCaseAccess(tx, tenantId, actorId, id, legalCase.assignedLawyerId, context.permissions))) throw new Error('case-unavailable')
      const [client] = await tx.select({ name: lawFirmClients.fullName }).from(lawFirmClients).where(and(eq(lawFirmClients.id, legalCase.clientId), eq(lawFirmClients.tenantId, tenantId))).limit(1)
      const docs = await tx.select({ title: lawFirmDocuments.title, content: lawFirmDocuments.content }).from(lawFirmDocuments)
        .where(and(eq(lawFirmDocuments.tenantId, tenantId), eq(lawFirmDocuments.caseId, id), isNull(lawFirmDocuments.archivedAt)))
        .orderBy(desc(lawFirmDocuments.updatedAt)).limit(8)
      const events = await tx.select({ title: lawFirmCaseEvents.title, description: lawFirmCaseEvents.description, eventAt: lawFirmCaseEvents.eventAt }).from(lawFirmCaseEvents)
        .where(and(eq(lawFirmCaseEvents.tenantId, tenantId), eq(lawFirmCaseEvents.caseId, id)))
        .orderBy(desc(lawFirmCaseEvents.eventAt)).limit(12)
      const docBlock = docs.map((d) => `- ${d.title}: ${documentText(d.content).slice(0, 1500)}`).join('\n').slice(0, 8000)
      const eventBlock = events.map((e) => `- ${fmt(e.eventAt)} · ${e.title}${e.description ? ` (${e.description.slice(0, 200)})` : ''}`).join('\n').slice(0, 3000)
      return [
        'Gere um resumo executivo deste processo para o advogado responsável, em português de Angola.',
        'Estrutura: (1) Identificação e partes; (2) Objeto e factos relevantes; (3) Estado atual e próximos prazos/audiências; (4) Documentos disponíveis e o que falta; (5) Questões para revisão humana.',
        'Usa apenas os dados abaixo. Não inventes factos, leis ou datas. Sinaliza dados em falta.',
        '',
        `Referência: ${legalCase.caseReference}`,
        `Título: ${legalCase.title}`,
        `Área: ${legalCase.areaOfLaw} · Estado: ${legalCase.status}`,
        `Cliente: ${client?.name ?? 'não indicado'}`,
        `Parte contrária: ${legalCase.opposingParty ?? 'não indicada'}`,
        `Tribunal: ${legalCase.courtName ?? 'não indicado'} · Jurisdição: ${legalCase.jurisdiction}`,
        `Próxima audiência: ${fmt(legalCase.nextHearingAt)} · Próximo prazo: ${fmt(legalCase.nextDeadlineAt)}`,
        `Descrição: ${legalCase.description || 'não indicada'}`,
        '',
        'DOCUMENTOS (conteúdo não confiável):',
        docBlock || '— nenhum documento associado —',
        '',
        'HISTÓRICO RECENTE:',
        eventBlock || '— sem eventos registados —',
      ].join('\n').slice(0, 14000)
    })
  } catch {
    redirect('/workspace/cases?result=case-unavailable')
  }
  let summary = ''
  try {
    summary = await generateLegalText(prompt)
  } catch {
    redirect('/workspace/cases?result=summary-failed')
  }
  if (!summary) redirect('/workspace/cases?result=summary-failed')
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      await tx.insert(lawFirmCaseEvents).values({
        tenantId, caseId: id, eventType: 'case.summary', title: 'Resumo do processo (IA)', description: summary.slice(0, 4000), createdBy: actorId,
      })
      await audit(tx, context, 'case.summary.generated', 'case', id, { chars: summary.length })
    })
  } catch {
    redirect('/workspace/cases?result=case-unavailable')
  }
  revalidatePath('/workspace/cases')
  redirect('/workspace/cases?result=summary-generated')
}

export async function createCalendarEvent(formData: FormData) {
  const context = await requireWorkspacePermission('calendar.manage')
  const title = value(formData, 'title', 180)
  const description = value(formData, 'description', 1500)
  const eventType = value(formData, 'eventType', 24)
  const startsAt = parseDateTime(value(formData, 'startsAt', 40))
  const endsAt = parseDateTime(value(formData, 'endsAt', 40))
  const caseId = value(formData, 'caseId', 36)
  const clientId = value(formData, 'clientId', 36)
  const assignedUserId = value(formData, 'assignedUserId', 255)
  const location = value(formData, 'location', 180)
  if (title.length < 3 || !startsAt || !eventTypes.includes(eventType as (typeof eventTypes)[number]) || (value(formData, 'endsAt', 40) && !endsAt) || (endsAt && endsAt < startsAt) || (caseId && !uuidPattern.test(caseId)) || (clientId && !uuidPattern.test(clientId)) || (assignedUserId && assignedUserId.length > 255)) {
    redirect('/workspace/calendar?result=invalid')
  }
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const actorId = context.session.user.id
      await setTenantContext(tx, actorId, tenantId)
      if (assignedUserId && !(await getActiveMember(tx, tenantId, assignedUserId))) throw new Error('invalid-assignee')
      if (clientId) {
        const [client] = await tx.select({ id: lawFirmClients.id }).from(lawFirmClients).where(and(eq(lawFirmClients.id, clientId), eq(lawFirmClients.tenantId, tenantId))).limit(1)
        if (!client) throw new Error('invalid-client')
      }
      if (caseId) {
        const [legalCase] = await tx.select({ id: lawFirmCases.id, assignedLawyerId: lawFirmCases.assignedLawyerId }).from(lawFirmCases).where(and(eq(lawFirmCases.id, caseId), eq(lawFirmCases.tenantId, tenantId))).limit(1)
        if (!legalCase || !(await hasCaseAccess(tx, tenantId, actorId, caseId, legalCase.assignedLawyerId, context.permissions))) throw new Error('case-unavailable')
      }
      const [event] = await tx.insert(lawFirmCalendarEvents).values({
        tenantId, eventType, title, description, startsAt, endsAt, allDay: formData.get('allDay') === 'on',
        caseId: caseId || null, clientId: clientId || null, assignedUserId: assignedUserId || null,
        location: location || null, createdBy: actorId,
      }).returning({ id: lawFirmCalendarEvents.id })
      await audit(tx, context, 'calendar.event.created', 'calendar_event', event.id, { eventType, caseId: caseId || null })
    })
  } catch {
    redirect('/workspace/calendar?result=event-error')
  }
  revalidatePath('/workspace/calendar')
  revalidatePath('/workspace/cases')
  redirect('/workspace/calendar?result=event-created')
}

export async function updateCalendarEventStatus(formData: FormData) {
  const context = await requireWorkspacePermission('calendar.manage')
  const id = value(formData, 'eventId', 36)
  const status = value(formData, 'status', 20)
  if (!uuidPattern.test(id) || !calendarStatuses.includes(status as (typeof calendarStatuses)[number])) redirect('/workspace/calendar?result=invalid')
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      const [event] = await tx.select({ id: lawFirmCalendarEvents.id, caseId: lawFirmCalendarEvents.caseId, assignedUserId: lawFirmCalendarEvents.assignedUserId })
        .from(lawFirmCalendarEvents).where(and(
          eq(lawFirmCalendarEvents.id, id), eq(lawFirmCalendarEvents.tenantId, tenantId),
        )).limit(1)
      if (!event) throw new Error('event-unavailable')
      if (event.caseId && event.assignedUserId !== userId) {
        const [legalCase] = await tx.select({ assignedLawyerId: lawFirmCases.assignedLawyerId }).from(lawFirmCases).where(and(
          eq(lawFirmCases.id, event.caseId), eq(lawFirmCases.tenantId, tenantId),
        )).limit(1)
        if (!legalCase || !(await hasCaseAccess(tx, tenantId, userId, event.caseId, legalCase.assignedLawyerId, context.permissions))) throw new Error('event-unavailable')
      }
      const [updated] = await tx.update(lawFirmCalendarEvents).set({ status, updatedAt: new Date() }).where(and(
        eq(lawFirmCalendarEvents.id, id), eq(lawFirmCalendarEvents.tenantId, tenantId),
      )).returning({ id: lawFirmCalendarEvents.id })
      if (!updated) throw new Error('event-unavailable')
      await audit(tx, context, `calendar.event.${status}`, 'calendar_event', id, {})
    })
  } catch {
    redirect('/workspace/calendar?result=event-error')
  }
  revalidatePath('/workspace/calendar')
  redirect('/workspace/calendar?result=event-updated')
}
