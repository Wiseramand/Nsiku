import { NextRequest, NextResponse } from 'next/server'

/**
 * Proxy NSIKU — separação de rotas por perfil
 *
 * Zonas:
 *   /platform-admin/*  → requer sessão; verificação de admin no server component
 *   /workspace/*       → requer sessão; verificação de membro no server component
 *   /sign-in /sign-up  → redireciona para destino se já autenticado
 *   /* resto           → público (site, contratar, api)
 *
 * Segurança:
 *   - O proxy não consulta a BD (stateless, rápido)
 *   - A verificação real de permissões é feita nos server components
 *   - Protege contra open redirect no parâmetro ?next=
 *   - Rejeita ?next= para origens externas
 */

const SESSION_COOKIE = 'better-auth.session_token'
const SECURE_SESSION_COOKIE = '__Secure-better-auth.session_token'

/** Rotas internas permitidas para redireccionamento após login */
const SAFE_NEXT_PREFIXES = ['/workspace', '/platform-admin']

function hasSession(request: NextRequest): boolean {
  return (
    request.cookies.has(SESSION_COOKIE) ||
    request.cookies.has(SECURE_SESSION_COOKIE)
  )
}

/**
 * Valida que o parâmetro `next` é uma rota interna segura.
 * Rejeita qualquer URL com protocolo, host ou duplo slash (open redirect).
 */
function safeNextPath(next: string | null): string | null {
  if (!next) return null
  // Rejeitar qualquer coisa que não comece com /
  if (!next.startsWith('/')) return null
  // Rejeitar protocol-relative URLs: //evil.com
  if (next.startsWith('//')) return null
  // Rejeitar com caracteres que sugiram saída de host
  if (/[?#@]/.test(next.split('/').slice(0, 2).join('/'))) return null
  // Apenas aceitar prefixos internos conhecidos
  if (!SAFE_NEXT_PREFIXES.some(p => next.startsWith(p))) return null
  return next
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const authenticated = hasSession(request)

  // ── Rotas protegidas ────────────────────────────────────────────────────────
  if (pathname.startsWith('/platform-admin') || pathname.startsWith('/workspace')) {
    if (!authenticated) {
      const signIn = new URL('/sign-in', request.url)
      // Preserva o destino apenas se for uma rota interna segura
      if (SAFE_NEXT_PREFIXES.some(p => pathname.startsWith(p))) {
        signIn.searchParams.set('next', pathname)
      }
      return NextResponse.redirect(signIn)
    }
    return NextResponse.next()
  }

  // ── Páginas de autenticação ─────────────────────────────────────────────────
  if (pathname === '/sign-in' || pathname === '/sign-up') {
    if (authenticated) {
      const rawNext = request.nextUrl.searchParams.get('next')
      const next = safeNextPath(rawNext)
      if (next) {
        return NextResponse.redirect(new URL(next, request.url))
      }
      // Sem next válido: redireciona para workspace por defeito
      // (o workspace redireciona para platform-admin se for admin)
      return NextResponse.redirect(new URL('/workspace', request.url))
    }
    return NextResponse.next()
  }

  // ── Público ─────────────────────────────────────────────────────────────────
  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|map)).*)',
  ],
}
