'use server'

import { randomUUID } from 'crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, desc, eq, sql } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmClientMessages,
  lawFirmClientPortalAccess,
  lawFirmClientPortalInvites,
  lawFirmClients,
  lawFirmDocuments,
} from '@/lib/db/schema'
import { notifyUsers, setTenantContext } from '@/lib/tasks'
import { getFirmClientRecipients } from '@/lib/portal'
import { getFirmBilling } from '@/lib/subscription'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function readValue(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function createClientPortalInvite(formData: FormData) {
  const context = await requireWorkspacePermission('clients.manage')
  const clientId = readValue(formData, 'clientId', 36)
  if (!uuidPattern.test(clientId)) redirect('/workspace/portal?result=invalid')

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      const [client] = await tx.select({ id: lawFirmClients.id, email: lawFirmClients.email })
        .from(lawFirmClients)
        .where(and(eq(lawFirmClients.id, clientId), eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active')))
        .limit(1)
      if (!client?.email) throw new Error('client-email-required')

      await tx.update(lawFirmClientPortalInvites)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(and(
          eq(lawFirmClientPortalInvites.tenantId, tenantId),
          eq(lawFirmClientPortalInvites.clientId, clientId),
          eq(lawFirmClientPortalInvites.status, 'pending'),
          sql`${lawFirmClientPortalInvites.expiresAt} <= now()`,
        ))
      const [pending] = await tx.select({ id: lawFirmClientPortalInvites.id })
        .from(lawFirmClientPortalInvites)
        .where(and(
          eq(lawFirmClientPortalInvites.tenantId, tenantId),
          eq(lawFirmClientPortalInvites.clientId, clientId),
          eq(lawFirmClientPortalInvites.status, 'pending'),
          sql`${lawFirmClientPortalInvites.expiresAt} > now()`,
        ))
        .limit(1)
      if (!pending) {
        await tx.insert(lawFirmClientPortalInvites).values({
          tenantId,
          clientId,
          token: randomUUID(),
          createdBy: userId,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        })
        await tx.insert(lawFirmAuditLogs).values({
          tenantId, actorUserId: userId, action: 'client.portal.invite.created', entityType: 'client', entityId: clientId, details: {},
        })
      }
    })
  } catch {
    redirect('/workspace/portal?result=invite-error')
  }
  revalidatePath('/workspace/portal')
  redirect('/workspace/portal?result=invite-created')
}

export async function revokeClientPortalInvite(formData: FormData) {
  const context = await requireWorkspacePermission('clients.manage')
  const inviteId = readValue(formData, 'inviteId', 36)
  if (!uuidPattern.test(inviteId)) redirect('/workspace/portal?result=invalid')
  await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    const userId = context.session.user.id
    await setTenantContext(tx, userId, tenantId)
    const [revoked] = await tx.update(lawFirmClientPortalInvites)
      .set({ status: 'revoked', updatedAt: new Date() })
      .where(and(
        eq(lawFirmClientPortalInvites.id, inviteId),
        eq(lawFirmClientPortalInvites.tenantId, tenantId),
        eq(lawFirmClientPortalInvites.status, 'pending'),
      ))
      .returning({ clientId: lawFirmClientPortalInvites.clientId })
    if (revoked) await tx.insert(lawFirmAuditLogs).values({
      tenantId, actorUserId: userId, action: 'client.portal.invite.revoked', entityType: 'client', entityId: revoked.clientId, details: {},
    })
  })
  revalidatePath('/workspace/portal')
  redirect('/workspace/portal?result=invite-revoked')
}

