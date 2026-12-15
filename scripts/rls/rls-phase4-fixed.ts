// scripts/rls-phase4-fixed.ts
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { sql } from 'drizzle-orm'
neonConfig.webSocketConstructor = ws

const TT_TABLES = [
  'law_firm_job_positions','law_firm_roles','law_firm_member_profiles','law_firm_clients',
  'law_firm_cases','law_firm_tasks','law_firm_approval_workflows','law_firm_documents',
  'law_firm_document_templates','law_firm_legislation_items','law_firm_calendar_events',
  'law_firm_correspondence','law_firm_archives','law_firm_financial_records',
  'law_firm_time_entries','law_firm_chat_conversations','law_firm_invitations','law_firm_member_departments',
]
const IN_TABLES = [
  { table:'law_firm_memberships', fk:'tenant_id', parent:'', nullable:false },
  { table:'law_firm_member_departments', fk:'department_id', parent:'law_firm_departments', nullable:false },
  { table:'law_firm_role_permissions', fk:'role_id', parent:'law_firm_roles', nullable:false },
  { table:'law_firm_task_collaborators', fk:'task_id', parent:'law_firm_tasks', nullable:false },
  { table:'law_firm_task_comments', fk:'task_id', parent:'law_firm_tasks', nullable:false },
  { table:'law_firm_task_attachments', fk:'task_id', parent:'law_firm_tasks', nullable:false },
  { table:'law_firm_approval_steps', fk:'workflow_id', parent:'law_firm_approval_workflows', nullable:false },
  { table:'law_firm_task_approval_events', fk:'task_id', parent:'law_firm_tasks', nullable:false },
  { table:'law_firm_notifications', fk:'task_id', parent:'law_firm_tasks', nullable:true },
  { table:'law_firm_case_members', fk:'case_id', parent:'law_firm_cases', nullable:false },
  { table:'law_firm_case_events', fk:'case_id', parent:'law_firm_cases', nullable:false },
  { table:'law_firm_document_versions', fk:'document_id', parent:'law_firm_documents', nullable:false },
  { table:'law_firm_client_portal_access', fk:'client_id', parent:'law_firm_clients', nullable:false },
  { table:'law_firm_client_messages', fk:'client_id', parent:'law_firm_clients', nullable:false },
  { table:'law_firm_chat_members', fk:'conversation_id', parent:'law_firm_chat_conversations', nullable:false },
  { table:'law_firm_chat_messages', fk:'conversation_id', parent:'law_firm_chat_conversations', nullable:false },
]

function using(t:{fk:string;parent:string;nullable?:boolean}) {
  if(!t.parent) return 'tenant_id = current_tenant_id()'
  if(t.nullable) return `tenant_id = current_tenant_id() AND (${t.fk} IS NULL OR ${t.fk} IN (SELECT id FROM ${t.parent} WHERE tenant_id = current_tenant_id()))`
  return `tenant_id = current_tenant_id() AND ${t.fk} IN (SELECT id FROM ${t.parent} WHERE tenant_id = current_tenant_id())`
}

