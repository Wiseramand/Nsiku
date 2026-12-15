/**
 * Remove o registo user criado directamente na BD
 * para que o Better Auth possa criar a conta correctamente via sign-up.
 * Os privilÃ©gios de admin serÃ£o repostos automaticamente apÃ³s o sign-up.
 */
import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);
const EMAIL = 'designcodem@gmail.com';

async function main() {
  console.log(`\nðŸ§¹ A limpar conta incompleta para ${EMAIL}...\n`);

  const users = await sql`SELECT id FROM "user" WHERE lower(email) = ${EMAIL.toLowerCase()}`;
  if (users.length === 0) {
    console.log('âœ“ Nenhuma conta encontrada â€” podes fazer sign-up directamente.');
    return;
  }

  const userId = users[0].id;

  // Remover registos dependentes primeiro
  await sql`DELETE FROM nsiku_platform_admins WHERE user_id = ${userId}`;
  await sql`DELETE FROM account WHERE "userId" = ${userId}`;
  await sql`DELETE FROM session WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "user" WHERE id = ${userId}`;

  console.log('âœ… Conta removida com sucesso.\n');
  console.log('ðŸ‘‰ Passos seguintes:\n');
  console.log('   1. Vai a: http://localhost:3000/sign-up');
  console.log('   2. Regista com:');
  console.log(`      Email:    ${EMAIL}`);
  console.log('      Password: (escolhe tu)');
  console.log('   3. Depois de registares, executa:');
  console.log('      node scripts/promover-admin.mjs\n');
  console.log('   4. Acede a: http://localhost:3000/platform-admin\n');
}

main().catch(console.error);