export async function revokeClientPortalAccess(formData: FormData) {
  const context = await requireWorkspacePermission('clients.manage')
  const accessId = readValue(formData, 'accessId', 36)
  if (!uuidPattern.test(accessId)) redirect('/workspace/portal?result=invalid')
  await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    const userId = context.session.user.id
    await setTenantContext(tx, userId, tenantId)
    const [access] = await tx.update(lawFirmClientPortalAccess).set({ status: 'disabled' })
      .where(and(eq(lawFirmClientPortalAccess.id, accessId), eq(lawFirmClientPortalAccess.tenantId, tenantId)))
      .returning({ clientId: lawFirmClientPortalAccess.clientId })
    if (access) await tx.insert(lawFirmAuditLogs).values({
      tenantId, actorUserId: userId, action: 'client.portal.access.revoked', entityType: 'client', entityId: access.clientId, details: {},
    })
  })
  revalidatePath('/workspace/portal')
  revalidatePath('/portal')
  redirect('/workspace/portal?result=access-revoked')
}

export async function setPortalDocumentSharing(formData: FormData) {
  const context = await requireWorkspacePermission('documents.manage')
  const documentId = readValue(formData, 'documentId', 36)
  const nextState = readValue(formData, 'nextState', 8) === 'share'
  if (!uuidPattern.test(documentId)) redirect('/workspace/portal?result=invalid')
  await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    const userId = context.session.user.id
    await setTenantContext(tx, userId, tenantId)
    const [document] = await tx.update(lawFirmDocuments).set({ portalShared: nextState, updatedAt: new Date() })
      .where(and(
        eq(lawFirmDocuments.id, documentId),
        eq(lawFirmDocuments.tenantId, tenantId),
        eq(lawFirmDocuments.isPrivate, false),
      )).returning({ id: lawFirmDocuments.id, clientId: lawFirmDocuments.clientId })
    if (!document || !document.clientId) throw new Error('document-not-shareable')
    await tx.insert(lawFirmAuditLogs).values({
      tenantId, actorUserId: userId, action: nextState ? 'client.portal.document.shared' : 'client.portal.document.unshared',
      entityType: 'document', entityId: document.id, details: { clientId: document.clientId },
    })
  })
  revalidatePath('/workspace/portal')
  revalidatePath('/portal')
  redirect('/workspace/portal?result=document-updated')
}

export async function sendFirmPortalMessage(formData: FormData) {
  const context = await requireWorkspacePermission('clients.manage')
  const clientId = readValue(formData, 'clientId', 36)
  const body = readValue(formData, 'body', 5000)
  if (!uuidPattern.test(clientId) || body.length < 1) redirect('/workspace/portal?result=invalid')
  await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    const userId = context.session.user.id
    await setTenantContext(tx, userId, tenantId)
    const [access] = await tx.select({ id: lawFirmClientPortalAccess.id })
      .from(lawFirmClientPortalAccess)
      .where(and(
        eq(lawFirmClientPortalAccess.tenantId, tenantId),
        eq(lawFirmClientPortalAccess.clientId, clientId),
        eq(lawFirmClientPortalAccess.status, 'active'),
      )).limit(1)
    if (!access) throw new Error('portal-access-required')
    await tx.insert(lawFirmClientMessages).values({ tenantId, clientId, senderUserId: userId, senderType: 'firm', body })
    await tx.insert(lawFirmAuditLogs).values({ tenantId, actorUserId: userId, action: 'client.portal.message.sent', entityType: 'client', entityId: clientId, details: { senderType: 'firm' } })
  })
  revalidatePath('/workspace/portal')
  revalidatePath('/portal')
  redirect('/workspace/portal?result=message-sent')
}

