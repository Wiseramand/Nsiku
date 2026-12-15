import { NextRequest, NextResponse } from 'next/server'

/**
 * Proxy NSIKU — separação de rotas por perfil + Content-Security-Policy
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
 *   - CSP enforced com nonce por request (script-src sem unsafe-inline em produção)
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

function buildCsp(nonce: string, isDev: boolean): string {
  // Next.js propaga o nonce (header x-nonce) aos seus próprios scripts/styles.
  // 'strict-dynamic' permite scripts carregados por scripts confiáveis.
  // unsafe-eval só em dev (React usa eval para stacks de debug).
  // style-src mantém 'unsafe-inline': atributos style={} de componentes não
  // suportam nonce; o risco XSS via CSS é marginal face a scripts.
  const scriptSrc = isDev
    ? `'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval' 'unsafe-inline'`
    : `'self' 'nonce-${nonce}' 'strict-dynamic' https://va.vercel-scripts.com`
  const connectSrc = isDev
    ? `'self' ws://localhost:* wss://localhost:* https://vitals.vercel-insights.com`
    : `'self' https://vitals.vercel-insights.com`
  return [
    `default-src 'self'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'self'`,
    `object-src 'none'`,
    `script-src ${scriptSrc}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `img-src 'self' data: blob: https:`,
    `font-src 'self' data: https://fonts.gstatic.com`,
    `connect-src ${connectSrc}`,
    `worker-src 'self' blob:`,
    `manifest-src 'self'`,
  ].join('; ')
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const authenticated = hasSession(request)
  const isDev = process.env.NODE_ENV === 'development'

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)

  const passThrough = () => NextResponse.next({ request: { headers: requestHeaders } })

  let response: NextResponse

  // ── Rotas protegidas ────────────────────────────────────────────────────────
  if (pathname.startsWith('/platform-admin') || pathname.startsWith('/workspace')) {
    if (!authenticated) {
      const signIn = new URL('/sign-in', request.url)
      // Preserva o destino apenas se for uma rota interna segura
      if (SAFE_NEXT_PREFIXES.some(p => pathname.startsWith(p))) {
        signIn.searchParams.set('next', pathname)
      }
      response = NextResponse.redirect(signIn)
    } else {
      response = passThrough()
    }
  }
  // ── Páginas de autenticação ─────────────────────────────────────────────────
  else if (pathname === '/sign-in' || pathname === '/sign-up') {
    if (authenticated) {
      const rawNext = request.nextUrl.searchParams.get('next')
      const next = safeNextPath(rawNext)
      if (next) {
        response = NextResponse.redirect(new URL(next, request.url))
      } else {
        // Sem next válido: redireciona para workspace por defeito
        // (o workspace redireciona para platform-admin se for admin)
        response = NextResponse.redirect(new URL('/workspace', request.url))
      }
    } else {
      response = passThrough()
    }
  }
  // ── Público ─────────────────────────────────────────────────────────────────
  else {
    response = passThrough()
  }

  response.headers.set('Content-Security-Policy', buildCsp(nonce, isDev))
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|map)).*)',
  ],
}
