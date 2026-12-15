import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { withTenantContextSafe, BadRequestError, ForbiddenError } from '@/lib/db/tenant-context'
import { lawFirmNotifications } from '@/lib/db/schema'
import { markNotificationAsRead } from '@/lib/notifications'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ notificationId: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const { notificationId } = await params
  const tenantId = new URL(request.url).searchParams.get('tenantId')
  const ipAddress = request.headers.get('x-forwarded-for') ?? 'unknown'
  const userAgent = request.headers.get('user-agent') ?? 'unknown'

  try {
    const notification = await withTenantContextSafe(
      tenantId,
      session.user.id,
      { ipAddress, userAgent },
      async (tx) => {
        const rows = await tx
          .select()
          .from(lawFirmNotifications)
          .where(
            and(
              eq(lawFirmNotifications.id, notificationId),
              eq(lawFirmNotifications.tenantId, tenantId!),
            ),
          )
          .limit(1)
        return rows[0] ?? null
      },
    )

    if (!notification) return Response.json({ error: 'Not found' }, { status: 404 })
    return Response.json({ data: notification })
  } catch (err) {
    if (err instanceof ForbiddenError) return Response.json({ error: err.message }, { status: 403 })
    if (err instanceof BadRequestError) return Response.json({ error: err.message }, { status: 400 })
    console.error('Erro ao buscar notificação:', err)
    return Response.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ notificationId: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401 })
  }

  try {
    const { notificationId } = await params

    await markNotificationAsRead(notificationId)

    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Erro ao marcar notificação como lida:', error)
    return new Response(JSON.stringify({ error: 'Erro interno do servidor' }), { status: 500 })
  }
}
