import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { hasPlatformAdminAccess } from '@/lib/platform-admin'

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  
  if (!session?.user) {
    return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401 })
  }

  try {
    const isAdmin = await hasPlatformAdminAccess(session.user.id)
    
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: 'Acesso negado' }), { status: 403 })
    }

    return new Response(JSON.stringify({ success: true, isAdmin: true }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Erro ao verificar admin:', error)
    return new Response(JSON.stringify({ error: 'Erro interno do servidor' }), { status: 500 })
  }
}
