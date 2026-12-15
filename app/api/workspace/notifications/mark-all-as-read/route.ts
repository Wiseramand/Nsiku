import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { markAllNotificationsAsRead } from '@/lib/notifications'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401 })
  }

  try {
    const { tenantId, userId } = await request.json()

    if (!tenantId || !userId) {
      return new Response(JSON.stringify({ error: 'Parâmetros obrigatórios faltam' }), {
        status: 400,
      })
    }

    // Validar que o utilizador só pode marcar as suas próprias notificações
    if (userId !== session.user.id) {
      return new Response(JSON.stringify({ error: 'Acesso negado' }), { status: 403 })
    }

    await markAllNotificationsAsRead(tenantId, userId)

    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Erro ao marcar todas como lidas:', error)
    return new Response(JSON.stringify({ error: 'Erro interno do servidor' }), { status: 500 })
  }
}
