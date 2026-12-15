import { neonConfig, Pool } from '@neondatabase/serverless';
import ws from 'ws';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../.env.local') });

neonConfig.webSocketConstructor = ws;

// Usar DATABASE_URL_UNPOOLED para conexão directa (necessário para DDL e set_config)
const pool = new Pool({ connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED });

const checks = [];
function pass(id, msg) { checks.push({ id, pass: true, msg }); console.log(`  ✅ ${msg}`); }
function fail(id, msg) { checks.push({ id, pass: false, msg }); console.log(`  ❌ ${msg}`); }

async function run() {
  const client = await pool.connect();

  try {
    // Buscar tenants reais
    const { rows: tenants } = await client.query(`SELECT id, name FROM law_firms LIMIT 2`);
    const tenantA = tenants[0];
    const tenantB = tenants[1] ?? { id: '00000000-0000-0000-0000-000000000099', name: 'Phantom B' };
    console.log(`Tenants: A=${tenantA.name}, B=${tenantB.name}\n`);

    // Criar dept de teste
    const deptId = 'cccccccc-0000-4000-8000-000000000001';
    await client.query(`SELECT set_config('app.tenant_id', $1, false)`, [tenantA.id]);
    await client.query(
      `INSERT INTO law_firm_departments (id, tenant_id, name, code, status)
       VALUES ($1, $2, 'Dept Teste RLS', 'DTR', 'active') ON CONFLICT DO NOTHING`,
      [deptId, tenantA.id]
    );
    console.log(`✅ Dept de teste criado (tenantA)`);

    // ═══════════════════════════════════════════════════
    // TASK 14: Tenant A vê o seu próprio dept
    // ═══════════════════════════════════════════════════
    console.log('\n[Task 14] Tenant A vê o seu próprio dept:');
    await client.query(`SELECT set_config('app.tenant_id', $1, false)`, [tenantA.id]);
    const { rows: deptsA } = await client.query(`SELECT id FROM law_firm_departments WHERE id = $1`, [deptId]);
    const t14ok = deptsA.length === 1;
    console.log(`  Rows: ${deptsA.length} (expect 1) ${t14ok ? '✅' : '❌'}`);
    if (t14ok) pass(14, 'Tenant A consegue SELECT dos seus próprios dados');
    else fail(14, 'Tenant A NÃO consegue SELECT — problema RLS');

    // ═══════════════════════════════════════════════════
    // TASK 15: Tenant B NÃO vê dept de Tenant A
    // ═══════════════════════════════════════════════════
    console.log('\n[Task 15] Tenant B NÃO vê dados de Tenant A:');
    await client.query(`SELECT set_config('app.tenant_id', $1, false)`, [tenantB.id]);
    const { rows: deptsB } = await client.query(`SELECT id FROM law_firm_departments WHERE id = $1`, [deptId]);
    const t15ok = deptsB.length === 0;
    console.log(`  Rows: ${deptsB.length} (expect 0) ${t15ok ? '✅ ISOLAMENTO OK' : '❌ ISOLAMENTO FALHOU'}`);
    if (t15ok) pass(15, 'Tenant B NÃO vê dados de Tenant A — isolamento verificado');
    else fail(15, `FALHA DE ISOLAMENTO: Tenant B viu ${deptsB.length} rows`);

    // Sem contexto (NULL) → 0 rows
    console.log('\n[Task 15] Sem contexto (UUID inexistente):');
    await client.query(`SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000000', false)`);
    const { rows: noCtx } = await client.query(`SELECT COUNT(*)::int AS n FROM law_firm_departments WHERE id = $1`, [deptId]);
    const noCtxOk = noCtx[0].n === 0;
    console.log(`  Rows: ${noCtx[0].n} (expect 0) ${noCtxOk ? '✅ fail-closed' : '❌'}`);
    if (noCtxOk) pass(15, 'Contexto UUID inexistente → 0 rows (fail-closed)');
    else fail(15, 'Falha no fail-closed test');

  } finally {
    // Limpeza
    const { rows: tenants } = await pool.query(`SELECT id FROM law_firms LIMIT 1`);
    if (tenants.length) {
      await pool.query(`SELECT set_config('app.tenant_id', $1, false)`, [tenants[0].id]);
      await pool.query(`DELETE FROM law_firm_departments WHERE id = 'cccccccc-0000-4000-8000-000000000001'`);
      console.log('\n🧹 Dados de teste removidos');
    }
    client.release();
    await pool.end();
  }

  // Sumário
  console.log('\n' + '='.repeat(60));
  let allPass = true;
  for (const c of checks) {
    const icon = c.pass ? '✅' : '❌';
    console.log(`  Task ${c.id}: ${icon} ${c.msg}`);
    if (!c.pass) allPass = false;
  }
  console.log('\n' + (allPass
    ? '✅ TASKS 13-15 COMPLETAS — PRONTO PARA Task 16'
    : '❌ FALHA — NÃO AVANÇAR'));
  process.exit(allPass ? 0 : 1);
}
run().catch(err => { console.error('❌ Erro fatal:', err.message, err.stack?.split('\n')[1]); process.exit(1); });
