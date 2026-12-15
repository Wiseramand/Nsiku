import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../.env.local') });
const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

async function run() {
  console.log('=== CORREÇÃO: FORCE ROW LEVEL SECURITY ===\n');
  console.log('Causa: neondb_owner tem BYPASSRLS=true');
  console.log('Solução: ALTER TABLE ... FORCE ROW LEVEL SECURITY impõe RLS mesmo para BYPASSRLS\n');

  // Aplicar FORCE ROW LEVEL SECURITY na tabela piloto
  await sql`ALTER TABLE law_firm_departments FORCE ROW LEVEL SECURITY`;
  console.log('✅ ALTER TABLE law_firm_departments FORCE ROW LEVEL SECURITY');

  // Verificar
  const v = await sql`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'law_firm_departments'`;
  console.log(`   relrowsecurity: ${v[0].relrowsecurity} ✅`);
  console.log(`   relforcerowsecurity: ${v[0].relforcerowsecurity} ${v[0].relforcerowsecurity ? '✅' : '❌'}\n`);

  // Criar dept de teste em Tenant A
  const tenants = await sql`SELECT id, name FROM law_firms LIMIT 2`;
  const tenantA = tenants[0];
  const tenantB = tenants[1];
  const deptId = 'cccccccc-0000-4000-8000-000000000001';

  await sql`SELECT set_config('app.tenant_id', ${tenantA.id}, false)`;
  await sql`INSERT INTO law_firm_departments (id, tenant_id, name, code, status)
    VALUES (${deptId}, ${tenantA.id}, 'Dept Teste RLS', 'DTR', 'active')
    ON CONFLICT DO NOTHING`;
  console.log(`✅ Dept de teste criado em Tenant A: ${tenantA.name}`);

  // Task 14: Tenant A vê o seu próprio dept
  const deptsA = await sql`SELECT id FROM law_firm_departments WHERE id = ${deptId}`;
  const t14ok = deptsA.length === 1;
  console.log(`\n[Task 14] Tenant A vê o seu próprio dept: ${deptsA.length} row (expect 1) ${t14ok ? '✅' : '❌'}`);

  // Task 15: Tenant B NÃO vê dept de Tenant A
  await sql`SELECT set_config('app.tenant_id', ${tenantB.id}, false)`;
  const deptsB = await sql`SELECT id FROM law_firm_departments WHERE id = ${deptId}`;
  const t15ok = deptsB.length === 0;
  console.log(`[Task 15] Tenant B vê dados de Tenant A: ${deptsB.length} rows (expect 0) ${t15ok ? '✅ ISOLAMENTO OK' : '❌ ISOLAMENTO FALHOU'}`);

  // Sem contexto: usar UUID impossível (não string vazia)
  await sql`SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000000', false)`;
  const noCtx = await sql`SELECT COUNT(*)::int AS n FROM law_firm_departments WHERE id = ${deptId}`;
  const noCtxOk = noCtx[0].n === 0;
  console.log(`[Task 15] Contexto UUID falso → ${noCtx[0].n} rows (expect 0) ${noCtxOk ? '✅ fail-closed' : '❌'}`);

  // Limpeza
  await sql`SELECT set_config('app.tenant_id', ${tenantA.id}, false)`;
  await sql`DELETE FROM law_firm_departments WHERE id = ${deptId}`;
  console.log('\n🧹 Departamento de teste removido');

  const allPass = t14ok && t15ok && noCtxOk;
  console.log('\n' + (allPass
    ? '✅ TASKS 13-15 COMPLETAS COM FORCE RLS — PRONTO PARA TASK 16'
    : '❌ AINDA COM PROBLEMAS — INVESTIGAR'));
  process.exit(allPass ? 0 : 1);
}
run().catch(err => { console.error('❌ Erro fatal:', err.message); process.exit(1); });
