/**
 * rls-phase2-test.ts — Testes de integração para withTenantContextSafe
 *
 * Uso:
 *   npx tsx --env-file=.env.local scripts/rls-phase2-test.ts
 *
 * Pré-requisitos:
 *   - DATABASE_URL configurada em .env.local ou no ambiente.
 *   - Pelo menos um registo em law_firms e law_firm_memberships.
 */

import * as dotenv from 'dotenv'
import * as path from 'path'
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })
import { neonConfig, Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { sql } from 'drizzle-orm'
import ws from 'ws'
import { withTenantContextSafe, BadRequestError, ForbiddenError } from '../../lib/db/tenant-context'

neonConfig.webSocketConstructor = ws

const url = process.env.DATABASE_URL
if (!url) {
  console.error('❌  DATABASE_URL não está definida. Configure .env.local antes de continuar.')
  process.exit(1)
}

// ── helpers ─────────────────────────────────────────────────────────────────

function pass(label: string) {
  console.log(`  ✅  ${label}`)
}

function fail(label: string, reason: unknown) {
  console.error(`  ❌  ${label}`)
  console.error('      →', reason)
}

async function expectError<E extends Error>(
  label: string,
  ErrorClass: new (...args: never[]) => E,
  fn: () => Promise<unknown>,
): Promise<boolean> {
  try {
    await fn()
    fail(label, `Esperava ${ErrorClass.name} mas nenhum erro foi lançado`)
    return false
  } catch (err) {
    if (err instanceof ErrorClass) {
      pass(`${label} — ${ErrorClass.name}('${(err as Error).message}')`)
      return true
    }
    fail(label, `Esperava ${ErrorClass.name} mas recebeu: ${err}`)
    return false
  }
}

// ── setup ────────────────────────────────────────────────────────────────────

const pool = new Pool({ connectionString: url })
const db = drizzle(pool)

const ctx = { ipAddress: '127.0.0.1', userAgent: 'rls-phase2-test/1.0' }
const DUMMY_USER = 'test-user-rls-phase2'

async function main() {
  console.log('🧪  withTenantContextSafe — testes de integração\n')
  console.log(`    Base: ${url!.replace(/:[^:@]+@/, ':***@')}\n`)

  // ── Buscar dados reais ────────────────────────────────────────────────────
  const firmResult = await pool.query<{ id: string }>(
    'SELECT id FROM law_firms LIMIT 1',
  )
  const realTenantId: string | undefined = firmResult.rows[0]?.id

  let realUserId: string | undefined
  if (realTenantId) {
    const memberResult = await pool.query<{ user_id: string }>(
      'SELECT user_id FROM law_firm_memberships WHERE tenant_id = $1 LIMIT 1',
      [realTenantId],
    )
    realUserId = memberResult.rows[0]?.user_id
  }

  console.log(
    realTenantId
      ? `    Tenant real encontrado : ${realTenantId}`
      : '    ⚠️  Nenhum tenant encontrado — Testes 3, 4 e 5 serão parciais',
  )
  console.log(
    realUserId
      ? `    User real encontrado   : ${realUserId}\n`
      : '    ⚠️  Nenhum user com membership encontrado — Teste 5 será ignorado\n',
  )

  let passed = 0
  let failed = 0

  // ── Teste 1: tenantId null → BadRequestError ──────────────────────────────
  console.log('Teste 1: tenantId null → BadRequestError')
  if (
    await expectError(
      'withTenantContextSafe(null, userId, ctx, cb)',
      BadRequestError,
      () => withTenantContextSafe(null, DUMMY_USER, ctx, async () => 'noop'),
    )
  ) {
    passed++
  } else {
    failed++
  }

  // ── Teste 2: tenantId inválido (não-UUID) → BadRequestError ───────────────
  console.log('\nTeste 2: tenantId inválido → BadRequestError')
  if (
    await expectError(
      "withTenantContextSafe('not-a-uuid', userId, ctx, cb)",
      BadRequestError,
      () => withTenantContextSafe('not-a-uuid', DUMMY_USER, ctx, async () => 'noop'),
    )
  ) {
    passed++
  } else {
    failed++
  }

  // ── Teste 3: tenant UUID válido mas inexistente → ForbiddenError ──────────
  console.log('\nTeste 3: tenant inexistente → ForbiddenError')
  if (
    await expectError(
      "withTenantContextSafe('00000000-0000-0000-0000-000000000000', userId, ctx, cb)",
      ForbiddenError,
      () =>
        withTenantContextSafe(
          '00000000-0000-0000-0000-000000000000',
          DUMMY_USER,
          ctx,
          async () => 'noop',
        ),
    )
  ) {
    passed++
  } else {
    failed++
  }

  // ── Teste 4: tenant real, user não-membro → ForbiddenError ───────────────
  console.log('\nTeste 4: user não-membro → ForbiddenError')
  if (!realTenantId) {
    console.log('  ⏭️  Ignorado — nenhum tenant real disponível')
  } else if (
    await expectError(
      `withTenantContextSafe(realTenantId, 'unknown-user-xyz', ctx, cb)`,
      ForbiddenError,
      () =>
        withTenantContextSafe(realTenantId, 'unknown-user-xyz', ctx, async () => 'noop'),
    )
  ) {
    passed++
  } else {
    failed++
  }

  // ── Teste 5: tenant real, user membro → callback executado ───────────────
  console.log('\nTeste 5: tenant e user válidos → callback executado')
  if (!realTenantId || !realUserId) {
    console.log('  ⏭️  Ignorado — tenant ou user real não disponível')
  } else {
    try {
      const result = await withTenantContextSafe(
        realTenantId,
        realUserId,
        ctx,
        async (tx) => {
          const rows = await tx.execute(sql`SELECT 1 AS ok`)
          return rows.rows[0]
        },
      )
      if (result && (result as Record<string, unknown>).ok === 1) {
        pass(`withTenantContextSafe(realTenantId, realUserId, ctx, cb) → ${JSON.stringify(result)}`)
        passed++
      } else {
        fail('Callback executado mas resultado inesperado', result)
        failed++
      }
    } catch (err) {
      fail('withTenantContextSafe lançou erro inesperado', err)
      failed++
    }
  }

  // ── Sumário ───────────────────────────────────────────────────────────────
  console.log('\n─────────────────────────────────────────────────')
  console.log(`Resultado: ${passed} passou  |  ${failed} falhou`)

  await pool.end()

  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error('❌  Erro inesperado:', err)
  process.exit(1)
})
