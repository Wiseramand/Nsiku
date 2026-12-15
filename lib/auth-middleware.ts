/**
 * Authentication middleware for security hardening.
 * Provides rate limiting, CSRF validation, and audit logging.
 */

import { headers } from 'next/headers';
import { sql } from 'drizzle-orm';
import { db } from './db';
import { createAuthLimiters, PostgresStore } from './rate-limiter';

// Distributed store: shared across all serverless instances (unlike in-memory,
// which each instance would reset independently, defeating brute-force limits).
const { loginLimiter, signupLimiter, passwordRecoveryLimiter } = createAuthLimiters(
  new PostgresStore(db, sql),
);

/**
 * Extract client IP address from request headers.
 * Respects X-Forwarded-For from proxies, falls back to direct connection.
 * Note: This function is async and should be awaited.
 */
export async function getClientIp(): Promise<string> {
  const headersList = await headers();
  const forwarded = headersList.get('x-forwarded-for');
  
  if (forwarded) {
    // X-Forwarded-For can contain multiple IPs; take the first one
    return forwarded.split(',')[0].trim();
  }
  
  return headersList.get('x-real-ip') || '0.0.0.0';
}

/**
 * Extract email from request body for rate limiting keying.
 */
export function extractEmailFromBody(body: any): string | null {
  try {
    if (typeof body === 'string') {
      const parsed = JSON.parse(body);
      return parsed.email?.toLowerCase() || null;
    }
    return body.email?.toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * Check rate limit for login attempts.
 * Uses combination of IP and email for effective blocking.
 */
export async function checkLoginRateLimit(ip: string, email: string): Promise<{
  allowed: boolean;
  retryAfterMs?: number;
  reason?: string;
}> {
  // Check IP-based limit (strict, any email)
  const ipCheck = await loginLimiter.check(`login:ip:${ip}`);
  if (!ipCheck.allowed) {
    return {
      allowed: false,
      retryAfterMs: ipCheck.retryAfterMs,
      reason: 'Too many login attempts from this IP address',
    };
  }

  // Check email-based limit (strict, any IP)
  const emailCheck = await loginLimiter.check(`login:email:${email}`);
  if (!emailCheck.allowed) {
    return {
      allowed: false,
      retryAfterMs: emailCheck.retryAfterMs,
      reason: 'Too many login attempts for this email address',
    };
  }

  return { allowed: true };
}

/**
 * Check rate limit for signup attempts.
 * More permissive than login to allow legitimate registrations.
 */
export async function checkSignupRateLimit(ip: string, email: string): Promise<{
  allowed: boolean;
  retryAfterMs?: number;
  reason?: string;
}> {
  // Check IP-based limit (more permissive)
  const ipCheck = await signupLimiter.check(`signup:ip:${ip}`);
  if (!ipCheck.allowed) {
    return {
      allowed: false,
      retryAfterMs: ipCheck.retryAfterMs,
      reason: 'Too many signup attempts from this IP address',
    };
  }

  // Check email-based limit
  const emailCheck = await signupLimiter.check(`signup:email:${email}`);
  if (!emailCheck.allowed) {
    return {
      allowed: false,
      retryAfterMs: emailCheck.retryAfterMs,
      reason: 'Too many signup attempts for this email address',
    };
  }

  return { allowed: true };
}

/**
 * Check rate limit for password recovery requests.
 */
export async function checkPasswordRecoveryRateLimit(ip: string, email: string): Promise<{
  allowed: boolean;
  retryAfterMs?: number;
  reason?: string;
}> {
  const ipCheck = await passwordRecoveryLimiter.check(`recovery:ip:${ip}`);
  if (!ipCheck.allowed) {
    return {
      allowed: false,
      retryAfterMs: ipCheck.retryAfterMs,
      reason: 'Too many password recovery requests from this IP address',
    };
  }

  const emailCheck = await passwordRecoveryLimiter.check(`recovery:email:${email}`);
  if (!emailCheck.allowed) {
    return {
      allowed: false,
      retryAfterMs: emailCheck.retryAfterMs,
      reason: 'Too many password recovery requests for this email address',
    };
  }

  return { allowed: true };
}

/**
 * Reset rate limit after successful login (allow user to login again from different device).
 */
export async function resetLoginRateLimit(ip: string, email: string): Promise<void> {
  await loginLimiter.reset(`login:ip:${ip}`);
  await loginLimiter.reset(`login:email:${email}`);
}

/**
 * Reset rate limit after successful signup.
 */
export async function resetSignupRateLimit(ip: string, email: string): Promise<void> {
  await signupLimiter.reset(`signup:ip:${ip}`);
  await signupLimiter.reset(`signup:email:${email}`);
}

/**
 * Generate CSRF token for forms.
 * In production, store token in session and validate on submission.
 */
export function generateCsrfToken(): string {
  return Buffer.from(Math.random().toString(36).substring(2)).toString('base64');
}

/**
 * Log authentication attempt for audit trail.
 * In production, store in database with structured logging.
 */
export interface AuthAuditLog {
  timestamp: Date;
  type: 'LOGIN_ATTEMPT' | 'LOGIN_SUCCESS' | 'LOGIN_FAILED' | 'SIGNUP_ATTEMPT' | 'SIGNUP_SUCCESS' | 'SIGNUP_FAILED' | 'PASSWORD_RECOVERY_REQUEST' | 'PASSWORD_RESET' | 'LOGOUT';
  email: string;
  ip: string;
  userAgent: string;
  status: 'success' | 'failed';
  reason?: string;
  userId?: string;
}

// In-memory audit log (production: use structured logging service like Loki/Grafana)
const auditLogs: AuthAuditLog[] = [];

export function logAuthAudit(log: AuthAuditLog): void {
  auditLogs.push(log);
  
  // Keep only last 10,000 entries in memory
  if (auditLogs.length > 10000) {
    auditLogs.splice(0, auditLogs.length - 10000);
  }

  // Structured JSON to stdout — collected by the hosting platform's log drain
  // in every environment (in-memory ring below is only for local debugging).
  const line = JSON.stringify({
    level: log.status === 'failed' ? 'warn' : 'info',
    channel: 'auth_audit',
    ...log,
    timestamp: log.timestamp.toISOString(),
  });
  if (log.status === 'failed') console.warn(line);
  else console.log(line);
}

export function getAuthAuditLogs(filter?: { email?: string; type?: string }): AuthAuditLog[] {
  if (!filter) return auditLogs;

  return auditLogs.filter((log) => {
    if (filter.email && log.email !== filter.email) return false;
    if (filter.type && log.type !== filter.type) return false;
    return true;
  });
}
