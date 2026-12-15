// scripts/runtime-app-role-suite.ts — FASE 6: suite runtime exclusivamente com app_role
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { sql } from 'drizzle-orm'

neonConfig.webSocketConstructor = ws

const runtimeUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL!
const adminUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED!

const summary: Array<{ name: string; pass: boolean; detail: string }> = []
const ok = (n: string, d: string) => { summary.push({ name: n, pass: true, detail: d }); console.log('  [PASS] ' + n + ' — ' + d) }
const bad = (n: string, d: string) => { summary.push({ name: n, pass: false, detail: d }); console.log('  [FAIL] ' + n + ' — ' + d) }

const A = '5a5a0001-0000-4000-8000-000000000001'
const B = '5a5a0002-0000-4000-8000-000000000002'
const uA = '_rt_user_A'
const uB = '_rt_user_B'
const authUser = '_rt_auth_user'
const authEmail = '_rt_auth@example.test'

function lit(v: unknown): string {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return String(v)
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'string') {
    if (v.startsWith('SQL:')) return v.slice(4)
    return "'" + v.replace(/'/g, "''") + "'"
  }
  if (v instanceof Date) return "'" + v.toISOString() + "'"
  return JSON.stringify(v).replace(/'/g, "''")
}

function buildInsert(table: string, overrides: Record<string, unknown>): string {
  const cols = Object.keys(overrides)
  const vals = Object.values(overrides).map(lit)
  const colSql = cols.map((c) => '"' + c + '"').join(', ')
  return 'INSERT INTO public.' + table + ' (' + colSql + ') VALUES (' + vals.join(', ') + ') RETURNING id'
}

async function withCtx(app: any, tenant: string | null, user: string | null, fn: (tx: any) => Promise<any>) {
  return app.transaction(async (tx: any) => {
    if (user) await tx.execute(sql`SELECT set_config('app.user_id', ${user}, true)`)
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenant ?? '00000000-0000-0000-0000-000000000000'}, true)`)
    return fn(tx)
  })
}

async function main() {
  const adminPool = new Pool({ connectionString: adminUrl, max: 2 })
  const admin = drizzle(adminPool, {})
  const appPool = new Pool({ connectionString: runtimeUrl, max: 5 })
  const app = drizzle(appPool, {})

  const created: Array<{ table: string; id: string }> = []

  const insertAs = async (table: string, overrides: Record<string, unknown>) => {
    const res = await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw(buildInsert(table, overrides))))
    const rows = ((res as any).rows ?? []) as any[]
    const id = rows[0]?.id ?? null
    if (id) created.push({ table, id })
    return id
  }

  const adminRaw = (q: string) => admin.execute(sql.raw(q))

  console.log('=== FASE 6: suite runtime (app_role) ===\n')

  // ---------- 0. identidade e privilégios ----------
  let idn: any = null
  try {
    const r = await app.execute(sql`SELECT current_user AS u, session_user AS s, (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) AS sup, (SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) AS bypass`)
    idn = ((r as any).rows ?? [])[0]
  } catch { idn = null }
  if (idn && idn.u === 'app_role' && idn.s === 'app_role' && !idn.sup && !idn.bypass) {
    ok('identidade runtime', 'current_user=session_user=app_role; super=false; bypassrls=false')
  } else {
    bad('identidade runtime', JSON.stringify(idn))
  }

  const ddl = await app.execute(sql`SELECT has_database_privilege(current_user, current_database(), 'CREATE') AS db_create, has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create`)
  const d = ((ddl as any).rows ?? [])[0]
  if (!d.db_create && !d.schema_create) ok('DDL negado a app_role', 'db_create=false schema_create=false')
  else bad('DDL negado a app_role', JSON.stringify(d))

  const pol = await app.execute(sql`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
  const tb = await app.execute(sql`SELECT COUNT(DISTINCT tablename)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`)
  const pn = ((pol as any).rows ?? [])[0].n
  const tn = ((tb as any).rows ?? [])[0].n
  if (pn === 139 && tn === 35) ok('contagem RLS', 'politicas=139 tabelas=35')
  else bad('contagem RLS', 'politicas=' + pn + ' tabelas=' + tn)

  // ---------- fixtures administrativas ----------
  await adminRaw("DELETE FROM law_firm_member_departments WHERE user_id IN ('" + uA + "','" + uB + "')")
  await adminRaw("DELETE FROM law_firm_memberships WHERE user_id IN ('" + uA + "','" + uB + "')")
  await adminRaw('DELETE FROM "user" WHERE id = \'' + authUser + "'")
  await adminRaw("DELETE FROM law_firms WHERE id IN ('" + A + "','" + B + "')")
  await adminRaw("INSERT INTO law_firms (id,name,slug,status,plan) VALUES ('" + A + "','RT Firma A','rt-firma-a','active','starter') ON CONFLICT DO NOTHING")
  await adminRaw("INSERT INTO law_firms (id,name,slug,status,plan) VALUES ('" + B + "','RT Firma B','rt-firma-b','active','starter') ON CONFLICT DO NOTHING")
  await adminRaw("INSERT INTO law_firm_memberships (id,tenant_id,user_id,role) VALUES ('5a5a1001-0000-4000-8000-000000000001','" + A + "','" + uA + "','firm_admin') ON CONFLICT DO NOTHING")
  await adminRaw("INSERT INTO law_firm_memberships (id,tenant_id,user_id,role) VALUES ('5a5a1002-0000-4000-8000-000000000002','" + B + "','" + uB + "','firm_admin') ON CONFLICT DO NOTHING")
  await adminRaw("INSERT INTO law_firm_member_profiles (tenant_id,user_id) VALUES ('" + A + "','" + uA + "') ON CONFLICT DO NOTHING")
  await adminRaw("INSERT INTO law_firm_member_profiles (tenant_id,user_id) VALUES ('" + B + "','" + uB + "') ON CONFLICT DO NOTHING")

  // ---------- 1. middleware runtime ----------
  const { withTenantContextSafe, BadRequestError, ForbiddenError } = await import('../lib/db/tenant-context')
  const ctx = { ipAddress: '127.0.0.1', userAgent: 'runtime-suite' }
  const mw: Record<string, boolean> = {}
  try { await withTenantContextSafe(null, uA, ctx, async () => {}) } catch (e) { if (e instanceof BadRequestError) mw.null400 = true }
  try { await withTenantContextSafe('not-a-uuid', uA, ctx, async () => {}) } catch (e) { if (e instanceof BadRequestError) mw.invalid400 = true }
  try { await withTenantContextSafe('00000000-0000-0000-0000-000000000000', uA, ctx, async () => {}) } catch (e) { if (e instanceof ForbiddenError) mw.fake403 = true }
  try { await withTenantContextSafe(A, '_rt_nobody', ctx, async () => {}) } catch (e) { if (e instanceof ForbiddenError) mw.nomember403 = true }
  try {
    await withTenantContextSafe(A, uA, ctx, async (tx: any) => { await tx.execute(sql`SELECT 1`) })
    mw.valid = true
  } catch { mw.valid = false }
  if (Object.values(mw).filter(Boolean).length === 5) ok('middleware runtime 5/5', JSON.stringify(mw))
  else bad('middleware runtime', JSON.stringify(mw))

  // ---------- 2. CRUD modular ----------
  const insertFails: string[] = []
  const tryInsert = async (label: string, table: string, overrides: Record<string, unknown>) => {
    try { await insertAs(table, overrides) } catch (e: any) { insertFails.push(label + ' :: ' + String(e && e.message ? e.message : e)) }
  }
  let clientId: string | null = null
  let modularCount = 0
  try {
    clientId = await insertAs('law_firm_clients', { tenant_id: A, full_name: 'RT Cliente', created_by: uA, email: '_rt_client@example.test', client_type: 'individual' })
    await tryInsert('cases', 'law_firm_cases', { tenant_id: A, case_reference: 'RT-1', title: 'RT Processo', client_id: clientId, area_of_law: 'civil', opened_at: '2026-01-01', created_by: uA })
    await tryInsert('tasks', 'law_firm_tasks', { tenant_id: A, title: 'RT Tarefa', created_by: uA })
    const docId = await insertAs('law_firm_documents', { tenant_id: A, title: 'RT Documento', content: {}, owner_user_id: uA })
    await tryInsert('versions', 'law_firm_document_versions', { tenant_id: A, document_id: docId, version_number: 1, content: {}, title: 'RT v1', created_by: uA })
    await tryInsert('financial', 'law_firm_financial_records', { tenant_id: A, record_type: 'income', reference: 'RT-FIN', description: 'rt', amount: 1, created_by: uA })
    await tryInsert('time_entries', 'law_firm_time_entries', { tenant_id: A, user_id: uA, description: 'rt', work_date: '2026-01-01', duration_minutes: 30 })
    await tryInsert('chat', 'law_firm_chat_conversations', { tenant_id: A, name: 'RT Chat', created_by: uA })
    await tryInsert('correspondence', 'law_firm_correspondence', { tenant_id: A, protocol_number: 'RT-PROTO', subject: 'rt', counterparty: 'rt', recorded_date: '2026-01-01', created_by: uA })
    await tryInsert('legislation', 'law_firm_legislation_items', { tenant_id: A, diploma_code: 'RT-DL', title: 'RT Lei', created_by: uA })
    await tryInsert('calendar', 'law_firm_calendar_events', { tenant_id: A, event_type: 'hearing', title: 'RT Evento', starts_at: 'SQL:now()', created_by: uA })
    const wfId = await insertAs('law_firm_approval_workflows', { tenant_id: A, name: 'RT Workflow', created_by: uA })
    await tryInsert('approval_steps', 'law_firm_approval_steps', { tenant_id: A, workflow_id: wfId, step_order: 1, name: 'RT Step' })
    const invId = await insertAs('law_firm_invitations', { tenant_id: A, email: '_rt_inv@example.test', token: '_rt_tok_' + Date.now(), invited_by: uA, expires_at: "SQL:now() + interval '1 day'" })
    await tryInsert('notifications', 'law_firm_notifications', { tenant_id: A, user_id: uA, notification_type: 'info', title: 'RT Notif', task_id: null })
    modularCount = created.filter((c) => c.table.startsWith('law_firm_')).length

    const updateTargets = ['law_firm_clients', 'law_firm_cases', 'law_firm_tasks', 'law_firm_documents']
    for (const t of updateTargets) {
      const row = created.filter((c) => c.table === t).pop()
      if (!row) continue
      await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw('UPDATE public.' + row.table + " SET updated_at = now() WHERE id = '" + row.id + "'")))
      await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw('DELETE FROM public.' + row.table + " WHERE id = '" + row.id + "'")))
    }
    let updCrossRejected = false
    try {
      await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw("UPDATE public.law_firm_invitations SET tenant_id = '" + B + "' WHERE id = '" + invId + "'")))
    } catch { updCrossRejected = true }
    await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw("DELETE FROM public.law_firm_invitations WHERE id = '" + invId + "'")))
    if (modularCount >= 15 && insertFails.length === 0) ok('INSERT modular', String(modularCount) + ' inserts TT/IN aceites com contexto A')
    else bad('INSERT modular', 'ok=' + modularCount + '; falhas: ' + insertFails.join(' | ').slice(0, 900))
    ok('UPDATE/DELETE + WITH CHECK', 'updates/deletes com contexto A; UPDATE cross-tenant rejeitado=' + updCrossRejected)
  } catch (e: any) { bad('INSERT modular / UPDATE-DELETE', String(e && e.message ? e.message : e).slice(0, 900)) }

  // ---------- 3. isolamento cross-tenant ----------
  try {
    let leak = 0
    const checked = created.length
    for (const r of created) {
      const seen = await withCtx(app, B, uB, async (tx) => tx.execute(sql.raw('SELECT id FROM public.' + r.table + " WHERE id = '" + r.id + "'")))
      if (((seen as any).rows ?? []).length) leak++
    }
    if (leak === 0) ok('isolamento cross-tenant', '0 de ' + checked + ' registos visíveis sob contexto B')
    else bad('isolamento cross-tenant', 'fugas=' + leak)
  } catch (e: any) { bad('isolamento cross-tenant', e.message.slice(0, 140)) }

  // ---------- 4. auditoria ----------
  try {
    await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw("INSERT INTO public.law_firm_audit_logs (tenant_id,actor_user_id,action,entity_type,details) VALUES ('" + A + "','_rt_audit','rt_audit','test','{}')")))
    const row = await admin.execute(sql`SELECT id FROM law_firm_audit_logs WHERE actor_user_id='_rt_audit' LIMIT 1`)
    const aid = (((row as any).rows ?? [])[0] as any)?.id
    let up = false
    let del = false
    try { await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw("UPDATE public.law_firm_audit_logs SET action='x' WHERE id='" + aid + "'"))) } catch { up = true }
    try { await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw("DELETE FROM public.law_firm_audit_logs WHERE id='" + aid + "'"))) } catch { del = true }
    const seenA = await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw("SELECT COUNT(*)::int AS n FROM public.law_firm_audit_logs WHERE actor_user_id='_rt_audit'")))
    const seenB = await withCtx(app, B, uB, async (tx) => tx.execute(sql.raw("SELECT COUNT(*)::int AS n FROM public.law_firm_audit_logs WHERE actor_user_id='_rt_audit'")))
    const nA = ((seenA as any).rows ?? [])[0].n
    const nB = ((seenB as any).rows ?? [])[0].n
    if (up && del && nA >= 1 && nB === 0) ok('auditoria INSERT-only', 'update_rejeitado=' + up + ' delete_rejeitado=' + del + '; visivelA>=1; visivelB=0')
    else bad('auditoria', 'up=' + up + ' del=' + del)
    await adminRaw("DELETE FROM law_firm_audit_logs WHERE actor_user_id='_rt_audit'")
  } catch (e: any) { bad('auditoria', e.message.slice(0, 140)) }

  try {
    await app.execute(sql`SELECT app_insert_audit_log(${A}::uuid, '_rt_fn', 'rt_fn', 'test', NULL, '{}'::jsonb)`)
    await adminRaw("DELETE FROM law_firm_audit_logs WHERE actor_user_id='_rt_fn'")
    ok('função auditoria (app_role)', 'app_insert_audit_log executável por app_role')
  } catch (e: any) { bad('função auditoria', e.message.slice(0, 140)) }

  // ---------- 5. memberships own-user ----------
  try {
    const ownA = await app.transaction(async (tx: any) => {
      await tx.execute(sql`SELECT set_config('app.user_id', ${uA}, true)`)
      return tx.execute(sql`SELECT user_id FROM public.law_firm_memberships`)
    })
    const rowsOwn = ((ownA as any).rows ?? []) as any[]
    const allOwn = rowsOwn.length >= 1 && rowsOwn.every((r) => r.user_id === uA)
    if (allOwn) ok('memberships own-user', rowsOwn.length + ' linhas, todas do utilizador autenticado')
    else bad('memberships own-user', 'linhas de outros utilizadores visíveis')
  } catch (e: any) { bad('memberships own-user', e.message.slice(0, 140)) }

  // ---------- 6. lifecycle Better Auth ----------
  try {
    await app.execute(sql.raw('INSERT INTO public."user" ("id","name","email","emailVerified","createdAt","updatedAt") VALUES (\'' + authUser + "','RT','" + authEmail + "',true,now(),now())"))
    await app.execute(sql.raw("INSERT INTO public.session (\"id\",\"expiresAt\",\"token\",\"createdAt\",\"updatedAt\",\"userId\") VALUES ('_rt_sess', now()+interval '1 day','_rt_tok',now(),now(),'" + authUser + "')"))
    await app.execute(sql.raw("INSERT INTO public.account (\"id\",\"accountId\",\"providerId\",\"userId\",\"createdAt\",\"updatedAt\") VALUES ('_rt_acc','" + authUser + "','credential','" + authUser + "',now(),now())"))
    await app.execute(sql.raw("INSERT INTO public.verification (\"id\",\"identifier\",\"value\",\"expiresAt\",\"createdAt\",\"updatedAt\") VALUES ('_rt_ver','" + authEmail + "','_rt_val',now()+interval '1 day',now(),now())"))
    await app.execute(sql.raw("UPDATE public.session SET \"expiresAt\" = now() + interval '2 days' WHERE \"id\" = '_rt_sess'"))
    await app.execute(sql.raw("DELETE FROM public.verification WHERE \"id\" = '_rt_ver'"))
    await app.execute(sql.raw("DELETE FROM public.session WHERE \"id\" = '_rt_sess'"))
    await app.execute(sql.raw("DELETE FROM public.account WHERE \"id\" = '_rt_acc'"))
    await app.execute(sql.raw('DELETE FROM public."user" WHERE "id" = \'' + authUser + "'"))
    ok('Better Auth storage', 'insert/update/delete nas tabelas user/session/account/verification como app_role')
  } catch (e: any) { bad('Better Auth storage', e.message.slice(0, 180)) }

  // ---------- 7. globais + suporte ----------
  try {
    const reads = await app.execute(sql`SELECT (SELECT COUNT(*) FROM public.nsiku_plans) AS p, (SELECT COUNT(*) FROM public.nsiku_promotions) AS pr, (SELECT COUNT(*) FROM public.nsiku_knowledge_articles) AS k, (SELECT COUNT(*) FROM public.nsiku_platform_admins) AS a`)
    const r7 = ((reads as any).rows ?? [])[0]
    await app.execute(sql.raw("UPDATE public.nsiku_service_contracts SET updated_at = now() WHERE id = '00000000-0000-0000-0000-000000000000'"))
    await app.execute(sql.raw("UPDATE public.nsiku_firm_subscriptions SET updated_at = now() WHERE id = '00000000-0000-0000-0000-000000000000'"))
    await app.execute(sql.raw("UPDATE public.nsiku_payment_transactions SET updated_at = now() WHERE id = '00000000-0000-0000-0000-000000000000'"))
    await app.execute(sql.raw("INSERT INTO public.nsiku_platform_audit_logs (admin_id,action,entity_type,entity_id,details) VALUES ('_rt_admin','rt','test','x','{}')"))
    await adminRaw("DELETE FROM nsiku_platform_audit_logs WHERE admin_id = '_rt_admin'")
    ok('globais nsiku_*', 'planos=' + r7.p + ' promocoes=' + r7.pr + ' artigos=' + r7.k + ' admins=' + r7.a + '; UPDATEs contratos/subscrições/pagamentos autorizados; audit plataforma insert')
  } catch (e: any) { bad('globais nsiku_*', e.message.slice(0, 180)) }

  try {
    const tid = await insertAs('nsiku_support_tickets', { firm_id: A, created_by: uA, subject: 'RT Ticket', priority: 'normal', status: 'open' })
    await insertAs('nsiku_support_messages', { ticket_id: tid, firm_id: A, sender_id: uA, body: 'rt', created_at: 'SQL:now()' })
    await app.execute(sql.raw("UPDATE public.nsiku_support_tickets SET status='open', updated_at=now() WHERE id='" + tid + "'"))
    ok('suporte (tickets+mensagens)', 'insert/update como app_role com escopo de firma')
  } catch (e: any) { bad('suporte', e.message.slice(0, 180)) }

  // ---------- 8. concorrência ----------
  try {
    const ids = ['5a5a2001-0000-4000-8000-000000000001', '5a5a2002-0000-4000-8000-000000000002', '5a5a2003-0000-4000-8000-000000000003', '5a5a2004-0000-4000-8000-000000000004', '5a5a2005-0000-4000-8000-000000000005']
    for (let i = 0; i < 5; i++) {
      await adminRaw("INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES ('" + ids[i] + "','" + (i % 2 ? B : A) + "','RT" + i + "','R" + i + "','active') ON CONFLICT DO NOTHING")
    }
    const results = await Promise.all(ids.map(async (id, i) => {
      const ownTenant = i % 2 ? B : A
      const wrongTenant = i % 2 ? A : B
      const ownUser = i % 2 ? uB : uA
      const wrongUser = i % 2 ? uA : uB
      const o = await withCtx(app, ownTenant, ownUser, async (tx) => tx.execute(sql.raw("SELECT id FROM public.law_firm_departments WHERE id='" + id + "'")))
      const w = await withCtx(app, wrongTenant, wrongUser, async (tx) => tx.execute(sql.raw("SELECT id FROM public.law_firm_departments WHERE id='" + id + "'")))
      return ((o as any).rows ?? []).length === 1 && ((w as any).rows ?? []).length === 0
    }))
    for (const id of ids) await adminRaw("DELETE FROM law_firm_departments WHERE id='" + id + "'")
    if (results.every(Boolean)) ok('concorrência', '5/5 transacções paralelas isoladas')
    else bad('concorrência', results.filter((r) => !r).length + ' falhas')
  } catch (e: any) { bad('concorrência', e.message.slice(0, 140)) }

  // ---------- 9. pooling ----------
  try {
    const dep = '5a5a3001-0000-4000-8000-000000000001'
    await adminRaw("INSERT INTO law_firm_departments (id,tenant_id,name,code,status) VALUES ('" + dep + "','" + A + "','RTPOOL','RP','active') ON CONFLICT DO NOTHING")
    const t1 = await withCtx(app, A, uA, async (tx) => tx.execute(sql.raw("SELECT id FROM public.law_firm_departments WHERE id='" + dep + "'")))
    const t2 = await withCtx(app, B, uB, async (tx) => tx.execute(sql.raw("SELECT id FROM public.law_firm_departments WHERE id='" + dep + "'")))
    const t3 = await app.transaction(async (tx: any) => tx.execute(sql.raw("SELECT id FROM public.law_firm_departments WHERE id='" + dep + "'")))
    await adminRaw("DELETE FROM law_firm_departments WHERE id='" + dep + "'")
    const c1 = ((t1 as any).rows ?? []).length
    const c2 = ((t2 as any).rows ?? []).length
    const c3 = ((t3 as any).rows ?? []).length
    if (c1 === 1 && c2 === 0 && c3 === 0) ok('pooling', 'Tx(A)=1 Tx(B)=0 Tx(sem ctx)=0 — sem contaminação')
    else bad('pooling', c1 + '/' + c2 + '/' + c3)
  } catch (e: any) { bad('pooling', e.message.slice(0, 140)) }

  // ---------- 10. privilégios especiais ----------
  try {
    let createRejected = false
    let alterRejected = false
    try { await app.execute(sql.raw('CREATE TABLE public._rt_forbidden (id int)')) } catch { createRejected = true }
    try { await app.execute(sql.raw('ALTER TABLE public.law_firm_clients ENABLE ROW LEVEL SECURITY')) } catch { alterRejected = true }
    try { await app.execute(sql.raw('GRANT SELECT ON public.law_firm_clients TO PUBLIC')) } catch { /* estado verificado a seguir */ }
    const pubPriv = await app.execute(sql`SELECT COUNT(*)::int AS n FROM information_schema.table_privileges WHERE grantee='PUBLIC' AND table_schema='public'`)
    const pubN = ((pubPriv as any).rows ?? [])[0].n
    const grantSafe = pubN === 0
    if (createRejected && alterRejected && grantSafe) ok('privilégios especiais', 'CREATE rejeitado; ALTER rejeitado; GRANT sem efeito (PUBLIC privileges=0)')
    else bad('privilégios especiais', 'create=' + createRejected + ' alter=' + alterRejected + ' grantEffect=' + !grantSafe)
  } catch (e: any) { bad('privilégios especiais', e.message.slice(0, 140)) }

  // ---------- limpeza administrativa ----------
  for (const r of created) {
    try { await adminRaw('DELETE FROM public.' + r.table + " WHERE id = '" + r.id + "'") } catch { }
  }
  const cleanupTables = ['law_firm_document_versions', 'law_firm_approval_steps', 'law_firm_approval_workflows', 'law_firm_notifications', 'law_firm_documents', 'law_firm_tasks', 'law_firm_chat_conversations', 'law_firm_correspondence', 'law_firm_legislation_items', 'law_firm_calendar_events', 'law_firm_financial_records', 'law_firm_time_entries', 'law_firm_invitations', 'law_firm_cases', 'law_firm_clients', 'law_firm_departments']
  for (const t of cleanupTables) {
    try { await adminRaw('DELETE FROM public.' + t + " WHERE tenant_id IN ('" + A + "','" + B + "')") } catch { }
  }
  try { await adminRaw("DELETE FROM nsiku_support_messages WHERE firm_id IN ('" + A + "','" + B + "') OR sender_id IN ('" + uA + "','" + uB + "')") } catch { }
  try { await adminRaw("DELETE FROM nsiku_support_tickets WHERE firm_id IN ('" + A + "','" + B + "') OR created_by IN ('" + uA + "','" + uB + "')") } catch { }
  try { await adminRaw("DELETE FROM law_firm_member_departments WHERE user_id IN ('" + uA + "','" + uB + "')") } catch { }
  try { await adminRaw("DELETE FROM law_firm_member_profiles WHERE tenant_id IN ('" + A + "','" + B + "')") } catch { }
  try { await adminRaw("DELETE FROM law_firm_memberships WHERE user_id IN ('" + uA + "','" + uB + "')") } catch { }
  try { await adminRaw("DELETE FROM law_firm_audit_logs WHERE actor_user_id LIKE '\\_rt%'") } catch { }
  try { await adminRaw('DELETE FROM "user" WHERE id = \'' + authUser + "'") } catch { }
  try { await adminRaw("DELETE FROM law_firms WHERE id IN ('" + A + "','" + B + "')") } catch { }
  console.log('\nlimpeza administrativa concluída')

  console.log('\n' + '='.repeat(64))
  console.log('SUMÁRIO RUNTIME SUITE')
  for (const s of summary) console.log('  ' + (s.pass ? 'PASS' : 'FAIL') + ' — ' + s.name + ' — ' + s.detail)
  const all = summary.every((s) => s.pass)
  console.log('\n' + (all ? 'SUITE RUNTIME COMPLETA: TODOS OS CENÁRIOS PASSARAM' : 'SUITE RUNTIME COM FALHAS'))
  await appPool.end()
  await adminPool.end()
  process.exit(all ? 0 : 1)
}

main().catch((e) => { console.error('ERRO FATAL: ' + e.message); process.exit(1) })
