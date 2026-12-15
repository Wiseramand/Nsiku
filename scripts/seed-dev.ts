/**
 * seed-dev.ts â€” Script de seed para desenvolvimento local
 *
 * Uso:
 *   npx tsx scripts/seed-dev.ts
 *
 * O que faz:
 *   1. Insere os quatro planos NSIKU (Essencial, Profissional, Corporativo, Enterprise).
 *   2. Cria um contrato de serviÃ§o activo para DEV_EMAIL (variÃ¡vel de ambiente ou argumento).
 *   3. Instrui como promover uma conta a administrador da plataforma.
 *
 * PrÃ©-requisitos:
 *   - DATABASE_URL configurada em .env.local ou no ambiente.
 *   - Base de desenvolvimento isolada (nunca produÃ§Ã£o).
 */

import 'dotenv/config'
import { neonConfig, Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { and, eq, isNull, sql } from 'drizzle-orm'
import ws from 'ws'
import {
  nsikuPlans,
  nsikuServiceContracts,
  nsikuPlatformAdmins,
} from '../lib/db/schema'

neonConfig.webSocketConstructor = ws

const url = process.env.DATABASE_URL
if (!url) {
  console.error('âŒ  DATABASE_URL nÃ£o estÃ¡ definida. Configure .env.local antes de continuar.')
  process.exit(1)
}

const devEmail = (process.argv[2] ?? process.env.DEV_EMAIL ?? '').trim().toLowerCase()
if (!devEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(devEmail)) {
  console.error(
    'âŒ  Indique o e-mail de desenvolvimento como argumento ou em DEV_EMAIL:\n' +
    '    npx tsx scripts/seed-dev.ts dev@exemplo.ao',
  )
  process.exit(1)
}

const pool = new Pool({ connectionString: url })
const db = drizzle(pool)

const plans: Array<{
  id: string
  name: string
  description: string
  monthlyPriceKz: number | null
  annualPriceKz: number | null
  userLimit: number | null
  storageLimitMb: number | null
  aiMonthlyLimit: number | null
  includedModules: string[]
  isActive: boolean
}> = [
  {
    id: 'essencial',
    name: 'Essencial',
    description: 'Para advogados em prÃ¡tica individual e pequenos escritÃ³rios que precisam de organizaÃ§Ã£o rigorosa.',
    monthlyPriceKz: 45000,
    annualPriceKz: 486000,
    userLimit: 3,
    storageLimitMb: 5120,
    aiMonthlyLimit: 50,
    includedModules: ['cases', 'clients', 'documents', 'calendar', 'tasks'],
    isActive: true,
  },
  {
    id: 'profissional',
    name: 'Profissional',
    description: 'Para escritÃ³rios em crescimento que precisam de colaboraÃ§Ã£o avanÃ§ada e funcionalidades jurÃ­dicas completas.',
    monthlyPriceKz: 95000,
    annualPriceKz: 1026000,
    userLimit: 15,
    storageLimitMb: 20480,
    aiMonthlyLimit: 200,
    includedModules: ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks', 'portal', 'intelligence'],
    isActive: true,
  },
  {
    id: 'corporativo',
    name: 'Corporativo',
    description: 'Para grandes escritÃ³rios com equipas multidisciplinares e necessidades avanÃ§adas de gestÃ£o.',
    monthlyPriceKz: 195000,
    annualPriceKz: 2106000,
    userLimit: null,
    storageLimitMb: 102400,
    aiMonthlyLimit: 1000,
    includedModules: ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks', 'portal', 'intelligence'],
    isActive: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Plano dedicado com condiÃ§Ãµes negociadas, SLA garantido e suporte prioritÃ¡rio.',
    monthlyPriceKz: null,
    annualPriceKz: null,
    userLimit: null,
    storageLimitMb: null,
    aiMonthlyLimit: null,
    includedModules: ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks', 'portal', 'intelligence'],
    isActive: true,
  },
]

async function main() {
  console.log('ðŸŒ±  NSIKU â€” seed de desenvolvimento\n')
  console.log(`    Base: ${url!.replace(/:[^:@]+@/, ':***@')}`)
  console.log(`    E-mail de desenvolvimento: ${devEmail}\n`)

  // 1. Planos
  console.log('â–¸ Inserindo planosâ€¦')
  for (const plan of plans) {
    await db
      .insert(nsikuPlans)
      .values(plan)
      .onConflictDoUpdate({
        target: nsikuPlans.id,
        set: {
          name: plan.name,
          description: plan.description,
          monthlyPriceKz: plan.monthlyPriceKz,
          annualPriceKz: plan.annualPriceKz,
          userLimit: plan.userLimit,
          storageLimitMb: plan.storageLimitMb,
          aiMonthlyLimit: plan.aiMonthlyLimit,
          includedModules: plan.includedModules,
          isActive: plan.isActive,
          updatedAt: new Date(),
        },
      })
    console.log(`  âœ“ ${plan.name}`)
  }

  // 2. Contrato de serviÃ§o
  console.log('\nâ–¸ Verificando contrato de serviÃ§oâ€¦')
  const [existingContract] = await db
    .select({ id: nsikuServiceContracts.id })
    .from(nsikuServiceContracts)
    .where(
      and(
        sql`lower(${nsikuServiceContracts.email}) = ${devEmail}`,
        eq(nsikuServiceContracts.status, 'active'),
        isNull(nsikuServiceContracts.firmId),
      ),
    )
    .limit(1)

  if (existingContract) {
    console.log(`  âœ“ JÃ¡ existe um contrato activo para ${devEmail} â€” nenhuma alteraÃ§Ã£o.`)
  } else {
    await db.insert(nsikuServiceContracts).values({
      email: devEmail,
      planId: 'profissional',
      status: 'active',
      activatedBy: 'seed-script',
    })
    console.log(`  âœ“ Contrato Profissional criado para ${devEmail}`)
  }

  // 3. InstruÃ§Ãµes para admin da plataforma
  console.log('\nâ–¸ Admin da plataforma')
  console.log('  Registe a conta primeiro em /sign-up, depois execute:')
  console.log()
  console.log('  -- Obter o id do utilizador:')
  console.log(`  SELECT id FROM public."user" WHERE lower(email) = '${devEmail}';`)
  console.log()
  console.log('  -- Promover a admin da plataforma (substitua <user-id>):')
  console.log("  INSERT INTO public.nsiku_platform_admins (user_id, status, granted_by)")
  console.log("  VALUES ('<user-id>', 'active', 'seed-script')")
  console.log('  ON CONFLICT (user_id) DO UPDATE SET status = \'active\';')
  console.log()

  await pool.end()
  console.log('âœ…  Seed concluÃ­do.\n')
  console.log('PrÃ³ximos passos:')
  console.log('  1. pnpm dev')
  console.log('  2. Registe a conta em /sign-up com o e-mail acima')
  console.log('  3. Entre em /workspace â€” verÃ¡ o formulÃ¡rio de criaÃ§Ã£o do escritÃ³rio')
  console.log('  4. Execute as queries SQL acima para tornar a conta admin da plataforma')
}

main().catch((err) => {
  console.error('âŒ  Erro no seed:', err)
  process.exit(1)
})
