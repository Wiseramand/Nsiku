import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

// PreÃ§os alinhados com o site pÃºblico
const prices = [
  { id: 'essencial',    monthly: 45000,  annual: 450000  },
  { id: 'profissional', monthly: 125000, annual: 1250000 },
  { id: 'corporativo',  monthly: 260000, annual: 2600000 },
  { id: 'enterprise',   monthly: null,   annual: null    },
];

for (const p of prices) {
  await sql`
    UPDATE nsiku_plans
    SET monthly_price_kz = ${p.monthly},
        annual_price_kz  = ${p.annual}
    WHERE id = ${p.id}
  `;
  console.log(`âœ“ ${p.id}: ${p.monthly ? p.monthly.toLocaleString() + ' Kz/mÃªs' : 'sob consulta'}`);
}

console.log('\nâœ… PreÃ§os actualizados na base de dados.');
