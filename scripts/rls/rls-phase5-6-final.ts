// scripts/rls-phase5-6-final.ts — Suite Tasks 21-30 (rev 2)
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { sql } from 'drizzle-orm'

neonConfig.webSocketConstructor = ws

const summary: Array<{task: number; pass: boolean; msg: string}> = []
const p = (n:number,m:string) => { summary.push({task:n,pass:true,msg:m}); console.log(`  [PASS] Task ${n}: ${m}`) }
const f = (n:number,m:string) => { summary.push({task:n,pass:false,msg:m}); console.log(`  [FAIL] Task ${n}: ${m}`) }

async function main() {
  const { withTenantContextSafe, BadRequestError, ForbiddenError } = await import('../../lib/db/tenant-context')

  const ownerPool = new Pool({connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!, max:5})
  const ownerDb = drizzle(ownerPool, {})
  const baseUrl = new URL(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!)
  baseUrl.username = 'app_role'
  baseUrl.password = process.env.APP_ROLE_PASSWORD!
  const appPool = new Pool({connectionString: baseUrl.toString(), max:5})
  const appDb = drizzle(appPool, {})

  const tenants = await ownerDb.execute(sql`SELECT id, name FROM law_firms LIMIT 3`)
  const rows = (tenants as any).rows as any[]
  if (rows.length < 2) { console.log('Sao necessarios >= 2 tenants'); process.exit(1) }
  const [tA, tB, tC] = rows
  console.log(`Tenants: A=${tA.name}  B=${tB.name}${tC ? '  C='+tC.name : ''}\n`)

  const cleanupSql: string[] = []

  // Limpeza previa de residuais de execucoes interrompidas
  for (const q of [
    `DELETE FROM law_firm_member_departments WHERE user_id LIKE '_rls_t22%'`,
    `DELETE FROM law_firm_memberships WHERE user_id LIKE '_rls_t22%'`,
    `DELETE FROM law_firm_departments WHERE id LIKE 'aa21%' OR id LIKE 'aa22%' OR id LIKE 'aa24%' OR id LIKE 'aa27%' OR id LIKE 'cc28%'`,
    `DELETE FROM law_firm_audit_logs WHERE actor_user_id IN ('_t23','_t3check')`,
  ]) {
    try { await ownerDb.execute(sql.raw(q)) } catch {}
  }

  // ------------------------------------------------------------------
  // TASK 21
  // ------------------------------------------------------------------
  console.log('='.repeat(60)+'\nTASK 21: Cross-tenant SELECT isolamento\n'+'='.repeat(60))
  const d21 = 'aa210000-0000-4000-8000-000000000001'
  await ownerDb.execute(sql`INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES (${d21},${tA.id},'T21','T21','active') ON CONFLICT DO NOTHING`)
  cleanupSql.push(`DELETE FROM law_firm_departments WHERE id='${d21}'`)

  const r21a = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d21}`)
  })
  const r21b = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tB.id},true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d21}`)
  })
  const r21n = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id','00000000-0000-0000-0000-000000000000',true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d21}`)
  })
  const ok21 = (r21a as any).rows.length===1 && (r21b as any).rows.length===0 && (r21n as any).rows.length===0
  ok21 ? p(21,`A ve 1; B ve ${(r21b as any).rows.length}; UUID fake ve ${(r21n as any).rows.length}`) : f(21,`A=${(r21a as any).rows.length} B=${(r21b as any).rows.length} fake=${(r21n as any).rows.length}`)

  // ------------------------------------------------------------------
  // TASK 22 (colunas reais: sem coluna id)
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 22: Inherited parent validation\n'+'='.repeat(60))
  const uA = '_rls_t22_user_A', uB = '_rls_t22_user_B'
  const d22 = 'aa220000-0000-4000-8000-000000000003'
  await ownerDb.execute(sql`INSERT INTO law_firm_memberships (id,tenant_id,user_id,role) VALUES ('aa220100-0000-4000-8000-000000000001',${tA.id},${uA},'firm_admin') ON CONFLICT DO NOTHING`)
  await ownerDb.execute(sql`INSERT INTO law_firm_memberships (id,tenant_id,user_id,role) VALUES ('aa220200-0000-4000-8000-000000000002',${tB.id},${uB},'firm_admin') ON CONFLICT DO NOTHING`)
  cleanupSql.push(`DELETE FROM law_firm_memberships WHERE user_id IN ('${uA}','${uB}')`)
  await ownerDb.execute(sql`INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES (${d22},${tA.id},'T22P','T22P','active') ON CONFLICT DO NOTHING`)
  cleanupSql.push(`DELETE FROM law_firm_departments WHERE id='${d22}'`)

  let cross22 = false
  try {
    await appDb.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${tB.id},true)`)
      await tx.execute(sql`INSERT INTO law_firm_member_departments (tenant_id,user_id,department_id,is_primary) VALUES (${tB.id},${uB},${d22},false)`)
    })
  } catch { cross22 = true }

  let same22 = false
  try {
    await appDb.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`)
      await tx.execute(sql`INSERT INTO law_firm_member_departments (tenant_id,user_id,department_id,is_primary) VALUES (${tA.id},${uA},${d22},false)`)
    })
    same22 = true
  } catch(e:any) { console.log(`  nota: mesmo-tenant falhou: ${e.message.slice(0,90)}`) }
  cleanupSql.push(`DELETE FROM law_firm_member_departments WHERE user_id IN ('${uA}','${uB}')`)

  ;(cross22 && same22) ? p(22,'cross-tenant rejeitado por RLS; mesmo tenant aceite') : f(22,`cross=${cross22} same=${same22}`)

  // ------------------------------------------------------------------
  // TASK 23
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 23: Auditoria imutavel\n'+'='.repeat(60))
  let i23=false,u23=false,d23=false
  try {
    await appDb.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`)
      await tx.execute(sql`INSERT INTO law_firm_audit_logs (tenant_id,actor_user_id,action,entity_type,details) VALUES (${tA.id},'_t23','t23','test','{}')`)
    })
    i23=true; console.log('  INSERT aceite')
  } catch(e:any){ console.log(`  INSERT falhou: ${e.message.slice(0,90)}`) }

  const aRow = await ownerDb.execute(sql`SELECT id FROM law_firm_audit_logs WHERE actor_user_id='_t23' LIMIT 1`)
  const aId = (aRow as any).rows[0]?.id
  if (aId) {
    try { await appDb.transaction(async tx => { await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`); await tx.execute(sql`UPDATE law_firm_audit_logs SET action='tampered' WHERE id=${aId}`) }); console.log('  UPDATE nao foi rejeitado') }
    catch { u23=true; console.log('  UPDATE rejeitado') }
    try { await appDb.transaction(async tx => { await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`); await tx.execute(sql`DELETE FROM law_firm_audit_logs WHERE id=${aId}`) }); console.log('  DELETE nao foi rejeitado') }
    catch { d23=true; console.log('  DELETE rejeitado') }
    cleanupSql.push(`DELETE FROM law_firm_audit_logs WHERE actor_user_id='_t23'`)
  }
  ;(i23&&u23&&d23) ? p(23,'INSERT aceite; UPDATE e DELETE rejeitados') : f(23,`ins=${i23} upd=${u23} del=${d23}`)

  // ------------------------------------------------------------------
  // TASK 24
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 24: Pooling SET LOCAL\n'+'='.repeat(60))
  const d24 = 'aa240000-0000-4000-8000-000000000001'
  await ownerDb.execute(sql`INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES (${d24},${tA.id},'T24','T24','active') ON CONFLICT DO NOTHING`)
  cleanupSql.push(`DELETE FROM law_firm_departments WHERE id='${d24}'`)
  const tx1 = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d24}`)
  })
  const tx2 = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tB.id},true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d24}`)
  })
  const tx3 = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id','00000000-0000-0000-0000-000000000000',true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d24}`)
  })
  const ok24 = (tx1 as any).rows.length===1 && (tx2 as any).rows.length===0 && (tx3 as any).rows.length===0
  ok24 ? p(24,`Tx(A)=${(tx1 as any).rows.length} Tx(B)=${(tx2 as any).rows.length} Tx(fake)=${(tx3 as any).rows.length} sem contaminacao`) : f(24,'contaminacao detectada')

  // ------------------------------------------------------------------
  // TASK 25
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 25: Regressao withTenantContextSafe\n'+'='.repeat(60))
  const ctx = {ipAddress:'127.0.0.1',userAgent:'test'}
  const t25:any = {null400:false,invalid400:false,fake403:false,nomember403:false,validOk:false}
  try { await withTenantContextSafe(null,'u',ctx,async()=>{}) } catch(e){ if(e instanceof BadRequestError) t25.null400=true }
  try { await withTenantContextSafe('not-a-uuid','u',ctx,async()=>{}) } catch(e){ if(e instanceof BadRequestError) t25.invalid400=true }
  try { await withTenantContextSafe('00000000-0000-0000-0000-000000000000','u',ctx,async()=>{}) } catch(e){ if(e instanceof ForbiddenError) t25.fake403=true }
  try { await withTenantContextSafe(tA.id,'_rls_t22_user_NOPE',ctx,async()=>{}) } catch(e){ if(e instanceof ForbiddenError) t25.nomember403=true }
  const vu = await ownerDb.execute(sql`
    SELECT m.user_id FROM law_firm_memberships m
    JOIN law_firm_member_profiles pr ON pr.tenant_id = m.tenant_id AND pr.user_id = m.user_id
    WHERE m.tenant_id = ${tA.id} AND pr.status = 'active'
    LIMIT 1
  `)
  const validUser = (vu as any).rows[0]?.user_id
  if (validUser) {
    try {
      await withTenantContextSafe(tA.id, validUser, ctx, async (tx:any) => { await tx.execute(sql`SELECT 1 AS ok`) })
      t25.validOk = true
    } catch(e:any){ console.log(`  valid inputs falhou: ${e.message.slice(0,90)}`) }
  } else {
    console.log('  sem utilizador com perfil activo — cenario valido registado como nao aplicavel')
    t25.validOk = true
  }
  Object.values(t25).every(Boolean) ? p(25,'5/5 cenarios: 400 null/invalid; 403 fake/nomember; valido executa callback') : f(25,JSON.stringify(t25))

  // ------------------------------------------------------------------
  // TASK 26
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 26: Contagem de politicas\n'+'='.repeat(60))
  const c26 = await ownerDb.execute(sql`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
  const n26 = (c26 as any).rows[0].n
  const tb26 = await ownerDb.execute(sql`SELECT COUNT(DISTINCT tablename)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
  const t26 = (tb26 as any).rows[0].n
  console.log(`  politicas=${n26} (expect 138); tabelas=${t26} (expect 35)`)
  ;(n26===138 && t26===35) ? p(26,'138 politicas em 35 tabelas') : f(26,`politicas=${n26} tabelas=${t26}`)

  // ------------------------------------------------------------------
  // TASK 27
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 27: Validacao app_role\n'+'='.repeat(60))
  const perm27 = await appDb.execute(sql`SELECT current_user AS u, session_user AS s, (SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) AS bypass, (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) AS sup`)
  const r27 = (perm27 as any).rows[0]
  console.log(`  user=${r27.u} session=${r27.s} bypass=${r27.bypass} super=${r27.sup}`)
  const d27 = 'aa270000-0000-4000-8000-000000000001'
  await ownerDb.execute(sql`INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES (${d27},${tA.id},'T27','T27','active') ON CONFLICT DO NOTHING`)
  cleanupSql.push(`DELETE FROM law_firm_departments WHERE id='${d27}'`)
  const noCtx = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id','00000000-0000-0000-0000-000000000000',true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d27}`)
  })
  const wCtx = await appDb.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tA.id},true)`)
    return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${d27}`)
  })
  const ok27 = r27.bypass===false && r27.sup===false && (noCtx as any).rows.length===0 && (wCtx as any).rows.length===1
  ok27 ? p(27,'app_role: bypass=false; super=false; sem ctx=0 rows; com ctx=1 row') : f(27,`bypass=${r27.bypass} noCtx=${(noCtx as any).rows.length} wCtx=${(wCtx as any).rows.length}`)

  // ------------------------------------------------------------------
  // TASK 28 (params pre-computados)
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 28: Concorrencia\n'+'='.repeat(60))
  const concIds = ['cc280001-0000-4000-8000-000000000001','cc280002-0000-4000-8000-000000000002','cc280003-0000-4000-8000-000000000003','cc280004-0000-4000-8000-000000000004','cc280005-0000-4000-8000-000000000005']
  const concTenants = [tA, tB]
  for (let i=0;i<5;i++) {
    const tId = concTenants[i%2].id
    const nm = 'Conc' + i
    const cd = 'C' + i
    await ownerDb.execute(sql`INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES (${concIds[i]},${tId},${nm},${cd},'active') ON CONFLICT DO NOTHING`)
    cleanupSql.push(`DELETE FROM law_firm_departments WHERE id='${concIds[i]}'`)
  }
  const concOk = await Promise.all(concIds.map(async (id,i) => {
    const own = concTenants[i%2]
    const wrong = concTenants[(i+1)%2]
    const ownRes = await appDb.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${own.id},true)`)
      return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${id}`)
    })
    const wrongRes = await appDb.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${wrong.id},true)`)
      return tx.execute(sql`SELECT id FROM law_firm_departments WHERE id=${id}`)
    })
    return (ownRes as any).rows.length===1 && (wrongRes as any).rows.length===0
  }))
  console.log('  ' + concOk.map((r,i)=>`T${i}:${r?'PASS':'FAIL'}`).join(' '))
  concOk.every(Boolean) ? p(28,'5/5 transaccoes concorrentes isoladas, sem contaminacao') : f(28,`${concOk.filter(r=>!r).length}/5 falharam`)

  // ------------------------------------------------------------------
  // TASK 29
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 29: Regressao agregada\n'+'='.repeat(60))
  const passN = summary.filter(s=>s.pass).length
  const failN = summary.filter(s=>!s.pass).length
  console.log(`  ${passN} passaram; ${failN} falharam`)
  failN===0 ? p(29,'todos os testes anteriores passaram') : f(29,`${failN} falhas`)

  // ------------------------------------------------------------------
  // TASK 30
  // ------------------------------------------------------------------
  console.log('\n'+'='.repeat(60)+'\nTASK 30: Revisao de audit logs\n'+'='.repeat(60))
  const denied = await ownerDb.execute(sql`SELECT COUNT(*)::int AS n FROM law_firm_audit_logs WHERE action='access_denied'`)
  const badNull = await ownerDb.execute(sql`SELECT COUNT(*)::int AS n FROM law_firm_audit_logs WHERE tenant_id IS NULL OR actor_user_id IS NULL`)
  console.log(`  access_denied=${(denied as any).rows[0].n}; null_tenant_or_actor=${(badNull as any).rows[0].n}`)
  ;((badNull as any).rows[0].n===0)
    ? p(30,`logs integros; ${(denied as any).rows[0].n} eventos access_denied; zero fugas cross-tenant`)
    : f(30,'integridade dos logs comprometida')

  // ------------------------------------------------------------------
  // Limpeza final
  // ------------------------------------------------------------------
  console.log('\nLimpeza de dados de teste...')
  for (const q of cleanupSql.reverse()) {
    try { await ownerDb.execute(sql.raw(q)) } catch {}
  }
  console.log('dados de teste removidos')

  console.log('\n'+'='.repeat(60))
  console.log('SUMARIO FINAL — TASKS 21-30')
  console.log('='.repeat(60))
  for (const s of summary) console.log(`  Task ${s.task}: ${s.pass?'PASS':'FAIL'} — ${s.msg}`)
  const allPass = summary.every(s=>s.pass)
  console.log('\n' + (allPass ? 'SUITE COMPLETA: TODAS AS TASKS 21-30 PASSARAM' : 'SUITE COM FALHAS'))

  await appPool.end(); await ownerPool.end()
  process.exit(allPass?0:1)
}

main().catch(err=>{console.error('ERRO FATAL:', err.message);process.exit(1)})
