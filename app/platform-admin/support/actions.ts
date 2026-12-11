'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuSupportMessages, nsikuSupportTickets } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'

function field(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function respondToSupportTicket(formData: FormData) {
  const admin = await requirePlatformAdmin()
  const ticketId = field(formData, 'ticketId', 36)
  const body = field(formData, 'body', 4000)
  if (!/^[0-9a-f-]{36}$/i.test(ticketId) || body.length < 2) redirect('/platform-admin/support?result=invalid')
  const result = await db.transaction(async (tx) => {
    const [ticket] = await tx.select({ id: nsikuSupportTickets.id, firmId: nsikuSupportTickets.firmId }).from(nsikuSupportTickets)
      .where(eq(nsikuSupportTickets.id, ticketId)).limit(1)
    if (!ticket) return false
    await tx.insert(nsikuSupportMessages).values({ ticketId, firmId: ticket.firmId, senderId: admin.id, body, isInternal: false })
    await tx.update(nsikuSupportTickets).set({ status: 'pending', updatedAt: new Date(), resolvedAt: null }).where(and(eq(nsikuSupportTickets.id, ticketId), eq(nsikuSupportTickets.firmId, ticket.firmId)))
    return true
  })
  if (!result) redirect('/platform-admin/support?result=not-found')
  revalidatePath('/platform-admin/support')
  revalidatePath('/workspace/support')
  redirect('/platform-admin/support?result=reply-sent')
}

export async function updateSupportTicketStatus(formData: FormData) {
  const admin = await requirePlatformAdmin()
  const ticketId = field(formData, 'ticketId', 36)
  const status = field(formData, 'status', 16)
  if (!/^[0-9a-f-]{36}$/i.test(ticketId) || !['open', 'pending', 'resolved', 'closed'].includes(status)) redirect('/platform-admin/support?result=invalid')
  const updated = await db.update(nsikuSupportTickets).set({
    status,
    updatedAt: new Date(),
    resolvedAt: ['resolved', 'closed'].includes(status) ? new Date() : null,
    assignedTo: admin.id,
  }).where(eq(nsikuSupportTickets.id, ticketId)).returning({ id: nsikuSupportTickets.id })
  if (!updated.length) redirect('/platform-admin/support?result=not-found')
  revalidatePath('/platform-admin/support')
  revalidatePath('/workspace/support')
  redirect('/platform-admin/support?result=status-updated')
}
