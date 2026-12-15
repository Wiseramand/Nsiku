// scripts/rls-isolation-test.ts
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })


import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { sql, eq } from 'drizzle-orm'
import * as schema from '../../lib/db/schema'

neonConfig.webSocketConstructor = ws

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 })
  const db = drizzle(pool, { schema })

  const checks: Array<{ id: number; pass: boolean; msg: string }> = []
  const pass = (id: number, msg: string) => { checks.push({ id, pass: true, msg }); console.log(`  ✅ ${msg}`) }
  const fail = (id: number, msg: string) => { checks.push({ id, pass: false, msg }); console.log(`  ❌ ${msg}`) }

  const tenants = await db.select({ id: schema.lawFirms.id, name: schema.lawFirms.name }).from(schema.lawFirms).limit(2)
  if (tenants.length < 2) { console.log('⚠️ Precisamos de 2 tenants — inserindo tenants de teste'); process.exit(1) }
  const [tA, tB] = tenants
  console.log(`Tenants: A=${tA.name}  B=${tB.name}\n`)

  const deptId = 'ffffffff-0000-4000-8000-000000000001'

  // Criar dept em tA dentro de transacção
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
    await tx.execute(sql`
      INSERT INTO law_firm_departments (id, tenant_id, name, code, status)
      VALUES (${deptId}, ${tA.id}, 'RLS Test', 'RT', 'active')
      ON CONFLICT DO NOTHING
    `)
  })
  console.log(`✅ Dept criado em Tenant A`)

  // Task 14: tA vê o seu dept
  const resA = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
    return tx.select({ id: schema.lawFirmDepartments.id }).from(schema.lawFirmDepartments)
      .where(eq(schema.lawFirmDepartments.id, deptId))
  })
  resA.length === 1 ? pass(14, 'Tenant A vê os seus próprios dados') : fail(14, `Tenant A devia ver 1 row, viu ${resA.length}`)

  // Task 15: tB NÃO vê dept de tA
  const resB = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tB.id}, true)`)
    return tx.select({ id: schema.lawFirmDepartments.id }).from(schema.lawFirmDepartments)
      .where(eq(schema.lawFirmDepartments.id, deptId))
  })
  resB.length === 0 ? pass(15, 'Tenant B NÃO vê dados de Tenant A — isolamento verificado ✓') : fail(15, `VAZAMENTO: Tenant B viu ${resB.length} rows`)

  // Task 15 extra: UUID inexistente → 0 rows (fail-closed)
  const resNull = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000000', true)`)
    return tx.select({ id: schema.lawFirmDepartments.id }).from(schema.lawFirmDepartments)
      .where(eq(schema.lawFirmDepartments.id, deptId))
  })
  resNull.length === 0 ? pass(15, 'UUID inexistente → 0 rows (fail-closed)') : fail(15, `Falha fail-closed: ${resNull.length} rows`)

  // Limpeza
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
    await tx.execute(sql`DELETE FROM law_firm_departments WHERE id = ${deptId}`)
  })
  console.log('\n🧹 Dados de teste removidos')

  const allPass = checks.every(c => c.pass)
  console.log('\n' + '='.repeat(60))
  for (const c of checks) console.log(`  Task ${c.id}: ${c.pass ? '✅' : '❌'} ${c.msg}`)
  console.log('\n' + (allPass ? '✅ TASKS 13-15 VERIFICADAS — PRONTO PARA TASK 16' : '❌ FALHA'))

  await pool.end()
  process.exit(allPass ? 0 : 1)
}

main().catch(err => { console.error('❌', err.message); process.exit(1) })
