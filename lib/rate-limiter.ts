/**
 * Rate limiter with exponential backoff for authentication endpoints.
 *
 * Storage is pluggable:
 * - MemoryStore: unit tests and single-process development only.
 * - PostgresStore: production — shared across all serverless instances,
 *   atomic per-key via SELECT ... FOR UPDATE.
 */

export interface RateLimitEntry {
  attempts: number
  firstAttemptTime: number
  lastAttemptTime: number
  backoffMultiplier: number
  blocked: boolean
  blockedUntil?: number
}

interface RateLimitConfig {
  maxAttempts: number
  windowMs: number
  backoffMs: number
  backoffMultiplier: number
  maxBackoffMs: number
}

const DEFAULT_CONFIG: RateLimitConfig = {
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
  backoffMs: 1000,
  backoffMultiplier: 2,
  maxBackoffMs: 15 * 60 * 1000,
}

export interface RateLimitStore {
  /** Atomic read-modify-write for a key. Returning null deletes the entry. */
  update(key: string, fn: (entry: RateLimitEntry | null) => RateLimitEntry | null): Promise<void>
  get(key: string): Promise<RateLimitEntry | null>
  delete(key: string): Promise<void>
  clear(): Promise<void>
}

export class MemoryStore implements RateLimitStore {
  private store = new Map<string, RateLimitEntry>()

  async update(key: string, fn: (entry: RateLimitEntry | null) => RateLimitEntry | null) {
    const next = fn(this.store.get(key) ?? null)
    if (next === null) this.store.delete(key)
    else this.store.set(key, next)
  }

  async get(key: string) {
    return this.store.get(key) ?? null
  }

  async delete(key: string) {
    this.store.delete(key)
  }

  async clear() {
    this.store.clear()
  }
}

import type { SQL } from 'drizzle-orm'

export interface SqlExecutor {
  transaction: <T>(fn: (tx: SqlExecutor) => Promise<T>) => Promise<T>
  execute: (query: SQL) => Promise<unknown>
}

/**
 * Postgres-backed store. `db` is a drizzle instance (injected to keep this
 * module importable without a database connection, e.g. in unit tests).
 * `sql` is drizzle-orm's sql tag, also injected.
 */
export class PostgresStore implements RateLimitStore {
  constructor(
    private db: SqlExecutor,
    private sql: (strings: TemplateStringsArray, ...values: unknown[]) => SQL,
  ) {}

  private rows(res: unknown): Record<string, unknown>[] {
    const r = res as { rows?: Record<string, unknown>[] } | Record<string, unknown>[]
    return Array.isArray(r) ? r : (r.rows ?? [])
  }

  async update(key: string, fn: (entry: RateLimitEntry | null) => RateLimitEntry | null) {
    await this.db.transaction(async (tx) => {
      const res = await tx.execute(
        this.sql`SELECT * FROM auth_rate_limits WHERE key = ${key} FOR UPDATE`,
      )
      const row = this.rows(res)[0]
      const entry: RateLimitEntry | null = row
        ? {
            attempts: Number(row.attempts),
            firstAttemptTime: Number(row.first_attempt_at),
            lastAttemptTime: Number(row.last_attempt_at),
            backoffMultiplier: Number(row.backoff_multiplier),
            blocked: Boolean(row.blocked),
            blockedUntil: row.blocked_until == null ? undefined : Number(row.blocked_until),
          }
        : null
      const next = fn(entry)
      if (next === null) {
        await tx.execute(this.sql`DELETE FROM auth_rate_limits WHERE key = ${key}`)
        return
      }
      await tx.execute(this.sql`
        INSERT INTO auth_rate_limits
          (key, attempts, first_attempt_at, last_attempt_at, backoff_multiplier, blocked, blocked_until)
        VALUES
          (${key}, ${next.attempts}, ${next.firstAttemptTime}, ${next.lastAttemptTime},
           ${next.backoffMultiplier}, ${next.blocked}, ${next.blockedUntil ?? null})
        ON CONFLICT (key) DO UPDATE SET
          attempts = EXCLUDED.attempts,
          first_attempt_at = EXCLUDED.first_attempt_at,
          last_attempt_at = EXCLUDED.last_attempt_at,
          backoff_multiplier = EXCLUDED.backoff_multiplier,
          blocked = EXCLUDED.blocked,
          blocked_until = EXCLUDED.blocked_until
      `)
      // Opportunistic cleanup of long-expired rows (~1% of writes).
      if (Math.random() < 0.01) {
        const cutoff = Date.now() - 60 * 60 * 1000
        await tx.execute(
          this.sql`DELETE FROM auth_rate_limits WHERE last_attempt_at < ${cutoff} AND (blocked_until IS NULL OR blocked_until < ${cutoff})`,
        )
      }
    })
  }

