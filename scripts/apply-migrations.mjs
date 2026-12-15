import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { migrate } from 'drizzle-orm/neon-http/migrator';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);
const db = drizzle(sql);

async function applyMigrations() {
  try {
    console.log('ðŸš€ A aplicar migraÃ§Ãµes...\n');
    
    await migrate(db, { 
      migrationsFolder: './lib/db/migrations',
      migrationsTable: '__drizzle_migrations'
    });
    
    console.log('âœ… Todas as migraÃ§Ãµes foram aplicadas com sucesso!\n');
    
    // Verificar tabelas criadas
    const tables = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name LIKE 'nsiku_%'
      ORDER BY table_name
    `;
    
    console.log(`ðŸ“Š Tabelas NSIKU criadas (${tables.length}):`);
    tables.forEach(t => {
      console.log(`  âœ“ ${t.table_name}`);
    });
    
  } catch (error) {
    console.error('âŒ Erro ao aplicar migraÃ§Ãµes:', error.message);
    console.error(error);
    process.exit(1);
  }
}

applyMigrations();
