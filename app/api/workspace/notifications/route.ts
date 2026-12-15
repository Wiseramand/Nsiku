import { and, isNull, sql } from 'drizzle-orm'
import { eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { withTenantContextSafe, BadRequestError, ForbiddenError } from '@/lib/db/tenant-context'
import { lawFirmNotifications } from '@/lib/db/schema'

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const tenantId = searchParams.get('tenantId')
  const userId = searchParams.get('userId')

  if (!userId) {
    return Response.json({ error: 'Parâmetro userId obrigatório' }, { status: 400 })
  }

  // Utilizador só pode aceder às suas próprias notificações
  if (userId !== session.user.id) {
    return Response.json({ error: 'Acesso negado' }, { status: 403 })
  }

  const ipAddress = request.headers.get('x-forwarded-for') ?? 'unknown'
  const userAgent = request.headers.get('user-agent') ?? 'unknown'

  try {
    const result = await withTenantContextSafe(
      tenantId,
      session.user.id,
      { ipAddress, userAgent },
      async (tx) => {
        const [countRow] = await tx
          .select({ count: sql<number>`cast(count(*) as int)` })
          .from(lawFirmNotifications)
          .where(
            and(
              eq(lawFirmNotifications.tenantId, tenantId!),
              eq(lawFirmNotifications.userId, userId),
              isNull(lawFirmNotifications.readAt),
            ),
          )

        const notifications = await tx
          .select({
            id: lawFirmNotifications.id,
            title: lawFirmNotifications.title,
            body: lawFirmNotifications.body,
            notificationType: lawFirmNotifications.notificationType,
            taskId: lawFirmNotifications.taskId,
            createdAt: lawFirmNotifications.createdAt,
          })
          .from(lawFirmNotifications)
          .where(
            and(
              eq(lawFirmNotifications.tenantId, tenantId!),
              eq(lawFirmNotifications.userId, userId),
              isNull(lawFirmNotifications.readAt),
            ),
          )
          .orderBy(sql`${lawFirmNotifications.createdAt} DESC`)
          .limit(10)

        return {
          unreadCount: countRow?.count ?? 0,
          notifications: notifications.map((n) => ({
            ...n,
            createdAt: n.createdAt.toISOString(),
          })),
        }
      },
    )

    return Response.json(result)
  } catch (err) {
    if (err instanceof ForbiddenError) return Response.json({ error: err.message }, { status: 403 })
    if (err instanceof BadRequestError) return Response.json({ error: err.message }, { status: 400 })
    console.error('Erro ao buscar notificações:', err)
    return Response.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}
