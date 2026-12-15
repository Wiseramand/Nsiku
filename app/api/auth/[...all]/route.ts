import { auth } from '@/lib/auth'
import { toNextJsHandler } from 'better-auth/next-js'
import { NextRequest, NextResponse } from 'next/server'
import {
  getClientIp,
  extractEmailFromBody,
  checkLoginRateLimit,
  checkSignupRateLimit,
  resetLoginRateLimit,
  resetSignupRateLimit,
} from '@/lib/auth-middleware'

const handlers = toNextJsHandler(auth)

export const GET = handlers.GET

/**
 * Better Auth não aplica rate limiting nativamente. Este wrapper impõe o
 * limite distribuído (IP + email, backoff exponencial) antes de delegar
 * sign-in/sign-up por email ao handler do Better Auth.
 */
export async function POST(request: NextRequest) {
  const path = request.nextUrl.pathname
  const isSignIn = path.endsWith('/sign-in/email')
  const isSignUp = path.endsWith('/sign-up/email')
  if (!isSignIn && !isSignUp) return handlers.POST(request)

  const ip = await getClientIp()
  const body = await request.clone().json().catch(() => null)
  const email = extractEmailFromBody(body) ?? ''

  const check = isSignIn
    ? await checkLoginRateLimit(ip, email)
    : await checkSignupRateLimit(ip, email)

  if (!check.allowed) {
    return NextResponse.json(
      { message: check.reason ?? 'Too many attempts', retryAfterMs: check.retryAfterMs },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((check.retryAfterMs ?? 1000) / 1000)) },
      },
    )
  }

  const response = await handlers.POST(request)
  if (response.ok) {
    if (isSignIn) await resetLoginRateLimit(ip, email)
    else await resetSignupRateLimit(ip, email)
  }
  return response
}
