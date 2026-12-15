import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

async function createServiceContractsTable() {
  try {
    console.log('ðŸš€ A criar tabela nsiku_service_contracts...\n');
    
    // 1. Criar tabela
    console.log('âš™ï¸  A criar tabela...');
    await sql`
      CREATE TABLE IF NOT EXISTS public.nsiku_service_contracts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL,
        plan_id TEXT NOT NULL REFERENCES public.nsiku_plans(id),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'consumed', 'revoked')),
        firm_id UUID REFERENCES public.law_firms(id),
        activated_by TEXT NOT NULL,
        consumed_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      )
    `;
    console.log('âœ“ Tabela criada\n');
    
    // 2. Criar Ã­ndices
    console.log('âš™ï¸  A criar Ã­ndices...');
    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS nsiku_service_contracts_open_email_idx
        ON public.nsiku_service_contracts (lower(email))
        WHERE status = 'active'
    `;
    
    await sql`
      CREATE INDEX IF NOT EXISTS nsiku_service_contracts_email_idx
        ON public.nsiku_service_contracts (lower(email))
    `;
    console.log('âœ“ Ãndices criados\n');
    
    // 3. Ativar RLS
    console.log('âš™ï¸  A ativar Row Level Security...');
    await sql`ALTER TABLE public.nsiku_service_contracts ENABLE ROW LEVEL SECURITY`;
    await sql`ALTER TABLE public.nsiku_service_contracts FORCE ROW LEVEL SECURITY`;
    console.log('âœ“ RLS ativado\n');
    
    // 4. Verificar
    console.log('ðŸ” A verificar...');
    const check = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = 'nsiku_service_contracts'
    `;
    
    if (check.length > 0) {
      console.log('âœ… Tabela nsiku_service_contracts criada com sucesso!\n');
      
      // Mostrar colunas
      const columns = await sql`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'nsiku_service_contracts'
        ORDER BY ordinal_position
      `;
      
      console.log('Colunas:');
      columns.forEach(c => {
        console.log(`  - ${c.column_name}: ${c.data_type}`);
      });
    } else {
      console.error('âŒ Erro: tabela nÃ£o foi criada');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('âŒ Erro:', error.message);
    console.error(error);
    process.exit(1);
  }
}

createServiceContractsTable();
