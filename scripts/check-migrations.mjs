import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

async function checkMigrations() {
  try {
    console.log('ðŸ” A verificar migraÃ§Ãµes aplicadas...\n');
    
    // 1. Verificar tabela de migraÃ§Ãµes
    const migrations = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = '__drizzle_migrations'
    `;
    
    if (migrations.length === 0) {
      console.log('âŒ Tabela __drizzle_migrations nÃ£o encontrada');
      console.log('As migraÃ§Ãµes nunca foram executadas!');
      console.log('\nExecute: pnpm drizzle-kit push');
      return;
    }
    
    console.log('âœ“ Tabela de migraÃ§Ãµes encontrada');
    
    // 2. Listar migraÃ§Ãµes aplicadas
    const applied = await sql`
      SELECT * FROM __drizzle_migrations 
      ORDER BY created_at
    `;
    
    console.log(`\nðŸ“‹ MigraÃ§Ãµes aplicadas (${applied.length}):`);
    applied.forEach((m, i) => {
      console.log(`  ${i + 1}. ${m.hash} - ${new Date(m.created_at).toISOString()}`);
    });
    
    // 3. Verificar se nsiku_service_contracts existe
    console.log('\nðŸ” A verificar tabela nsiku_service_contracts...');
    const tables = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = 'nsiku_service_contracts'
    `;
    
    if (tables.length === 0) {
      console.log('âŒ Tabela nsiku_service_contracts NÃƒO EXISTE');
      console.log('\nSoluÃ§Ã£o: execute pnpm drizzle-kit push');
    } else {
      console.log('âœ“ Tabela nsiku_service_contracts existe');
      
      // Mostrar colunas
      const columns = await sql`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'nsiku_service_contracts'
        ORDER BY ordinal_position
      `;
      
      console.log('\nColunas:');
      columns.forEach(c => {
        console.log(`  - ${c.column_name}: ${c.data_type}`);
      });
    }
    
    // 4. Verificar todas as tabelas nsiku_*
    console.log('\nðŸ“Š Todas as tabelas nsiku_* na base de dados:');
    const nsikuTables = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name LIKE 'nsiku_%'
      ORDER BY table_name
    `;
    
    if (nsikuTables.length === 0) {
      console.log('  (nenhuma encontrada)');
    } else {
      nsikuTables.forEach(t => {
        console.log(`  - ${t.table_name}`);
      });
    }
    
  } catch (error) {
    console.error('Erro:', error.message);
    process.exit(1);
  }
}

checkMigrations();
