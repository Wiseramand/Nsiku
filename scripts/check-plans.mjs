import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

async function checkPlans() {
  try {
    console.log('ðŸ” A verificar planos na base de dados...\n');
    
    const plans = await sql`
      SELECT id, name, is_active, monthly_price_kz, annual_price_kz
      FROM nsiku_plans
      ORDER BY monthly_price_kz
    `;
    
    if (plans.length === 0) {
      console.log('âŒ Nenhum plano encontrado!');
      console.log('Execute: node scripts/seed-dev.ts\n');
    } else {
      console.log(`âœ“ Encontrados ${plans.length} planos:\n`);
      plans.forEach(p => {
        console.log(`  - ${p.id}`);
        console.log(`    Nome: ${p.name}`);
        console.log(`    Activo: ${p.is_active}`);
        console.log(`    Mensal: ${p.monthly_price_kz} Kz`);
        console.log(`    Anual: ${p.annual_price_kz} Kz\n`);
      });
    }
    
  } catch (error) {
    console.error('âŒ Erro:', error.message);
    if (error.message.includes('does not exist')) {
      console.log('\nâš ï¸  Tabela nsiku_plans nÃ£o existe. Execute as migraÃ§Ãµes primeiro.');
    }
    process.exit(1);
  }
}

checkPlans();