  async get(key: string) {
    const res = await this.db.execute(
      this.sql`SELECT * FROM auth_rate_limits WHERE key = ${key}`,
    )
    const row = this.rows(res)[0]
    if (!row) return null
    return {
      attempts: Number(row.attempts),
      firstAttemptTime: Number(row.first_attempt_at),
      lastAttemptTime: Number(row.last_attempt_at),
      backoffMultiplier: Number(row.backoff_multiplier),
      blocked: Boolean(row.blocked),
      blockedUntil: row.blocked_until == null ? undefined : Number(row.blocked_until),
    }
  }

  async delete(key: string) {
    await this.db.execute(this.sql`DELETE FROM auth_rate_limits WHERE key = ${key}`)
  }

  async clear() {
    await this.db.execute(this.sql`DELETE FROM auth_rate_limits`)
  }
}

export class RateLimiter {
  private config: RateLimitConfig

  constructor(
    private store: RateLimitStore,
    config: Partial<RateLimitConfig> = {},
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  async check(identifier: string): Promise<{ allowed: boolean; retryAfterMs?: number }> {
    let result: { allowed: boolean; retryAfterMs?: number } = { allowed: true }
    await this.store.update(identifier, (entry) => {
      const now = Date.now()

      if (!entry || now - entry.firstAttemptTime > this.config.windowMs) {
        result = { allowed: true }
        return {
          attempts: 1,
          firstAttemptTime: now,
          lastAttemptTime: now,
          backoffMultiplier: 1,
          blocked: false,
        }
      }

      if (entry.blocked && entry.blockedUntil) {
        if (now < entry.blockedUntil) {
          result = { allowed: false, retryAfterMs: entry.blockedUntil - now }
          return entry
        }
        entry.blocked = false
        entry.blockedUntil = undefined
      }

      entry.attempts += 1
      entry.lastAttemptTime = now

      if (entry.attempts > this.config.maxAttempts) {
        const backoffDuration = Math.min(
          this.config.backoffMs *
            Math.pow(this.config.backoffMultiplier, entry.attempts - this.config.maxAttempts),
          this.config.maxBackoffMs,
        )
        entry.blocked = true
        entry.blockedUntil = now + backoffDuration
        entry.backoffMultiplier = Math.min(entry.backoffMultiplier + 1, 5)
        result = { allowed: false, retryAfterMs: backoffDuration }
      } else {
        result = { allowed: true }
      }
      return entry
    })
    return result
  }

  async reset(identifier: string): Promise<void> {
    await this.store.delete(identifier)
  }

  async getState(identifier: string): Promise<RateLimitEntry | null> {
    return this.store.get(identifier)
  }

  async clear(): Promise<void> {
    await this.store.clear()
  }
}

export const LIMITER_CONFIGS = {
  login: { maxAttempts: 5, windowMs: 15 * 60 * 1000, backoffMs: 2000 },
  signup: { maxAttempts: 10, windowMs: 60 * 60 * 1000, backoffMs: 5000 },
  passwordRecovery: { maxAttempts: 3, windowMs: 60 * 60 * 1000, backoffMs: 5000 },
} as const

export function createAuthLimiters(store: RateLimitStore) {
  return {
    loginLimiter: new RateLimiter(store, LIMITER_CONFIGS.login),
    signupLimiter: new RateLimiter(store, LIMITER_CONFIGS.signup),
    passwordRecoveryLimiter: new RateLimiter(store, LIMITER_CONFIGS.passwordRecovery),
  }
}
