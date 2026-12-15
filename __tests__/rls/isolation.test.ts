/**
 * RLS multitenant isolation suite — runs against a REAL database as app_role.
 *
 * Requires DATABASE_URL (restricted app_role, no BYPASSRLS). Skipped when absent
 * (e.g. CI without secrets). Load locally from .env.local; in CI provide the env.
 *
 * Guarantees verified:
 *  1. Runtime role is app_role without superuser/BYPASSRLS.
 *  2. Fail-closed: every tenant-scoped table returns 0 rows without tenant context.
 *  3. Cross-tenant reads: with tenant A context, no row of tenant B is visible.
 *  4. Cross-tenant writes: inserting a row tagged with tenant B under tenant A
 *     context is rejected by RLS (positive control: tenant A insert succeeds).
 *  5. Pooling safety: transaction-scoped set_config never leaks to other connections.
 *
 * All write tests run inside transactions that are rolled back — no data persists.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { config as loadEnv } from 'dotenv'
import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'

loadEnv({ path: '.env.local' })
neonConfig.webSocketConstructor = ws

const url = process.env.DATABASE_URL
const hasDb = Boolean(url && url.includes('app_role'))

describe.skipIf(!hasDb)('RLS multitenant isolation (live database)', () => {
  let pool: Pool
  let tenantTables: string[] = []
  let firmA = ''
  let firmB = ''

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 3, connectionTimeoutMillis: 15_000 })

    const policies = await pool.query(`
      SELECT DISTINCT tablename FROM pg_policies
      WHERE schemaname = 'public'
        AND (qual LIKE '%app.tenant_id%' OR qual LIKE '%current_tenant_id%'
             OR with_check LIKE '%app.tenant_id%' OR with_check LIKE '%current_tenant_id%')
      ORDER BY tablename
    `)
    tenantTables = policies.rows.map((r: { tablename: string }) => r.tablename)

    const firms = await pool.query('SELECT id FROM law_firms ORDER BY created_at LIMIT 2')
    firmA = firms.rows[0]?.id
    firmB = firms.rows[1]?.id
  }, 30_000)

  afterAll(async () => {
    await pool?.end().catch(() => {})
  })

  it('1. runtime connects as app_role without BYPASSRLS', async () => {
    const r = await pool.query(`
      SELECT current_user AS u,
             (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass,
             (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS super
    `)
    expect(r.rows[0].u).toBe('app_role')
    expect(r.rows[0].bypass).toBe(false)
    expect(r.rows[0].super).toBe(false)
  })

  it('2. fail-closed: every tenant-scoped table is empty without context', async () => {
    expect(tenantTables.length).toBeGreaterThan(10)
    const client = await pool.connect()
    try {
      for (const table of tenantTables) {
        const r = await client.query(`SELECT count(*)::int AS n FROM "${table}"`)
        expect(r.rows[0].n, `table ${table} leaked rows without tenant context`).toBe(0)
      }
    } finally {
      client.release()
    }
  }, 60_000)

  it('3. cross-tenant reads: tenant A context never exposes tenant B rows', async () => {
    expect(firmA).toBeTruthy()
    expect(firmB).toBeTruthy()
    expect(firmA).not.toBe(firmB)

    const withTenantId = await pool.query(`
      SELECT table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'tenant_id'
    `)
    const readable = new Set(withTenantId.rows.map((r: { table_name: string }) => r.table_name))
    const client = await pool.connect()
    try {
      for (const table of tenantTables) {
        if (!readable.has(table)) continue
        await client.query('BEGIN')
        await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
        const r = await client.query(
          `SELECT count(*)::int AS n FROM "${table}" WHERE tenant_id <> $1`,
          [firmA],
        )
        expect(r.rows[0].n, `table ${table} exposed foreign-tenant rows`).toBe(0)
        await client.query('ROLLBACK')
      }
    } finally {
      client.release()
    }
  }, 60_000)

  it('4. cross-tenant writes are rejected; same-tenant writes succeed (rolled back)', async () => {
    const insert = (tenant: string) => `
      INSERT INTO law_firm_cases
        (tenant_id, case_reference, title, client_id, area_of_law, opened_at, created_by)
      VALUES
        ('${tenant}', 'RLS-TEST-000', 'RLS isolation probe', gen_random_uuid(),
         'civil', CURRENT_DATE, 'rls-test')
    `
    const client = await pool.connect()
    try {
      // Positive control: tenant A may insert its own row.
      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      await client.query(insert(firmA))
      await client.query('ROLLBACK')

      // Attack: tenant A context trying to plant a row in tenant B.
      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      await expect(client.query(insert(firmB))).rejects.toThrow(/row-level security|42501/i)
      await client.query('ROLLBACK')

      // Attack: no context at all.
      await client.query('BEGIN')
      await expect(client.query(insert(firmA))).rejects.toThrow(/row-level security|42501/i)
      await client.query('ROLLBACK')
    } finally {
      client.release()
    }
  }, 30_000)

  it('5. pooling safety: transaction-scoped context does not leak across connections', async () => {
    const c1 = await pool.connect()
    const c2 = await pool.connect()
    try {
      await c1.query('BEGIN')
      await c1.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      await c1.query('COMMIT')
      const r1 = await c1.query(`SELECT current_setting('app.tenant_id', true) AS v`)
      const r2 = await c2.query(`SELECT current_setting('app.tenant_id', true) AS v`)
      expect(r1.rows[0].v ?? '').toBe('')
      expect(r2.rows[0].v ?? '').toBe('')
    } finally {
      c1.release()
      c2.release()
    }
  })
})
