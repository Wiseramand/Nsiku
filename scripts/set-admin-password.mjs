/**
 * Define a password para a conta designcodem@gmail.com
 * usando o endpoint do Better Auth directamente.
 */
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const BASE_URL = process.env.ADMIN_BASE_URL || 'http://localhost:3000';
const EMAIL    = process.env.ADMIN_EMAIL;
const NAME     = process.env.ADMIN_NAME || 'Admin NSIKU';
const PASSWORD = process.env.ADMIN_PASSWORD;

if (!EMAIL || !PASSWORD) {
  console.error('Defina ADMIN_EMAIL e ADMIN_PASSWORD (env ou .env.local) antes de executar este script.');
  process.exit(1);
}

async function main() {
  console.log(`\n🔐 A definir credenciais para ${EMAIL}...\n`);

  // Tentar sign-up — se a conta já existir o Better Auth devolve erro,
  // mas cria o registo account com a password se ainda não existir.
  const res = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Origin': BASE_URL,
    },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD, name: NAME }),
  });

  const body = await res.json().catch(() => ({}));

  if (res.ok) {
    console.log('✅ Conta criada com sucesso via Better Auth!');
  } else if (body?.code === 'USER_ALREADY_EXISTS' || res.status === 422) {
    console.log('⚠️  Conta já existe no sistema de auth.');
    console.log('   A conta foi criada directamente na BD sem password.');
    console.log('\n👉 Para resolver, vai a:\n');
    console.log('   http://localhost:3000/sign-up\n');
    console.log('   E cria uma nova conta com:\n');
    console.log(`   Email:    ${EMAIL}`);
    console.log(`   Password: ${PASSWORD}\n`);
    console.log('   (O sistema criará a password e usará os privilégios de admin já configurados)\n');
    return;
  } else {
    console.error('❌ Erro inesperado:', res.status, JSON.stringify(body));
    return;
  }

  console.log(`\n🌐 Acede agora a: http://localhost:3000/platform-admin`);
  console.log(`\n   Email:    ${EMAIL}`);
  console.log(`   Password: ${PASSWORD}\n`);
}

main();
