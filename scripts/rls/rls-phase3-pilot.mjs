import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../.env.local') });
const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

const checks = [];
function pass(id, msg) { checks.push({ id, pass: true, msg }); console.log(`  ✅ ${msg}`); }
function fail(id, msg) { checks.push({ id, pass: false, msg }); console.log(`  ❌ ${msg}`); }

async function run() {
  // ══════════════════════════════════════════════════════════════════
  // TASK 13: Ativar RLS em law_firm_departments (tabela piloto)
  // ══════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('TASK 13: ENABLE RLS em law_firm_departments (piloto)');
  console.log('='.repeat(60));

  await sql`ALTER TABLE law_firm_departments ENABLE ROW LEVEL SECURITY`;
  console.log('✅ ENABLE ROW LEVEL SECURITY');

  await sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_select ON law_firm_departments`;
  await sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_insert ON law_firm_departments`;
  await sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_update ON law_firm_departments`;
  await sql`DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_delete ON law_firm_departments`;
  console.log('✅ DROP POLICY IF EXISTS (idempotente)');

  await sql`CREATE POLICY tenant_isolation_law_firm_departments_select ON law_firm_departments FOR SELECT USING (tenant_id = current_tenant_id())`;
  await sql`CREATE POLICY tenant_isolation_law_firm_departments_insert ON law_firm_departments FOR INSERT WITH CHECK (tenant_id = current_tenant_id())`;
  await sql`CREATE POLICY tenant_isolation_law_firm_departments_update ON law_firm_departments FOR UPDATE USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())`;
  await sql`CREATE POLICY tenant_isolation_law_firm_departments_delete ON law_firm_departments FOR DELETE USING (tenant_id = current_tenant_id())`;
  console.log('✅ 4 políticas criadas');

  await sql`GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_departments TO app_role`;
  console.log('✅ GRANT SELECT, INSERT, UPDATE, DELETE TO app_role');

  const countRes = await sql`SELECT COUNT(*)::int AS n FROM pg_policies WHERE tablename = 'law_firm_departments' AND policyname LIKE 'tenant_isolation_%'`;
  const policyCount = countRes[0].n;
  console.log(`\nVerificação: ${policyCount} políticas (expect 4) ${policyCount === 4 ? '✅' : '❌'}`);
  if (policyCount === 4) pass(13, 'law_firm_departments: 4 políticas RLS criadas');
  else fail(13, `law_firm_departments: ${policyCount} políticas (expect 4)`);

  // ══════════════════════════════════════════════════════════════════
  // TASK 14: Teste funcional com contexto correcto
  // ══════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('TASK 14: Teste funcional (contexto correcto do tenant)');
  console.log('='.repeat(60));

  const tenants = await sql`SELECT id, name FROM law_firms LIMIT 2`;
  if (tenants.length === 0) {
    console.log('⚠️  Sem tenants na BD — isolamento não pode ser testado; a criar tenant de teste...');
    // Criar tenant de teste
    await sql`INSERT INTO law_firms (id, name, slug, status, plan) VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'Firma Teste A', 'firma-teste-a', 'active', 'starter') ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO law_firms (id, name, slug, status, plan) VALUES ('aaaaaaaa-0000-4000-8000-000000000002', 'Firma Teste B', 'firma-teste-b', 'active', 'starter') ON CONFLICT DO NOTHING`;
    const t = await sql`SELECT id, name FROM law_firms WHERE id IN ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002')`;
    tenants.push(...t);
  }
  const tenantA = tenants[0];
  const tenantB = tenants[1] ?? { id: 'bbbbbbbb-0000-4000-8000-000000000001', name: 'Firma B (phantom)' };
  console.log(`Tenant A: ${tenantA.name} (${tenantA.id})`);
  console.log(`Tenant B: ${tenantB.name} (${tenantB.id})`);

  // Garantir que há um departamento de teste em Tenant A
  const deptId = 'cccccccc-0000-4000-8000-000000000001';
  await sql`INSERT INTO law_firm_departments (id, tenant_id, name, code, status)
    VALUES (${deptId}, ${tenantA.id}, 'Dept Teste RLS', 'DTR', 'active')
    ON CONFLICT DO NOTHING`;

  // SET contexto para Tenant A e SELECT
  await sql`SELECT set_config('app.tenant_id', ${tenantA.id}, false)`;
  const deptsA = await sql`SELECT id, name FROM law_firm_departments WHERE id = ${deptId}`;
  const seesOwnData = deptsA.length === 1 && deptsA[0].id === deptId;
  console.log(`\n  Tenant A vê o seu próprio dept: ${deptsA.length} row (expect 1) ${seesOwnData ? '✅' : '❌'}`);
  if (seesOwnData) pass(14, 'Tenant A consegue SELECT dos seus próprios dados');
  else fail(14, 'Tenant A NÃO consegue SELECT — problema RLS');

  // ══════════════════════════════════════════════════════════════════
  // TASK 15: Teste de isolamento (tenant diferente retorna 0 rows)
  // ══════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('TASK 15: Teste isolamento (contexto de outro tenant)');
  console.log('='.repeat(60));

  // SET contexto para Tenant B
  await sql`SELECT set_config('app.tenant_id', ${tenantB.id}, false)`;
  const deptsB = await sql`SELECT id, name FROM law_firm_departments WHERE id = ${deptId}`;
  const isolated = deptsB.length === 0;
  console.log(`  Tenant B vê dados de Tenant A: ${deptsB.length} rows (expect 0) ${isolated ? '✅ ISOLAMENTO OK' : '❌ ISOLAMENTO FALHOU — VULNERABILIDADE'}`);
  if (isolated) pass(15, 'Tenant B NÃO consegue ver dados de Tenant A — isolamento verificado');
  else fail(15, `FALHA DE ISOLAMENTO: Tenant B viu ${deptsB.length} rows de Tenant A`);

  // Teste extra: SELECT sem contexto → 0 rows
  await sql`SELECT set_config('app.tenant_id', '', false)`;
  const noCtx = await sql`SELECT COUNT(*)::int AS n FROM law_firm_departments WHERE id = ${deptId}`;
  const noCtxOk = noCtx[0].n === 0;
  console.log(`  Sem contexto (vazio): ${noCtx[0].n} rows (expect 0) ${noCtxOk ? '✅' : '❌'}`);
  if (noCtxOk) pass(15, 'Sem contexto → 0 rows (fail-closed)');
  else fail(15, 'Sem contexto deveria retornar 0 rows');

  // Limpeza do dept de teste
  await sql`SELECT set_config('app.tenant_id', ${tenantA.id}, false)`;
  await sql`DELETE FROM law_firm_departments WHERE id = ${deptId}`;
  console.log('\n  🧹 Departamento de teste removido');

  // ══════════════════════════════════════════════════════════════════
  // SUMÁRIO TASKS 13-15
  // ══════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(60));
  console.log('SUMÁRIO — TASKS 13, 14, 15');
  console.log('='.repeat(60));
  let allPass = true;
  for (const c of checks) {
    const icon = c.pass ? '✅' : '❌';
    console.log(`  Task ${c.id}: ${icon} ${c.msg}`);
    if (!c.pass) allPass = false;
  }
  console.log('\n' + (allPass
    ? '✅ TASKS 13-15 COMPLETAS — PRONTO PARA ATIVAR RLS EM BATCH (Task 16)'
    : '❌ FALHA — NÃO AVANÇAR PARA Task 16'));
  process.exit(allPass ? 0 : 1);
}
run().catch(err => { console.error('❌ Erro fatal:', err.message); process.exit(1); });