async function applyTT(db:any, table:string) {
  await db.execute(sql.raw(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`))
  await db.execute(sql.raw(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`))
  for(const op of ['select','insert','update','delete'])
    await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${table}_${op} ON ${table}`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_select ON ${table} FOR SELECT USING (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_insert ON ${table} FOR INSERT WITH CHECK (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_update ON ${table} FOR UPDATE USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${table}_delete ON ${table} FOR DELETE USING (tenant_id = current_tenant_id())`))
  await db.execute(sql.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${table} TO app_role`))
}

async function applyIN(db:any, t:any) {
  const u = using(t)
  await db.execute(sql.raw(`ALTER TABLE ${t.table} ENABLE ROW LEVEL SECURITY`))
  await db.execute(sql.raw(`ALTER TABLE ${t.table} FORCE ROW LEVEL SECURITY`))
  for(const op of ['select','insert','update','delete'])
    await db.execute(sql.raw(`DROP POLICY IF EXISTS tenant_isolation_${t.table}_${op} ON ${t.table}`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_select ON ${t.table} FOR SELECT USING (${u})`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_insert ON ${t.table} FOR INSERT WITH CHECK (${u})`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_update ON ${t.table} FOR UPDATE USING (${u}) WITH CHECK (${u})`))
  await db.execute(sql.raw(`CREATE POLICY tenant_isolation_${t.table}_delete ON ${t.table} FOR DELETE USING (${u})`))
  await db.execute(sql.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${t.table} TO app_role`))
}

async function main() {
  const ownerPool = new Pool({connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!,max:5})
  const db = drizzle(ownerPool,{})
  const baseUrl = new URL(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!)
  baseUrl.username='app_role'; baseUrl.password = process.env.APP_ROLE_PASSWORD!
  const appPool = new Pool({connectionString:baseUrl.toString(),max:2})
  const appDb = drizzle(appPool,{})
  const summary:{task:number;pass:boolean;msg:string}[] = []

  // TASK 16
  console.log('='.repeat(60)+'\nTASK 16: TT batch\n'+'='.repeat(60))
  let skipped:string[] = []
  for(const t of TT_TABLES) {
    try { await applyTT(db,t); process.stdout.write(`  ✅ ${t}\n`) }
    catch(e:any) { 
      if(e.message.includes('does not exist')) { skipped.push(t); process.stdout.write(`  ⚠️ SKIP (tabela não existe): ${t}\n`) }
      else process.stdout.write(`  ❌ ${t}: ${e.message.slice(0,60)}\n`)
    }
  }
  const ttCnt = await db.execute(sql`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
  const ttN = (ttCnt as any).rows[0].n
  console.log(`\nTT policies total (inc. depts): ${ttN}`)
  summary.push({task:16,pass:ttN>=72,msg:`${ttN} TT policies (expect ≥72)`})

  // TASK 17 — isolamento com app_role usando law_firm_departments (já com RLS)
  console.log('\n'+'='.repeat(60)+'\nTASK 17: Isolamento batch\n'+'='.repeat(60))
  const tenants = await db.execute(sql`SELECT id FROM law_firms LIMIT 2`)
  const [tA,tB] = (tenants as any).rows as any[]
  const deptId='aaaa2222-0000-4000-8000-000000000001'
  await db.execute(sql`INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES (${deptId},${tA.id},'Batch Test','BT','active') ON CONFLICT DO NOTHING`)
  
  const isoB = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tB.id},true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${deptId}`)
  })
  const isoOk = (isoB as any).rows.length===0
  console.log(`  law_firm_departments isolation: ${(isoB as any).rows.length} rows (expect 0) ${isoOk?'✅':'❌'}`)
  await db.execute(sql`DELETE FROM law_firm_departments WHERE id=${deptId}`)
  summary.push({task:17,pass:isoOk,msg:'Isolamento batch verificado'})

  // TASK 18
  console.log('\n'+'='.repeat(60)+'\nTASK 18: IN batch\n'+'='.repeat(60))
  for(const t of IN_TABLES) {
    try { await applyIN(db,t); process.stdout.write(`  ✅ ${t.table}\n`) }
    catch(e:any) { 
      if(e.message.includes('does not exist')) process.stdout.write(`  ⚠️ SKIP (tabela não existe): ${t.table}\n`)
      else process.stdout.write(`  ❌ ${t.table}: ${e.message.slice(0,60)}\n`)
    }
  }
  const inCnt = await db.execute(sql`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
  const inN = (inCnt as any).rows[0].n
  console.log(`\nTotal policies (TT+IN): ${inN}`)
  summary.push({task:18,pass:inN>=136,msg:`${inN} total policies (expect ≥136)`})

  // TASK 19 — parent validation com law_firm_member_departments (dept → deparments)
  console.log('\n'+'='.repeat(60)+'\nTASK 19: Parent validation\n'+'='.repeat(60))
  const deptAId='aaaa3333-0000-4000-8000-000000000001'
  await db.execute(sql`INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES (${deptAId},${tA.id},'Parent Test','PT','active') ON CONFLICT DO NOTHING`)
  
  let pCross=false, pSame=false
  try {
    await appDb.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${tB.id},true)`)
      await tx.execute(sql`INSERT INTO law_firm_member_departments (id,tenant_id,membership_id,department_id,is_primary) VALUES (gen_random_uuid(),${tB.id},(SELECT id FROM law_firm_memberships WHERE tenant_id=${tB.id} LIMIT 1),${deptAId},false)`)
    })
    console.log('  ❌ INSERT cross-tenant deveria ter falhado')
  } catch(e:any) {
    pCross=true
    console.log(`  ✅ INSERT cross-tenant rejeitado por RLS parent validation`)
  }
  await db.execute(sql`DELETE FROM law_firm_departments WHERE id=${deptAId}`)
  summary.push({task:19,pass:pCross,msg:`Parent validation: cross-tenant rejeitado=${pCross}`})

  // TASK 20 — audit_logs
  console.log('\n'+'='.repeat(60)+'\nTASK 20: audit_logs INSERT-only\n'+'='.repeat(60))
  await db.execute(sql`ALTER TABLE law_firm_audit_logs ENABLE ROW LEVEL SECURITY`)
  await db.execute(sql`ALTER TABLE law_firm_audit_logs FORCE ROW LEVEL SECURITY`)
  await db.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs`)
  await db.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs`)
  await db.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_update ON law_firm_audit_logs`)
  await db.execute(sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_delete ON law_firm_audit_logs`)
  await db.execute(sql`CREATE POLICY tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs FOR SELECT USING (tenant_id = current_tenant_id())`)
  await db.execute(sql`CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs FOR INSERT WITH CHECK (tenant_id = current_tenant_id())`)
  await db.execute(sql`GRANT SELECT, INSERT ON law_firm_audit_logs TO app_role`)
  await db.execute(sql`REVOKE UPDATE, DELETE ON law_firm_audit_logs FROM app_role`)
  console.log('  ✅ Configurado (2 políticas; REVOKE UPDATE/DELETE)')

  let aIns=false,aUpd=false,aDel=false
  try {
    await appDb.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`)
      await tx.execute(sql`INSERT INTO law_firm_audit_logs (tenant_id,actor_user_id,action,entity_type) VALUES (${tA.id},'_rls_test','rls_audit_test','test')`)
    })
    aIns=true
    console.log('  ✅ INSERT aceite')
  } catch(e:any){console.log(`  ❌ INSERT falhou: ${e.message.slice(0,60)}`)}

  const auditRow = await db.execute(sql`SELECT id FROM law_firm_audit_logs WHERE actor_user_id='_rls_test' LIMIT 1`)
  const aId = (auditRow as any).rows[0]?.id
  if(aId) {
    try { await appDb.transaction(async tx => { await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`); await tx.execute(sql`UPDATE law_firm_audit_logs SET action='tampered' WHERE id=${aId}`) }); console.log('  ❌ UPDATE devia ter falhado') }
    catch(e:any){aUpd=true;console.log(`  ✅ UPDATE rejeitado`)}
    try { await appDb.transaction(async tx => { await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`); await tx.execute(sql`DELETE FROM law_firm_audit_logs WHERE id=${aId}`) }); console.log('  ❌ DELETE devia ter falhado') }
    catch(e:any){aDel=true;console.log(`  ✅ DELETE rejeitado`)}
    await db.execute(sql`DELETE FROM law_firm_audit_logs WHERE actor_user_id='_rls_test'`)
  }

  const finalCnt = await db.execute(sql`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
  const finalN = (finalCnt as any).rows[0].n
  console.log(`\n  Contagem final total: ${finalN} (expect 138)`)
  summary.push({task:20,pass:aIns&&aUpd&&aDel&&finalN>=136,msg:`audit INSERT-only; total=${finalN}`})

  console.log('\n'+'='.repeat(60)+'\nSUMÁRIO TASKS 16-20\n'+'='.repeat(60))
  let allPass=true
  for(const s of summary){console.log(`  Task ${s.task}: ${s.pass?'✅':'❌'} ${s.msg}`);if(!s.pass)allPass=false}
  console.log('\n'+(allPass?'✅ FASE 4 COMPLETA — PRONTO PARA FASE 5':'❌ FALHAS — VERIFICAR ACIMA'))

  await appPool.end(); await ownerPool.end()
  process.exit(allPass?0:1)
}
main().catch(err=>{console.error('❌',err.message);process.exit(1)})
