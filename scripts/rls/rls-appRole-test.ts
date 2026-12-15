import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

const appRoleUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL!
console.log('Testando com app_role:', new URL(appRoleUrl).hostname)

import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { sql } from 'drizzle-orm'
neonConfig.webSocketConstructor = ws

async function main() {
  const pool = new Pool({ connectionString: appRoleUrl, max: 2 })
  const db = drizzle(pool, {})

  // Verificar que é app_role
  const me = await db.execute(sql`SELECT current_user, (SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) AS bypassrls`)
  const r = (me as any).rows?.[0]
  console.log(`\nConectado como: ${r?.current_user}  bypassrls=${r?.bypassrls}`)
  if (r?.bypassrls) { console.log('❌ app_role tem BYPASSRLS!'); process.exit(1) }

  // Buscar tenants com neondb_owner (app_role pode SELECT)
  const tenants = await db.execute(sql`SELECT id, name FROM law_firms LIMIT 2`)
  const tA = (tenants as any).rows[0]
  const tB = (tenants as any).rows[1]
  console.log(`Tenants: A=${tA.name}  B=${tB.name}`)

  const deptId = 'ccccdddd-1111-4000-8000-000000000001'

  // Criar dept (como neondb_owner via DATABASE_URL_UNPOOLED para inserir sem contexto)
  const ownerPool = new Pool({ connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!, max: 2 })
  const ownerDb = drizzle(ownerPool, {})
  await ownerDb.execute(sql`INSERT INTO law_firm_departments (id, tenant_id, name, code, status) VALUES (${deptId}, ${tA.id}, 'AppRole Test', 'ART', 'active') ON CONFLICT DO NOTHING`)
  console.log('✅ Dept criado (via neondb_owner)')
  await ownerPool.end()

  // Task 14: app_role com contexto A vê o dept
  const resA = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id = ${deptId}`)
  })
  const t14ok = (resA as any).rows?.length === 1
  console.log(`\n[Task 14] app_role + contexto A vê dept: ${(resA as any).rows?.length} row (expect 1) ${t14ok ? '✅' : '❌'}`)

  // Task 15: app_role com contexto B NÃO vê dept de tA
  const resB = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tB.id}, true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id = ${deptId}`)
  })
  const t15ok = (resB as any).rows?.length === 0
  console.log(`[Task 15] app_role + contexto B vê dept de A: ${(resB as any).rows?.length} rows (expect 0) ${t15ok ? '✅ ISOLAMENTO OK' : '❌ VAZAMENTO'}`)

  // fail-closed: UUID inexistente
  const resNull = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000000', true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id = ${deptId}`)
  })
  const tNullOk = (resNull as any).rows?.length === 0
  console.log(`[Task 15] app_role + UUID inexistente: ${(resNull as any).rows?.length} rows (expect 0) ${tNullOk ? '✅ fail-closed' : '❌'}`)

  // Limpeza
  const ownerPool2 = new Pool({ connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!, max: 2 })
  const ownerDb2 = drizzle(ownerPool2, {})
  await ownerDb2.execute(sql`DELETE FROM law_firm_departments WHERE id = ${deptId}`)
  console.log('\n🧹 Dados de teste removidos')
  await ownerPool2.end()

  const allPass = t14ok && t15ok && tNullOk
  console.log('\n' + '='.repeat(60))
  console.log(allPass ? '✅ TASKS 13-15 VERIFICADAS COM app_role — PRONTO PARA Task 16' : '❌ FALHA')
  await pool.end()
  process.exit(allPass ? 0 : 1)
}
main().catch(err => { console.error('ERRO:', err.message); process.exit(1) })
