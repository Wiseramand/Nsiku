import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

async function seedPlans() {
  try {
    console.log('ðŸŒ± A inserir planos NSIKU...\n');
    
    const plans = [
      {
        id: 'essencial',
        name: 'Essencial',
        description: 'Para advogados individuais e escritÃ³rios pequenos',
        monthly_price_kz: 25000,
        annual_price_kz: 250000,
        user_limit: 3,
        storage_limit_mb: 10240, // 10 GB
        ai_monthly_limit: 50,
        included_modules: ['cases', 'clients', 'documents', 'calendar'],
        is_active: true,
      },
      {
        id: 'profissional',
        name: 'Profissional',
        description: 'Para escritÃ³rios em crescimento com necessidades avanÃ§adas',
        monthly_price_kz: 50000,
        annual_price_kz: 500000,
        user_limit: 10,
        storage_limit_mb: 51200, // 50 GB
        ai_monthly_limit: 200,
        included_modules: ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks'],
        is_active: true,
      },
      {
        id: 'corporativo',
        name: 'Corporativo',
        description: 'Para escritÃ³rios estabelecidos com mÃºltiplos departamentos',
        monthly_price_kz: 100000,
        annual_price_kz: 1000000,
        user_limit: 30,
        storage_limit_mb: 204800, // 200 GB
        ai_monthly_limit: 1000,
        included_modules: ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks', 'portal'],
        is_active: true,
      },
      {
        id: 'enterprise',
        name: 'Enterprise',
        description: 'SoluÃ§Ã£o completa para grandes escritÃ³rios e departamentos jurÃ­dicos',
        monthly_price_kz: 250000,
        annual_price_kz: 2500000,
        user_limit: null,
        storage_limit_mb: 1024000, // 1 TB
        ai_monthly_limit: null,
        included_modules: ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks', 'portal', 'intelligence'],
        is_active: true,
      },
    ];
    
    for (const plan of plans) {
      console.log(`âš™ï¸  A inserir plano: ${plan.name}...`);
      
      await sql`
        INSERT INTO nsiku_plans (
          id, name, description, monthly_price_kz, annual_price_kz,
          user_limit, storage_limit_mb, ai_monthly_limit, included_modules, is_active
        )
        VALUES (
          ${plan.id}, ${plan.name}, ${plan.description}, 
          ${plan.monthly_price_kz}, ${plan.annual_price_kz},
          ${plan.user_limit}, ${plan.storage_limit_mb}, ${plan.ai_monthly_limit},
          ${JSON.stringify(plan.included_modules)}, ${plan.is_active}
        )
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          description = EXCLUDED.description,
          monthly_price_kz = EXCLUDED.monthly_price_kz,
          annual_price_kz = EXCLUDED.annual_price_kz,
          user_limit = EXCLUDED.user_limit,
          storage_limit_mb = EXCLUDED.storage_limit_mb,
          ai_monthly_limit = EXCLUDED.ai_monthly_limit,
          included_modules = EXCLUDED.included_modules,
          is_active = EXCLUDED.is_active
      `;
      
      console.log(`   âœ“ ${plan.name} inserido`);
    }
    
    console.log('\nâœ… Todos os planos foram inseridos com sucesso!\n');
    
    // Verificar
    const inserted = await sql`
      SELECT id, name, monthly_price_kz, is_active
      FROM nsiku_plans
      ORDER BY monthly_price_kz
    `;
    
    console.log(`ðŸ“‹ Planos disponÃ­veis (${inserted.length}):`);
    inserted.forEach(p => {
      console.log(`  âœ“ ${p.id} - ${p.name} (${p.monthly_price_kz.toLocaleString()} Kz/mÃªs)`);
    });
    
    console.log('\nðŸŒ URLs de checkout:');
    inserted.forEach(p => {
      console.log(`  http://localhost:3000/contratar/${p.id}`);
    });
    console.log('');
    
  } catch (error) {
    console.error('âŒ Erro:', error.message);
    console.error(error);
    process.exit(1);
  }
}

seedPlans();
