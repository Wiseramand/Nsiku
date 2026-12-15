import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

// Carregar variÃ¡veis de ambiente
dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

const email = 'designcodem@gmail.com';

async function promoverAdmin() {
  try {
    console.log(`ðŸ” A procurar conta: ${email}...`);
    
    // 1. Encontrar o utilizador
    const users = await sql`
      SELECT id, email, name 
      FROM "user" 
      WHERE lower(email) = ${email.toLowerCase()}
    `;
    
    if (users.length === 0) {
      console.error('âŒ Conta nÃ£o encontrada.');
      console.error('Verifique se jÃ¡ criou a conta em http://localhost:3000/sign-up');
      process.exit(1);
    }
    
    const user = users[0];
    console.log(`âœ“ Conta encontrada: ${user.id} (${user.name || 'sem nome'})`);
    
    // 2. Promover a administrador da plataforma
    await sql`
      INSERT INTO nsiku_platform_admins (user_id, status, granted_by)
      VALUES (${user.id}, 'active', 'setup-script')
      ON CONFLICT (user_id) 
      DO UPDATE SET 
        status = 'active',
        granted_by = 'setup-script'
    `;
    
    console.log('âœ“ Conta promovida a administrador da plataforma!');
    console.log('');
    console.log('Aceda a: http://localhost:3000/platform-admin');
    
    // 3. Verificar
    const admins = await sql`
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
    
    console.log('');
    console.log('VerificaÃ§Ã£o:', admins[0]);
    
  } catch (error) {
    console.error('Erro ao promover administrador:', error.message);
    process.exit(1);
  }
}

promoverAdmin();
