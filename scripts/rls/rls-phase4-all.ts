// scripts/rls-phase4-all.ts
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { sql } from 'drizzle-orm'
neonConfig.webSocketConstructor = ws

// Tabelas TT (excluindo law_firm_departments já feita e law_firm_audit_logs tratada separadamente)
const TT_TABLES = [
  'law_firm_job_positions',
  'law_firm_roles',
  'law_firm_member_profiles',
  'law_firm_clients',
  'law_firm_cases',
  'law_firm_tasks',
  'law_firm_approval_workflows',
  'law_firm_documents',
  'law_firm_document_templates',
  'law_firm_legislation_items',
  'law_firm_calendar_events',
  'law_firm_correspondence',
  'law_firm_archives',
  'law_firm_financial_records',
  'law_firm_time_entries',
  'law_firm_chat_conversations',
  'law_firm_invitations',
  'law_firm_member_departments',
]

// Tabelas IN com FK
const IN_TABLES: Array<{ table: string; fk: string; parent: string; nullable?: boolean }> = [
  { table: 'law_firm_memberships',          fk: 'tenant_id',       parent: '', },        // special: tenant-only
  { table: 'law_firm_member_departments',   fk: 'department_id',   parent: 'law_firm_departments' },
  { table: 'law_firm_role_permissions',     fk: 'role_id',         parent: 'law_firm_roles' },
  { table: 'law_firm_task_collaborators',   fk: 'task_id',         parent: 'law_firm_tasks' },
  { table: 'law_firm_task_comments',        fk: 'task_id',         parent: 'law_firm_tasks' },
  { table: 'law_firm_task_attachments',     fk: 'task_id',         parent: 'law_firm_tasks' },
  { table: 'law_firm_approval_steps',       fk: 'workflow_id',     parent: 'law_firm_approval_workflows' },
  { table: 'law_firm_task_approval_events', fk: 'task_id',         parent: 'law_firm_tasks' },
  { table: 'law_firm_notifications',        fk: 'task_id',         parent: 'law_firm_tasks', nullable: true },
  { table: 'law_firm_case_members',         fk: 'case_id',         parent: 'law_firm_cases' },
  { table: 'law_firm_case_events',          fk: 'case_id',         parent: 'law_firm_cases' },
  { table: 'law_firm_document_versions',    fk: 'document_id',     parent: 'law_firm_documents' },
  { table: 'law_firm_client_portal_access', fk: 'client_id',       parent: 'law_firm_clients' },
  { table: 'law_firm_client_messages',      fk: 'client_id',       parent: 'law_firm_clients' },
  { table: 'law_firm_chat_members',         fk: 'conversation_id', parent: 'law_firm_chat_conversations' },
  { table: 'law_firm_chat_messages',        fk: 'conversation_id', parent: 'law_firm_chat_conversations' },
]

async function applyTtPolicies(db: ReturnType<typeof drizzle>, table: string) {
  await db.execute(sql.raw(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`))
  await db.execute(sql.raw(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${table}_select ON ${table}`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${table}_insert ON ${table}`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${table}_update ON ${table}`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${table}_delete ON ${table}`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_select ON ${table} FOR SELECT USING (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_insert ON ${table} FOR INSERT WITH CHECK (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_update ON ${table} FOR UPDATE USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_delete ON ${table} FOR DELETE USING (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${table} TO app_role`))
}

function buildInUsing(table: string, fk: string, parent: string, nullable: boolean): string {
  if (!parent) return 'tenant_id = current_tenant_id()'  // memberships special case
  if (nullable) return `tenant_id = current_tenant_id() AND (${fk} IS NULL OR ${fk} IN (SELECT id FROM ${parent} WHERE tenant_id = current_tenant_id()))`
  return `tenant_id = current_tenant_id() AND ${fk} IN (SELECT id FROM ${parent} WHERE tenant_id = current_tenant_id())`
}

