import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';
import { randomBytes } from 'crypto';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

const email = 'designcodem@gmail.com';
const name = 'Admin NSIKU';

function generateId() {
  return randomBytes(16).toString('hex');
}

async function criarAdmin() {
  try {
    console.log(`ðŸš€ A criar conta de administrador...\n`);
    console.log(`Email: ${email}\n`);
    
    // 1. Verificar se jÃ¡ existe
    const existing = await sql`
      SELECT id, email FROM "user" WHERE lower(email) = ${email.toLowerCase()}
    `;
    
    let userId;
    
    if (existing.length > 0) {
      userId = existing[0].id;
      console.log(`âš ï¸  Conta jÃ¡ existe: ${userId}`);
    } else {
      // 2. Criar utilizador (sem password - vai usar sign-up normal ou OAuth)
      console.log('âš™ï¸  A criar utilizador...');
      userId = generateId();
      
      await sql`
        INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
        VALUES (${userId}, ${name}, ${email}, true, NOW(), NOW())
      `;
      
      console.log(`âœ“ Utilizador criado: ${userId}`);
      console.log(`âš ï¸  Configure a password em: http://localhost:3000/sign-up\n`);
    }
    
    // 3. Promover a administrador da plataforma
    console.log('âš™ï¸  A promover a administrador da plataforma...');
    await sql`
      INSERT INTO nsiku_platform_admins (user_id, status, granted_by)
      VALUES (${userId}, 'active', 'setup-script')
      ON CONFLICT (user_id) 
      DO UPDATE SET 
        status = 'active',
        granted_by = 'setup-script'
    `;
    
    console.log('âœ“ Promovido a administrador da plataforma!\n');
    
    // 4. Verificar
    const admin = await sql`
      SELECT 
        pa.user_id,
        u.email,
        u.name,
        pa.status,
        pa.granted_by,
        pa.created_at
      FROM nsiku_platform_admins pa
      JOIN "user" u ON u.id = pa.user_id
      WHERE lower(u.email) = ${email.toLowerCase()}
    `;
    
    console.log('âœ… Conta criada e promovida com sucesso!\n');
    console.log('Detalhes:');
    console.log(`  User ID: ${admin[0].user_id}`);
    console.log(`  Email: ${admin[0].email}`);
    console.log(`  Nome: ${admin[0].name}`);
    console.log(`  Status: ${admin[0].status}`);
    console.log(`  Criado em: ${admin[0].created_at}\n`);
    console.log('ðŸ“ PrÃ³ximos passos:');
    console.log(`  1. Vai a: http://localhost:3000/sign-up`);
    console.log(`  2. Cria a password para ${email}`);
    console.log(`  3. Acede a: http://localhost:3000/platform-admin\n`);
    
  } catch (error) {
    console.error('âŒ Erro:', error.message);
    console.error(error);
    process.exit(1);
  }
}

criarAdmin();
