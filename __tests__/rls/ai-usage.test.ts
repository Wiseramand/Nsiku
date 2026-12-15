/**
 * Quota mensal de IA (nsiku_ai_usage, migração 0021) — base de dados REAL como
 * app_role. O incremento é atómico: INSERT ... ON CONFLICT DO UPDATE ... WHERE
 * calls < limit. Todas as escritas correm em transacções com ROLLBACK.
 * Usa o mês fictício '1999-01' para não colidir com utilização real.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { config as loadEnv } from 'dotenv'
import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'

loadEnv({ path: '.env.local' })
neonConfig.webSocketConstructor = ws

const url = process.env.DATABASE_URL
const hasDb = Boolean(url && url.includes('app_role'))
const MONTH = '1999-01'

const CONSUME_SQL = `
  INSERT INTO nsiku_ai_usage (firm_id, month, calls) VALUES ($1, $2, 1)
  ON CONFLICT (firm_id, month) DO UPDATE
    SET calls = nsiku_ai_usage.calls + 1, updated_at = now()
    WHERE nsiku_ai_usage.calls < $3
  RETURNING calls
`

describe.skipIf(!hasDb)('AI monthly quota (live database)', () => {
  let pool: Pool
  let firmA = ''

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 15_000 })
    const firms = await pool.query('SELECT id FROM law_firms ORDER BY created_at LIMIT 1')
    firmA = firms.rows[0]?.id
  }, 30_000)

  afterAll(async () => {
    await pool?.end().catch(() => {})
  })

  it('1. incremento atómico respeita o limite do plano', async () => {
    expect(firmA).toBeTruthy()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const first = await client.query(CONSUME_SQL, [firmA, MONTH, 2])
      expect(first.rows[0]?.calls).toBe(1)
      const second = await client.query(CONSUME_SQL, [firmA, MONTH, 2])
      expect(second.rows[0]?.calls).toBe(2)
      const third = await client.query(CONSUME_SQL, [firmA, MONTH, 2])
      expect(third.rows.length).toBe(0)
      const stored = await client.query('SELECT calls FROM nsiku_ai_usage WHERE firm_id = $1 AND month = $2', [firmA, MONTH])
      expect(stored.rows[0]?.calls).toBe(2)
    } finally {
      await client.query('ROLLBACK').catch(() => {})
      client.release()
    }
  })

  it('2. limite null (enterprise) incrementa sem tecto', async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const unlimited = `
        INSERT INTO nsiku_ai_usage (firm_id, month, calls) VALUES ($1, $2, 1)
        ON CONFLICT (firm_id, month) DO UPDATE
          SET calls = nsiku_ai_usage.calls + 1, updated_at = now()
        RETURNING calls
      `
      await client.query(unlimited, [firmA, MONTH])
      await client.query(unlimited, [firmA, MONTH])
      const third = await client.query(unlimited, [firmA, MONTH])
      expect(third.rows[0]?.calls).toBe(3)
    } finally {
      await client.query('ROLLBACK').catch(() => {})
      client.release()
    }
  })

  it('3. limite 0 bloqueia o incremento (a app nem tenta inserir com limite 0)', async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('INSERT INTO nsiku_ai_usage (firm_id, month, calls) VALUES ($1, $2, 0)', [firmA, MONTH])
      const blocked = await client.query(CONSUME_SQL, [firmA, MONTH, 0])
      expect(blocked.rows.length).toBe(0)
      const stored = await client.query('SELECT calls FROM nsiku_ai_usage WHERE firm_id = $1 AND month = $2', [firmA, MONTH])
      expect(stored.rows[0]?.calls).toBe(0)
    } finally {
      await client.query('ROLLBACK').catch(() => {})
      client.release()
    }
  })
})