import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

const checks = [];
function pass(task, name, note) { checks.push({ task, name, pass: true, note }); }
function fail(task, name, note) { checks.push({ task, name, pass: false, note }); }

async function run() {
  console.log('✅ Driver Neon serverless iniciado\n');

  // ═══════════════════════════════════════════════════════════════════════
  // TASK 1: Criar app_role
  // ═══════════════════════════════════════════════════════════════════════
  console.log('='.repeat(60));
  console.log('TASK 1: Criar app_role');
  console.log('='.repeat(60));

  const existing = await sql`SELECT rolname, rolsuper, rolcreatedb, rolcanlogin, rolbypassrls FROM pg_roles WHERE rolname = 'app_role'`;

  if (existing.length > 0) {
    const r = existing[0];
    console.log(`⚠️  app_role já existe — verificando privilégios:`);
    console.log(`   rolsuper=${r.rolsuper}  rolcreatedb=${r.rolcreatedb}  rolcanlogin=${r.rolcanlogin}  rolbypassrls=${r.rolbypassrls}`);
    if (!r.rolsuper && !r.rolbypassrls) {
      pass(1, 'app_role exists, non-superuser, no BYPASSRLS', 'already existed');
    } else {
      // Corrigir atributos inseguros
      await sql`ALTER ROLE app_role NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`;
      console.log('✅ app_role corrigida (removidos privilégios inseguros)');
      pass(1, 'app_role corrected', 'removed unsafe privileges');
    }
  } else {
    await sql`
      CREATE ROLE app_role 
      WITH LOGIN 
      PASSWORD ${process.env.APP_ROLE_PASSWORD}
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOBYPASSRLS
    `;
    console.log('✅ app_role criada com sucesso');
    pass(1, 'app_role created');
  }

  await sql`ALTER ROLE app_role SET search_path = public`;

  // Verificação
  const v1 = await sql`SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolcanlogin, rolbypassrls FROM pg_roles WHERE rolname = 'app_role'`;
  const r = v1[0];
  console.log(`\nVerificação Task 1:`);
  console.log(`  rolname:      ${r.rolname}`);
  console.log(`  rolsuper:     ${r.rolsuper}      (expect false) ${!r.rolsuper ? '✅' : '❌'}`);
  console.log(`  rolcreatedb:  ${r.rolcreatedb}      (expect false) ${!r.rolcreatedb ? '✅' : '❌'}`);
  console.log(`  rolcreaterole:${r.rolcreaterole}      (expect false) ${!r.rolcreaterole ? '✅' : '❌'}`);
  console.log(`  rolcanlogin:  ${r.rolcanlogin}       (expect true)  ${r.rolcanlogin ? '✅' : '❌'}`);
  console.log(`  rolbypassrls: ${r.rolbypassrls}      (expect false) ${!r.rolbypassrls ? '✅' : '❌'}`);
  const t1ok = !r.rolsuper && !r.rolbypassrls && r.rolcanlogin;
  if (t1ok) pass(1, 'app_role fully verified: non-superuser, login ok, no BYPASSRLS');
  else fail(1, 'app_role verification failed', JSON.stringify(r));

  // ═══════════════════════════════════════════════════════════════════════
  // TASK 2: Criar funções helper
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('TASK 2: Criar funções helper');
  console.log('='.repeat(60));

  await sql`
    CREATE OR REPLACE FUNCTION current_tenant_id()
    RETURNS uuid AS $$
      SELECT current_setting('app.tenant_id', true)::uuid;
    $$ LANGUAGE sql STABLE
  `;
  console.log('✅ current_tenant_id() criada/actualizada');

  await sql`
    CREATE OR REPLACE FUNCTION validate_tenant_exists(p_tenant_id uuid)
    RETURNS boolean AS $$
      SELECT EXISTS (SELECT 1 FROM law_firms WHERE id = p_tenant_id);
    $$ LANGUAGE sql STABLE
  `;
  console.log('✅ validate_tenant_exists(uuid) criada/actualizada');

  const v2 = await sql`SELECT proname, pronargs FROM pg_proc WHERE proname IN ('current_tenant_id', 'validate_tenant_exists') ORDER BY proname`;
  console.log(`\nVerificação Task 2 — funções criadas (${v2.length}/2):`);
  for (const fn of v2) console.log(`  ✅ ${fn.proname}() — ${fn.pronargs} argumento(s)`);
  if (v2.length === 2) pass(2, 'both helper functions exist'); else fail(2, 'missing functions', `only ${v2.length}/2`);

  // Testar comportamento
  const testNull = await sql`SELECT current_tenant_id() AS result`;
  const isNull = testNull[0].result === null;
  console.log(`\n  current_tenant_id() sem contexto: ${testNull[0].result}  (expect null) ${isNull ? '✅' : '❌'}`);
  if (isNull) pass(2, 'current_tenant_id() returns null without context');
  else fail(2, 'current_tenant_id() should return null without context');

  const testFake = await sql`SELECT validate_tenant_exists('00000000-0000-0000-0000-000000000000'::uuid) AS result`;
  const isFalse = testFake[0].result === false;
  console.log(`  validate_tenant_exists(fake_uuid): ${testFake[0].result}  (expect false) ${isFalse ? '✅' : '❌'}`);
  if (isFalse) pass(2, 'validate_tenant_exists(fake_uuid) returns false');
  else fail(2, 'validate_tenant_exists should return false for unknown UUID');

  // ═══════════════════════════════════════════════════════════════════════
  // TASK 3: GRANT em law_firms, law_firm_memberships
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('TASK 3: GRANT em law_firms, law_firm_memberships');
  console.log('='.repeat(60));

  await sql`GRANT USAGE ON SCHEMA public TO app_role`;
  console.log('✅ GRANT USAGE ON SCHEMA public TO app_role');
  await sql`GRANT SELECT ON law_firms TO app_role`;
  console.log('✅ GRANT SELECT ON law_firms');
  await sql`GRANT SELECT ON law_firm_memberships TO app_role`;
  console.log('✅ GRANT SELECT ON law_firm_memberships');

  const v3 = await sql`
    SELECT table_name, privilege_type FROM information_schema.table_privileges 
    WHERE grantee = 'app_role' AND table_name IN ('law_firms', 'law_firm_memberships')
    ORDER BY table_name
  `;
  console.log(`\nVerificação Task 3:`);
  for (const p of v3) console.log(`  ✅ ${p.table_name}: ${p.privilege_type}`);
  const t3 = v3.some(p => p.table_name === 'law_firms') && v3.some(p => p.table_name === 'law_firm_memberships');
  if (t3) pass(3, 'SELECT on law_firms + law_firm_memberships confirmed');
  else fail(3, 'missing GRANT', v3.map(p => p.table_name).join(',') || 'none');

  // ═══════════════════════════════════════════════════════════════════════
  // TASK 4: GRANT em law_firm_roles, law_firm_audit_logs
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('TASK 4: GRANT em law_firm_roles, law_firm_audit_logs');
  console.log('='.repeat(60));

  await sql`GRANT SELECT ON law_firm_roles TO app_role`;
  console.log('✅ GRANT SELECT ON law_firm_roles');
  await sql`GRANT SELECT ON law_firm_audit_logs TO app_role`;
  console.log('✅ GRANT SELECT ON law_firm_audit_logs');

  const v4all = await sql`
    SELECT table_name, privilege_type FROM information_schema.table_privileges 
    WHERE grantee = 'app_role' ORDER BY table_name, privilege_type
  `;
  console.log(`\nVerificação Task 4 — todos os privilégios actuais de app_role:`);
  for (const p of v4all) console.log(`  ${p.table_name}: ${p.privilege_type}`);
  const t4 = v4all.some(p => p.table_name === 'law_firm_roles') &&
             v4all.some(p => p.table_name === 'law_firm_audit_logs');
  if (t4) pass(4, 'SELECT on law_firm_roles + law_firm_audit_logs confirmed');
  else fail(4, 'missing GRANT on law_firm_roles or law_firm_audit_logs');

  // ═══════════════════════════════════════════════════════════════════════
  // SUMÁRIO
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('SUMÁRIO — FASE 1 (TASKS 1-4)');
  console.log('='.repeat(60));
  let allPass = true;
  for (const c of checks) {
    const icon = c.pass ? '✅' : '❌';
    const note = c.note ? ` [${c.note}]` : '';
    console.log(`  Task ${c.task}: ${icon} ${c.name}${note}`);
    if (!c.pass) allPass = false;
  }
  console.log('\n' + (allPass
    ? '✅ FASE 1 COMPLETA — TODOS OS CRITÉRIOS SATISFEITOS — PRONTO PARA FASE 2'
    : '❌ FASE 1 COM ERROS — CORRIGIR ANTES DE AVANÇAR'));
  process.exit(allPass ? 0 : 1);
}

run().catch(err => {
  console.error('\n❌ Erro fatal:', err.message);
  process.exit(1);
});
