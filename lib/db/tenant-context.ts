import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

// ---------------------------------------------------------------------------
// Error classes
// ---------------------------------------------------------------------------

export class BadRequestError extends Error {
  readonly statusCode = 400
  constructor(message: string) {
    super(message)
    this.name = 'BadRequestError'
  }
}

export class ForbiddenError extends Error {
  readonly statusCode = 403
  constructor(message: string) {
    super(message)
    this.name = 'ForbiddenError'
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TenantContext {
  ipAddress: string
  userAgent: string
}

type AuditLogOptions = {
  entityId?: string
  details?: Record<string, unknown>
  reason?: string
}

// ---------------------------------------------------------------------------
// Helpers: leitura de escalares a partir de db.execute (formato rows)
// ---------------------------------------------------------------------------

async function scalar<T>(query: ReturnType<typeof sql>): Promise<T | undefined> {
  const res = (await db.execute(query)) as unknown as { rows?: unknown[] } | unknown[]
  const rows = Array.isArray(res) ? res : (res.rows ?? [])
  const first = (rows as Record<string, unknown>[])[0]
  if (!first) return undefined
  const value = (first as { ok?: unknown; r?: unknown }).ok ?? (first as { r?: unknown }).r
  return value as T
}

// ---------------------------------------------------------------------------
// auditLog (Task 6) — INSERT via SECURITY DEFINER; fail-silent
// ---------------------------------------------------------------------------

export async function auditLog(
  tenantId: string | null,
  actorUserId: string,
  action: string,
  entityType: string,
  options?: AuditLogOptions,
): Promise<void> {
  try {
    const details = {
      ...(options?.details ?? {}),
      ...(options?.reason !== undefined ? { reason: options.reason } : {}),
    }
    if (tenantId === null) {
      console.warn('[AUDIT]', { action, actorUserId, entityType, reason: options?.reason })
      return
    }
    await db.execute(
      sql`SELECT app_insert_audit_log(
        ${tenantId}::uuid,
        ${actorUserId},
        ${action},
        ${entityType},
        ${options?.entityId ?? null}::uuid,
        ${JSON.stringify(details)}::jsonb
      ) AS ok`,
    )
  } catch {
    // Silent fail — audit errors must never surface to callers
  }
}

// ---------------------------------------------------------------------------
// UUID validation
// ---------------------------------------------------------------------------

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ---------------------------------------------------------------------------
// withTenantContextSafe (Task 5)
// ---------------------------------------------------------------------------

/**
 * Validates tenant existence, membership and active member profile through
 * SECURITY DEFINER functions (role-independent and unaffected by RLS), then
 * executes `callback` inside a transaction with the tenant context set via
 * set_config(..., true) — transaction-scoped and pooling-safe.
 *
 * Throws BadRequestError (400) for invalid input and ForbiddenError (403) for
 * authorization failures. Every failure is audited before being thrown.
 */
export async function withTenantContextSafe<T>(
  tenantId: string | null | undefined,
  actorUserId: string,
  context: TenantContext,
  callback: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  // --- Validation 1: tenantId obrigatório ---
  if (!tenantId) {
    await auditLog(null, actorUserId, 'access_denied', 'tenant', {
      reason: 'Tenant ID required',
      details: { ipAddress: context.ipAddress, userAgent: context.userAgent },
    })
    throw new BadRequestError('Tenant ID required')
  }

  // --- Validation 2: UUID válido ---
  if (!UUID_REGEX.test(tenantId)) {
    await auditLog(null, actorUserId, 'access_denied', 'tenant', {
      reason: 'Invalid tenant ID format',
      details: { tenantId, ipAddress: context.ipAddress, userAgent: context.userAgent },
    })
    throw new BadRequestError('Invalid tenant ID format')
  }

  // --- Validation 3: tenant existe (SECURITY DEFINER) ---
  const tenantExists = await scalar<boolean>(
    sql`SELECT validate_tenant_exists(${tenantId}::uuid) AS ok`,
  )
  if (tenantExists !== true) {
    await auditLog(null, actorUserId, 'access_denied', 'tenant', {
      reason: 'Tenant not found',
      details: { tenantId, ipAddress: context.ipAddress, userAgent: context.userAgent },
    })
    throw new ForbiddenError('Tenant not found')
  }

  // --- Validations 4 & 5: membership + perfil activo (SECURITY DEFINER) ---
  const membershipState = await scalar<string>(
    sql`SELECT validate_membership_active(${tenantId}::uuid, ${actorUserId}) AS r`,
  )
  if (membershipState === 'not_member') {
    await auditLog(tenantId, actorUserId, 'access_denied', 'tenant', {
      reason: 'Not a member of this workspace',
      details: { ipAddress: context.ipAddress, userAgent: context.userAgent },
    })
    throw new ForbiddenError('Not a member of this workspace')
  }
  if (membershipState !== 'member_active') {
    await auditLog(tenantId, actorUserId, 'access_denied', 'tenant', {
      reason: 'Membership is not active',
      details: {
        memberStatus: membershipState ?? 'unknown',
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
    })
    throw new ForbiddenError('Membership is not active')
  }

  // --- All validations passed: transaction with tenant context ---
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`)
    return callback(tx)
  })
}
