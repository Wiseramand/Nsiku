'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuSupportMessages, nsikuSupportTickets } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

function field(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function createSupportTicket(formData: FormData) {
  const context = await requireWorkspacePermission('dashboard.read')
  const subject = field(formData, 'subject', 160)
  const body = field(formData, 'body', 4000)
  const priority = field(formData, 'priority', 12)
  if (subject.length < 4 || body.length < 10 || !['normal', 'high'].includes(priority)) redirect('/workspace/support?result=invalid')
  await db.transaction(async (tx) => {
    const userId = context.session.user.id
    const firmId = context.workspace.tenantId
    await setTenantContext(tx, userId, firmId)
    const [ticket] = await tx.insert(nsikuSupportTickets).values({ firmId, createdBy: userId, subject, priority }).returning({ id: nsikuSupportTickets.id })
    await tx.insert(nsikuSupportMessages).values({ ticketId: ticket.id, firmId, senderId: userId, body })
  })
  revalidatePath('/workspace/support')
  redirect('/workspace/support?result=ticket-created')
}

export async function replyToSupportTicket(formData: FormData) {
  const context = await requireWorkspacePermission('dashboard.read')
  const ticketId = field(formData, 'ticketId', 36)
  const body = field(formData, 'body', 4000)
  if (!/^[0-9a-f-]{36}$/i.test(ticketId) || body.length < 2) redirect('/workspace/support?result=invalid')
  await db.transaction(async (tx) => {
    const userId = context.session.user.id
    const firmId = context.workspace.tenantId
    await setTenantContext(tx, userId, firmId)
    const canManage = context.workspace.roleCode === 'firm_admin'
    const [ticket] = await tx.select({ id: nsikuSupportTickets.id, status: nsikuSupportTickets.status })
      .from(nsikuSupportTickets).where(and(
        eq(nsikuSupportTickets.id, ticketId), eq(nsikuSupportTickets.firmId, firmId),
        canManage ? undefined : eq(nsikuSupportTickets.createdBy, userId),
      )).limit(1)
    if (!ticket || ticket.status === 'closed') throw new Error('ticket-unavailable')
    await tx.insert(nsikuSupportMessages).values({ ticketId, firmId, senderId: userId, body })
    await tx.update(nsikuSupportTickets).set({ status: 'open', updatedAt: new Date(), resolvedAt: null }).where(and(eq(nsikuSupportTickets.id, ticketId), eq(nsikuSupportTickets.firmId, firmId)))
  }).catch(() => redirect('/workspace/support?result=ticket-unavailable'))
  revalidatePath('/workspace/support')
  redirect('/workspace/support?result=reply-sent')
}
