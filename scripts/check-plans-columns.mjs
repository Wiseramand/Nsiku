import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

const cols = await sql`
  SELECT column_name, data_type 
  FROM information_schema.columns 
  WHERE table_name = 'nsiku_plans' 
  ORDER BY ordinal_position
`;

console.log('Colunas de nsiku_plans:');
cols.forEach(c => console.log(`  - ${c.column_name}: ${c.data_type}`));