export async function sendClientPortalMessage(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/portal/entrar')
  const body = readValue(formData, 'body', 5000)
  if (!body) redirect('/portal?result=invalid')
  const access = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
    const [portalAccess] = await tx.select({ tenantId: lawFirmClientPortalAccess.tenantId, clientId: lawFirmClientPortalAccess.clientId })
      .from(lawFirmClientPortalAccess)
      .where(and(eq(lawFirmClientPortalAccess.userId, session.user.id), eq(lawFirmClientPortalAccess.status, 'active')))
      .orderBy(desc(lawFirmClientPortalAccess.createdAt)).limit(1)
    if (!portalAccess) return null
    await setTenantContext(tx, session.user.id, portalAccess.tenantId)
    const billing = await getFirmBilling(portalAccess.tenantId)
    if (billing.suspended || !billing.modules.includes('portal')) return null
    await tx.insert(lawFirmClientMessages).values({
      tenantId: portalAccess.tenantId, clientId: portalAccess.clientId, senderUserId: session.user.id, senderType: 'client', body,
    })
    const [client] = await tx.select({ name: lawFirmClients.fullName })
      .from(lawFirmClients)
      .where(and(eq(lawFirmClients.id, portalAccess.clientId), eq(lawFirmClients.tenantId, portalAccess.tenantId)))
      .limit(1)
    const recipients = await getFirmClientRecipients(tx, portalAccess.tenantId, portalAccess.clientId)
    await notifyUsers(tx, {
      tenantId: portalAccess.tenantId,
      taskId: null,
      userIds: recipients,
      type: 'client.message',
      title: `Nova mensagem de ${client?.name ?? 'um cliente'}`,
      body: body.length > 140 ? `${body.slice(0, 140)}…` : body,
    })
    return portalAccess
  })
  if (!access) redirect('/portal')
  revalidatePath('/portal')
  revalidatePath('/workspace/portal')
  redirect('/portal?result=message-sent')
}

export async function requestClientMeeting(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/portal/entrar')
  const subject = readValue(formData, 'subject', 120)
  const note = readValue(formData, 'note', 500)
  const preferredRaw = readValue(formData, 'preferredAt', 32)
  if (!subject) redirect('/portal?result=invalid')
  const preferred = preferredRaw ? new Date(preferredRaw) : null
  if (preferred && Number.isNaN(preferred.getTime())) redirect('/portal?result=invalid')
  const preferredLabel = preferred
    ? new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(preferred)
    : null
  const access = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
    const [portalAccess] = await tx.select({ tenantId: lawFirmClientPortalAccess.tenantId, clientId: lawFirmClientPortalAccess.clientId })
      .from(lawFirmClientPortalAccess)
      .where(and(eq(lawFirmClientPortalAccess.userId, session.user.id), eq(lawFirmClientPortalAccess.status, 'active')))
      .orderBy(desc(lawFirmClientPortalAccess.createdAt)).limit(1)
    if (!portalAccess) return null
    await setTenantContext(tx, session.user.id, portalAccess.tenantId)
    const billing = await getFirmBilling(portalAccess.tenantId)
    if (billing.suspended || !billing.modules.includes('portal')) return null
    const messageBody = `Pedido de reunião — ${subject}${preferredLabel ? ` · preferência ${preferredLabel}` : ''}${note ? `\n${note}` : ''}`
    await tx.insert(lawFirmClientMessages).values({
      tenantId: portalAccess.tenantId, clientId: portalAccess.clientId, senderUserId: session.user.id, senderType: 'client', body: messageBody,
    })
    const [client] = await tx.select({ name: lawFirmClients.fullName })
      .from(lawFirmClients)
      .where(and(eq(lawFirmClients.id, portalAccess.clientId), eq(lawFirmClients.tenantId, portalAccess.tenantId)))
      .limit(1)
    const recipients = await getFirmClientRecipients(tx, portalAccess.tenantId, portalAccess.clientId)
    await notifyUsers(tx, {
      tenantId: portalAccess.tenantId,
      taskId: null,
      userIds: recipients,
      type: 'client.meeting',
      title: `Pedido de reunião de ${client?.name ?? 'um cliente'}`,
      body: `${subject}${preferredLabel ? ` · preferência ${preferredLabel}` : ''}`,
    })
    await tx.insert(lawFirmAuditLogs).values({
      tenantId: portalAccess.tenantId, actorUserId: session.user.id, action: 'client.portal.meeting.requested', entityType: 'client', entityId: portalAccess.clientId, details: { subject, preferredAt: preferred?.toISOString() ?? null },
    })
    return portalAccess
  })
  if (!access) redirect('/portal')
  revalidatePath('/portal')
  revalidatePath('/workspace/portal')
  revalidatePath('/workspace/notifications')
  redirect('/portal?result=meeting-requested')
}
