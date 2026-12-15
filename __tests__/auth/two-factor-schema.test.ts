/**
 * Esquema 2FA (migração 0022) — base de dados REAL como app_role.
 * Confirma coluna twoFactorEnabled no user, tabela twoFactor e grants CRUD.
 * Todas as escritas correm em transacções com ROLLBACK.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { config as loadEnv } from 'dotenv'
import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'

loadEnv({ path: '.env.local' })
neonConfig.webSocketConstructor = ws

const url = process.env.DATABASE_URL
const hasDb = Boolean(url && url.includes('app_role'))

describe.skipIf(!hasDb)('2FA schema (live database)', () => {
  let pool: Pool
  let userId = ''

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 15_000 })
    const users = await pool.query('SELECT id FROM "user" ORDER BY "createdAt" LIMIT 1')
    userId = users.rows[0]?.id
  }, 30_000)

  afterAll(async () => {
    await pool?.end().catch(() => {})
  })

  it('1. user tem twoFactorEnabled boolean com default false', async () => {
    const col = await pool.query(
      `SELECT data_type, column_default, is_nullable FROM information_schema.columns
       WHERE table_name = 'user' AND column_name = 'twoFactorEnabled'`
    )
    expect(col.rows[0]?.data_type).toBe('boolean')
    expect(col.rows[0]?.column_default).toContain('false')
    expect(col.rows[0]?.is_nullable).toBe('NO')
  })

  it('2. app_role tem CRUD na tabela twoFactor (insert/select/delete com rollback)', async () => {
    expect(userId).toBeTruthy()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const inserted = await client.query(
        `INSERT INTO "twoFactor" (id, secret, "backupCodes", "userId", verified)
         VALUES ('test-2fa-schema', 'SECRET', '[]', $1, false) RETURNING id`,
        [userId]
      )
      expect(inserted.rows[0]?.id).toBe('test-2fa-schema')
      const selected = await client.query('SELECT verified, "failedVerificationCount" FROM "twoFactor" WHERE id = $1', ['test-2fa-schema'])
      expect(selected.rows[0]?.verified).toBe(false)
      expect(selected.rows[0]?.failedVerificationCount).toBe(0)
      await client.query('UPDATE "twoFactor" SET verified = true WHERE id = $1', ['test-2fa-schema'])
      await client.query('DELETE FROM "twoFactor" WHERE id = $1', ['test-2fa-schema'])
    } finally {
      await client.query('ROLLBACK').catch(() => {})
      client.release()
    }
  })

  it('3. twoFactor referencia user com ON DELETE CASCADE', async () => {
    const fk = await pool.query(
      `SELECT confdeltype FROM pg_constraint
       WHERE conrelid = '"twoFactor"'::regclass AND contype = 'f'`
    )
    expect(fk.rows.some((row) => row.confdeltype === 'c')).toBe(true)
  })
})