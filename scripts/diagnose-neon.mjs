import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const sql = neon(process.env.MIGRATION_DATABASE_URL);

const tables = await sql`
  SELECT
    t.tablename,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS rls_forced
  FROM pg_tables t
  JOIN pg_class c ON c.relname = t.tablename
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
  ORDER BY t.tablename
`;

console.log('\n--- TABELAS E PROTECÇÃO RLS ---');
console.table(tables);

const migrations = await sql`
  SELECT * FROM public.__drizzle_migrations ORDER BY id
`;

console.log('\n--- HISTÓRICO DE MIGRAÇÕES ---');
console.table(migrations);
