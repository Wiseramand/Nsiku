import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';
import { readFileSync, readdirSync } from 'fs';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

async function applyMigrations() {
  try {
    console.log('ðŸš€ A aplicar migraÃ§Ãµes SQL...\n');
    
    // 1. Criar tabela de controlo se nÃ£o existir
    await sql`
      CREATE TABLE IF NOT EXISTS __drizzle_migrations (
        id SERIAL PRIMARY KEY,
        hash TEXT NOT NULL,
        created_at BIGINT
      )
    `;
    
    // 2. Obter migraÃ§Ãµes jÃ¡ aplicadas
    const applied = await sql`SELECT hash FROM __drizzle_migrations`;
    const appliedHashes = new Set(applied.map(m => m.hash));
    
    // 3. Obter lista de ficheiros SQL
    const migrationsDir = './lib/db/migrations';
    const files = readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      // Seed de desenvolvimento — nunca aplicar em produção
      .filter(f => f !== '0012_seed_development.sql')
      .sort();
    
    console.log(`ðŸ“‹ Encontradas ${files.length} migraÃ§Ãµes\n`);
    
    // 4. Aplicar cada migraÃ§Ã£o
    for (const file of files) {
      const hash = file.replace('.sql', '');
      
      if (appliedHashes.has(hash)) {
        console.log(`â­ï¸  ${file} (jÃ¡ aplicada)`);
        continue;
      }
      
      console.log(`âš™ï¸  A aplicar ${file}...`);
      
      try {
        const sqlContent = readFileSync(`${migrationsDir}/${file}`, 'utf8');
        
        // Executar o SQL diretamente
        await sql.query(sqlContent);
        
        // Registar na tabela de migraÃ§Ãµes
        await sql`
          INSERT INTO __drizzle_migrations (hash, created_at)
          VALUES (${hash}, ${Date.now()})
        `;
        
        console.log(`   âœ… ${file} aplicada com sucesso`);
      } catch (error) {
        console.error(`   âŒ Erro ao aplicar ${file}:`, error.message);
        // Se for erro de "jÃ¡ existe", ignorar
        if (error.message.includes('already exists')) {
          console.log(`   âš ï¸  Ignorando (tabela/Ã­ndice jÃ¡ existe)`);
        } else {
          console.error(`   Detalhes:`, error);
        }
        // Continuar com as prÃ³ximas mesmo se uma falhar
      }
    }
    
    console.log('\nâœ… Processo de migraÃ§Ãµes concluÃ­do!\n');
    
    // 5. Verificar tabelas criadas
    const tables = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND (table_name LIKE 'nsiku_%' OR table_name IN ('law_firms', 'law_firm_memberships', 'user', 'session', 'account'))
      ORDER BY table_name
    `;
    
    console.log(`ðŸ“Š Tabelas na base de dados (${tables.length}):`);
    tables.forEach(t => {
      console.log(`  âœ“ ${t.table_name}`);
    });
    
  } catch (error) {
    console.error('âŒ Erro:', error.message);
    console.error(error);
    process.exit(1);
  }
}

applyMigrations();
