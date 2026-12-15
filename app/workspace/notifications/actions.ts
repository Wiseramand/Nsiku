'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmNotifications } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const notificationsPath = '/workspace/notifications'

export async function markAllNotificationsRead() {
  const context = await requireWorkspacePermission('dashboard.read')
  await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    await tx
      .update(lawFirmNotifications)
      .set({ readAt: new Date() })
      .where(and(
        eq(lawFirmNotifications.tenantId, context.workspace.tenantId),
        eq(lawFirmNotifications.userId, context.session.user.id),
        isNull(lawFirmNotifications.readAt),
      ))
  })
  revalidatePath(notificationsPath)
  revalidatePath('/workspace')
}

export async function deleteNotification(formData: FormData) {
  const context = await requireWorkspacePermission('dashboard.read')
  const id = String(formData.get('notificationId') ?? '').trim()
  if (!uuidPattern.test(id)) return
  await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    await tx
      .delete(lawFirmNotifications)
      .where(and(
        eq(lawFirmNotifications.id, id),
        eq(lawFirmNotifications.tenantId, context.workspace.tenantId),
        eq(lawFirmNotifications.userId, context.session.user.id),
      ))
  })
  revalidatePath(notificationsPath)
  revalidatePath('/workspace')
}