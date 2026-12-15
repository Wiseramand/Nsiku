import 'server-only'

import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmNotifications, lawFirmTaskComments, lawFirmTasks } from '@/lib/db/schema'

export async function getUnreadNotificationsCount(tenantId: string, userId: string) {
  const [result] = await db
    .select({ count: sql<number>`cast(count(*) as int)` })
    .from(lawFirmNotifications)
    .where(and(
      eq(lawFirmNotifications.tenantId, tenantId),
      eq(lawFirmNotifications.userId, userId),
      isNull(lawFirmNotifications.readAt),
    ))

  return result?.count ?? 0
}

export async function getUnreadNotifications(tenantId: string, userId: string, limit: number = 10) {
  return db
    .select({
      id: lawFirmNotifications.id,
      title: lawFirmNotifications.title,
      body: lawFirmNotifications.body,
      notificationType: lawFirmNotifications.notificationType,
      taskId: lawFirmNotifications.taskId,
      createdAt: lawFirmNotifications.createdAt,
    })
    .from(lawFirmNotifications)
    .where(and(
      eq(lawFirmNotifications.tenantId, tenantId),
      eq(lawFirmNotifications.userId, userId),
      isNull(lawFirmNotifications.readAt),
    ))
    .orderBy(sql`${lawFirmNotifications.createdAt} DESC`)
    .limit(limit)
}

export async function markNotificationAsRead(notificationId: string) {
  return db
    .update(lawFirmNotifications)
    .set({ readAt: new Date() })
    .where(eq(lawFirmNotifications.id, notificationId))
}

export async function markAllNotificationsAsRead(tenantId: string, userId: string) {
  return db
    .update(lawFirmNotifications)
    .set({ readAt: new Date() })
    .where(and(
      eq(lawFirmNotifications.tenantId, tenantId),
      eq(lawFirmNotifications.userId, userId),
      isNull(lawFirmNotifications.readAt),
    ))
}
