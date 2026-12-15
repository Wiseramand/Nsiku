/**
 * Limpeza dos dados criados pela suite Playwright (globalTeardown).
 * Remove apenas contas smoke.*@nsiku.test e escritórios smoke-* — nunca fixtures.
 * Corre como owner (MIGRATION_DATABASE_URL); apaga filhos antes dos pais (ordem FK).
 */
import { neon } from '@neondatabase/serverless'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.local' })

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED

const norm = (t) => t.replace(/^public\./, '').replace(/"/g, '')

export default async function globalTeardown() {
  if (!url) {
    console.log('[e2e-cleanup] MIGRATION_DATABASE_URL não definida — a saltar limpeza')
    return
  }
  const sql = neon(url)
  const users = await sql`SELECT id FROM "user" WHERE email LIKE 'smoke.%@nsiku.test'`
  const firms = await sql`SELECT id FROM law_firms WHERE slug LIKE 'smoke-%'`
  if (users.length === 0 && firms.length === 0) {
    console.log('[e2e-cleanup] nada a limpar')
    return
  }
  const userIds = users.map((u) => u.id)
  const firmIds = firms.map((f) => f.id)

  // Tabelas com firm_id, ordenadas para apagar filhos antes dos pais
  const firmTables = (
    await sql`SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'firm_id'`
  ).map((r) => r.table_name)

  const fks = await sql`
    SELECT conrelid::regclass::text AS child, confrelid::regclass::text AS parent
    FROM pg_constraint
    WHERE contype = 'f' AND connamespace = 'public'::regnamespace
  `
  const childrenOf = new Map()
  const indegree = new Map(firmTables.map((t) => [t, 0]))
  for (const { child, parent } of fks) {
    const c = norm(child)
    const p = norm(parent)
    if (indegree.has(c) && indegree.has(p)) {
      childrenOf.set(p, [...(childrenOf.get(p) ?? []), c])
      indegree.set(c, indegree.get(c) + 1)
    }
  }
  const queue = firmTables.filter((t) => indegree.get(t) === 0)
  const parentFirst = []
  while (queue.length) {
    const t = queue.shift()
    parentFirst.push(t)
    for (const c of childrenOf.get(t) ?? []) {
      indegree.set(c, indegree.get(c) - 1)
      if (indegree.get(c) === 0) queue.push(c)
    }
  }
  const deleteOrder = [...parentFirst.reverse(), ...firmTables.filter((t) => !parentFirst.includes(t))]

  let deleted = 0
  for (const t of deleteOrder) {
    try {
      const rows = await sql.query(`DELETE FROM "${t}" WHERE firm_id = ANY($1::uuid[]) RETURNING 1`, [firmIds])
      deleted += rows.length
    } catch (e) {
      console.warn(`[e2e-cleanup] falha em ${t}: ${e.message}`)
    }
  }

  // Registos ligados ao utilizador (auth, auditoria, memberships)
  for (const col of ['user_id', 'userId']) {
    const tables = await sql`
      SELECT table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = ${col}
    `
    for (const { table_name } of tables) {
      try {
        const rows = await sql.query(`DELETE FROM "${table_name}" WHERE "${col}" = ANY($1::text[]) RETURNING 1`, [userIds])
        deleted += rows.length
      } catch {
        // coluna com outro tipo (ex.: uuid) — irrelevante para contas smoke
      }
    }
  }

  await sql.query(`DELETE FROM law_firms WHERE id = ANY($1::uuid[])`, [firmIds])
  await sql.query(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [userIds])

  console.log(`[e2e-cleanup] removidos ${firmIds.length} escritório(s), ${userIds.length} conta(s), ${deleted} linhas associadas`)
}

// Execução directa: node scripts/e2e-cleanup.mjs
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/e2e-cleanup.mjs')) {
  globalTeardown().catch((e) => {
    console.error('[e2e-cleanup] erro:', e.message)
    process.exitCode = 1
  })
}