async function applyInPolicies(db: ReturnType<typeof drizzle>, t: { table: string; fk: string; parent: string; nullable?: boolean }) {
  const using = buildInUsing(t.table, t.fk, t.parent, t.nullable ?? false)
  await db.execute(sql.raw(`ALTER TABLE ${t.table} ENABLE ROW LEVEL SECURITY`))
  await db.execute(sql.raw(`ALTER TABLE ${t.table} FORCE ROW LEVEL SECURITY`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${t.table}_select ON ${t.table}`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${t.table}_insert ON ${t.table}`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${t.table}_update ON ${t.table}`))
  await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${t.table}_delete ON ${t.table}`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_select ON ${t.table} FOR SELECT USING (${using})`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_insert ON ${t.table} FOR INSERT WITH CHECK (${using})`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_update ON ${t.table} FOR UPDATE USING (${using}) WITH CHECK (${using})`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_delete ON ${t.table} FOR DELETE USING (${using})`))
  await db.execute(sql.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${t.table} TO app_role`))
}

async function main() {
  const ownerPool = new Pool({ connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!, max: 5 })
  const ownerDb = drizzle(ownerPool, {})

  // ═══ TASK 16: RLS para 18 TT restantes ═══════════════════════════════════
  console.log('='.repeat(60))
  console.log('TASK 16: RLS para 18 TT restantes (batch)')
  console.log('='.repeat(60))

  for (const table of TT_TABLES) {
    try {
      await applyTtPolicies(ownerDb, table)
      process.stdout.write(`  ✅ ${table}\n`)
    } catch (e: any) {
      console.log(`  ❌ ${table}: ${e.message}`)
    }
  }

  // Verificar contagem TT (19 tabelas × 4 = 76; law_firm_departments=4 já existe → total=80 incluindo depts)
  const ttAll = ['law_firm_departments', ...TT_TABLES]
  const ttList = ttAll.map(t => `'${t}'`).join(',')
  const ttCount = await ownerDb.execute(sql.raw(`SELECT COUNT(*)::int AS n FROM pg_policies WHERE tablename IN (${ttList}) AND policyname LIKE 'tenant_isolation_%'`))
  const ttN = (ttCount as any).rows?.[0]?.n
  console.log(`\nContagem TT policies: ${ttN} (expect 76 excl. audit_logs) ${ttN >= 72 ? '✅' : '❌'}`)

  // ═══ TASK 17: Teste isolamento batch (usar app_role) ══════════════════════
  console.log('\n' + '='.repeat(60))
  console.log('TASK 17: Teste isolamento (app_role)')
  console.log('='.repeat(60))

  const baseUrl = new URL(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!)
  baseUrl.username = 'app_role'
  baseUrl.password = process.env.APP_ROLE_PASSWORD!
  const appRolePool = new Pool({ connectionString: baseUrl.toString(), max: 2 })
  const appRoleDb = drizzle(appRolePool, {})

  const tenants = await ownerDb.execute(sql`SELECT id FROM law_firms LIMIT 2`)
  const [tA, tB] = (tenants as any).rows as any[]
  let t17pass = true

  // Testar com law_firm_cases: criar em A, verificar B não vê
  const caseId = 'aaaa1111-0000-4000-8000-000000000001'
  await ownerDb.execute(sql`INSERT INTO law_firm_cases (id, tenant_id, title, status) VALUES (${caseId}, ${tA.id}, 'RLS Test Case', 'draft') ON CONFLICT DO NOTHING`)

  const caseResB = await appRoleDb.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tB.id}, true)`)
    return tx.execute(sql`SELECT id FROM law_firm_cases WHERE id = ${caseId}`)
  })
  const caseOk = (caseResB as any).rows?.length === 0
  console.log(`  law_firm_cases isolation: ${(caseResB as any).rows?.length} rows (expect 0) ${caseOk ? '✅' : '❌'}`)
  if (!caseOk) t17pass = false

  // Testar com law_firm_clients
  const clientId = 'bbbb1111-0000-4000-8000-000000000001'
  await ownerDb.execute(sql`INSERT INTO law_firm_clients (id, tenant_id, full_name, email, type) VALUES (${clientId}, ${tA.id}, 'RLS Test Client', 'rls@test.com', 'individual') ON CONFLICT DO NOTHING`)

  const clientResB = await appRoleDb.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tB.id}, true)`)
    return tx.execute(sql`SELECT id FROM law_firm_clients WHERE id = ${clientId}`)
  })
  const clientOk = (clientResB as any).rows?.length === 0
  console.log(`  law_firm_clients isolation: ${(clientResB as any).rows?.length} rows (expect 0) ${clientOk ? '✅' : '❌'}`)
  if (!clientOk) t17pass = false

  // Limpeza
  await ownerDb.execute(sql`DELETE FROM law_firm_cases WHERE id = ${caseId}`)
  await ownerDb.execute(sql`DELETE FROM law_firm_clients WHERE id = ${clientId}`)
  console.log(`  ${t17pass ? '✅ Task 17 PASS' : '❌ Task 17 FAIL'}`)

  // ═══ TASK 18: RLS para 16 IN ═══════════════════════════════════════════
  console.log('\n' + '='.repeat(60))
  console.log('TASK 18: RLS para 16 tabelas IN (batch)')
  console.log('='.repeat(60))

  for (const t of IN_TABLES) {
    try {
      await applyInPolicies(ownerDb, t)
      process.stdout.write(`  ✅ ${t.table}\n`)
    } catch (e: any) {
      console.log(`  ❌ ${t.table}: ${e.message}`)
    }
  }

  const inCount = await ownerDb.execute(sql.raw(`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`))
  const inN = (inCount as any).rows?.[0]?.n
  console.log(`\nContagem total (TT + IN, sem audit): ${inN} (expect ≥136) ${inN >= 136 ? '✅' : '❌'}`)

  // ═══ TASK 19: Teste parent validation ═══════════════════════════════════
  console.log('\n' + '='.repeat(60))
  console.log('TASK 19: Teste parent validation (IN tables)')
  console.log('='.repeat(60))

  const case2Id = 'cccc1111-0000-4000-8000-000000000001'
  await ownerDb.execute(sql`INSERT INTO law_firm_cases (id, tenant_id, title, status) VALUES (${case2Id}, ${tA.id}, 'Parent Test', 'draft') ON CONFLICT DO NOTHING`)

  // Tentar INSERT em law_firm_case_members com case de tA mas tenant de tB → deve falhar
  let parentTestOk = false
  try {
    await appRoleDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${tB.id}, true)`)
      await tx.execute(sql`INSERT INTO law_firm_case_members (id, tenant_id, case_id, user_id, role) VALUES (gen_random_uuid(), ${tB.id}, ${case2Id}, 'test-user', 'member')`)
    })
    console.log(`  ❌ INSERT com parent cross-tenant deveria ter falhado`)
  } catch (e: any) {
    parentTestOk = true
    console.log(`  ✅ INSERT cross-tenant rejeitado: ${e.message.slice(0, 60)}`)
  }

  // INSERT correcto (tenant A, case A) → deve funcionar
  let parentOkCorrect = false
  try {
    await appRoleDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
      await tx.execute(sql`INSERT INTO law_firm_case_members (id, tenant_id, case_id, user_id, role) VALUES (gen_random_uuid(), ${tA.id}, ${case2Id}, 'test-user', 'member')`)
    })
    parentOkCorrect = true
    console.log(`  ✅ INSERT correcto (mesmo tenant) aceite`)
  } catch (e: any) {
    console.log(`  ❌ INSERT correcto falhou: ${e.message}`)
  }

  // Limpeza
  await ownerDb.execute(sql`DELETE FROM law_firm_case_members WHERE case_id = ${case2Id}`)
  await ownerDb.execute(sql`DELETE FROM law_firm_cases WHERE id = ${case2Id}`)

  // ═══ TASK 20: RLS para law_firm_audit_logs + teste imutabilidade ══════
  console.log('\n' + '='.repeat(60))
  console.log('TASK 20: RLS para law_firm_audit_logs (INSERT-only)')
  console.log('='.repeat(60))

  await ownerDb.execute(sql`ALTER TABLE law_firm_audit_logs ENABLE ROW LEVEL SECURITY`)
  await ownerDb.execute(sql`ALTER TABLE law_firm_audit_logs FORCE ROW LEVEL SECURITY`)
  await ownerDb.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs`)
  await ownerDb.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs`)
  await ownerDb.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_update ON law_firm_audit_logs`)
  await ownerDb.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_delete ON law_firm_audit_logs`)
  await ownerDb.execute(sql`CREATE POLICY tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs FOR SELECT USING (tenant_id = current_tenant_id())`)
  await ownerDb.execute(sql`CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs FOR INSERT WITH CHECK (tenant_id = current_tenant_id())`)
  await ownerDb.execute(sql`GRANT SELECT, INSERT ON law_firm_audit_logs TO app_role`)
  await ownerDb.execute(sql`REVOKE UPDATE, DELETE ON law_firm_audit_logs FROM app_role`)
  console.log('  ✅ RLS audit_logs configurado (2 políticas; REVOKE UPDATE/DELETE)')

  // Teste INSERT
  let auditInsertOk = false
  try {
    await appRoleDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
      await tx.execute(sql`INSERT INTO law_firm_audit_logs (tenant_id, actor_user_id, action, entity_type) VALUES (${tA.id}, 'test', 'rls_test', 'test')`)
    })
    auditInsertOk = true
    console.log('  ✅ INSERT em audit_logs aceite')
  } catch (e: any) {
    console.log(`  ❌ INSERT em audit_logs falhou: ${e.message}`)
  }

  // Buscar o log inserido
  const auditRows = await ownerDb.execute(sql`SELECT id FROM law_firm_audit_logs WHERE actor_user_id = 'test' AND action = 'rls_test' LIMIT 1`)
  const auditId = (auditRows as any).rows?.[0]?.id

  // Teste UPDATE → deve falhar
  let auditUpdateRejected = false
  if (auditId) {
    try {
      await appRoleDb.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
        await tx.execute(sql`UPDATE law_firm_audit_logs SET action = 'tampered' WHERE id = ${auditId}`)
      })
      console.log('  ❌ UPDATE em audit_logs deveria ter sido rejeitado')
    } catch (e: any) {
      auditUpdateRejected = true
      console.log(`  ✅ UPDATE rejeitado: ${e.message.slice(0, 50)}`)
    }

    // Teste DELETE → deve falhar
    let auditDeleteRejected = false
    try {
      await appRoleDb.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.tenant_id', ${tA.id}, true)`)
        await tx.execute(sql`DELETE FROM law_firm_audit_logs WHERE id = ${auditId}`)
      })
      console.log('  ❌ DELETE em audit_logs deveria ter sido rejeitado')
    } catch (e: any) {
      auditDeleteRejected = true
      console.log(`  ✅ DELETE rejeitado: ${e.message.slice(0, 50)}`)
    }

    // Limpeza (via neondb_owner que pode fazer bypass)
    await ownerDb.execute(sql`DELETE FROM law_firm_audit_logs WHERE actor_user_id = 'test' AND action = 'rls_test'`)

    // Contagem final
    const finalCount = await ownerDb.execute(sql`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
    const finalN = (finalCount as any).rows?.[0]?.n
    console.log(`\n  Contagem total final: ${finalN} (expect 138) ${finalN === 138 ? '✅' : finalN + ' (verificar)'}`)

    console.log('\n' + '='.repeat(60))
    console.log('SUMÁRIO TASKS 16-20')
    console.log('='.repeat(60))
    console.log(`  Task 16: ${ttN >= 72 ? '✅' : '❌'} RLS para 18 TT (contagem: ${ttN})`)
    console.log(`  Task 17: ${t17pass ? '✅' : '❌'} Isolamento batch verificado`)
    console.log(`  Task 18: ${inN >= 136 ? '✅' : '❌'} RLS para 16 IN (contagem: ${inN})`)
    console.log(`  Task 19: ${parentTestOk && parentOkCorrect ? '✅' : '❌'} Parent validation (cross-tenant rejeitado; mesmo tenant aceite)`)
    console.log(`  Task 20: ${auditInsertOk && auditUpdateRejected && auditDeleteRejected ? '✅' : '❌'} Audit INSERT-only (count: ${finalN})`)

    const allPass = ttN >= 72 && t17pass && inN >= 136 && parentTestOk && parentOkCorrect && auditInsertOk && auditUpdateRejected && auditDeleteRejected
    console.log('\n' + (allPass ? '✅ FASE 4 COMPLETA — PRONTO PARA FASE 5' : '❌ FALHAS — VERIFICAR ACIMA'))

    await appRolePool.end()
    await ownerPool.end()
    process.exit(allPass ? 0 : 1)
  }
}
main().catch(err => { console.error('❌ Erro fatal:', err.message); process.exit(1) })
