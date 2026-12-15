/**
 * Cria o registo account com password hasheada pelo Better Auth
 * para a conta designcodem@gmail.com que foi criada directamente na BD.
 */
import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';
import { createHash, randomBytes } from 'crypto';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

const EMAIL    = process.env.ADMIN_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD;

if (!EMAIL || !PASSWORD) {
  console.error('Defina ADMIN_EMAIL e ADMIN_PASSWORD (env ou .env.local) antes de executar este script.');
  process.exit(1);
}

// Better Auth usa scrypt para hash de passwords
// Vamos usar o mÃ³dulo crypto nativo do Node.js
async function hashPasswordBetterAuth(password) {
  const { scrypt, randomBytes } = await import('crypto');
  const salt = randomBytes(16).toString('hex');
  
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      // Better Auth formato: salt:hash
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

async function main() {
  console.log(`\nðŸ” A criar credenciais para ${EMAIL}...\n`);

  // 1. Verificar se o user existe
  const users = await sql`
    SELECT id FROM "user" WHERE lower(email) = ${EMAIL.toLowerCase()}
  `;

  if (users.length === 0) {
    console.error('âŒ Utilizador nÃ£o encontrado na BD.');
    process.exit(1);
  }

  const userId = users[0].id;
  console.log(`âœ“ Utilizador encontrado: ${userId}`);

  // 2. Verificar se jÃ¡ tem account
  const accounts = await sql`
    SELECT id FROM account 
    WHERE "userId" = ${userId} AND "providerId" = 'credential'
  `;

  if (accounts.length > 0) {
    console.log('âš ï¸  JÃ¡ existe um registo account. A actualizar password...');
    
    const hash = await hashPasswordBetterAuth(PASSWORD);
    await sql`
      UPDATE account 
      SET password = ${hash}
      WHERE "userId" = ${userId} AND "providerId" = 'credential'
    `;
    console.log('âœ… Password actualizada com sucesso!');
  } else {
    console.log('âš™ï¸  A criar registo account...');
    
    const hash = await hashPasswordBetterAuth(PASSWORD);
    const accountId = randomBytes(16).toString('hex');
    
    await sql`
      INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
      VALUES (
        ${accountId},
        ${EMAIL},
        'credential',
        ${userId},
        ${hash},
        NOW(), NOW()
      )
    `;
    console.log('âœ… Registo account criado com sucesso!');
  }

  console.log(`\nðŸ“‹ Credenciais de acesso:`);
  console.log(`   Email:    ${EMAIL}`);
  console.log(`   Password: ${PASSWORD}`);
  console.log(`\nðŸŒ Acede a: http://localhost:3000/sign-in`);
  console.log(`   Depois: http://localhost:3000/platform-admin\n`);
}

main().catch(console.error);
