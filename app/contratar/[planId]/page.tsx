import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { nsikuPlans } from '@/lib/db/schema'
import { isPayPayConfigured } from '@/lib/payments/paypay'
import { ContratarPage } from '@/components/site/contratar-page'

export const metadata = { title: 'Subscrever | NSIKU' }

const moduleLabels: Record<string, string> = {
  cases: 'Gestão de Processos',
  clients: 'Gestão de Clientes',
  documents: 'Editor Jurídico e Documentos',
  finance: 'Gestão Financeira',
  calendar: 'Agenda Jurídica',
  tasks: 'Tarefas e Aprovações',
  portal: 'Portal do Cliente',
  intelligence: 'NSIKU Intelligence (IA Jurídica)',
}

type Props = { params: Promise<{ planId: string }> }

export default async function ContratarPlanPage({ params }: Props) {
  const { planId } = await params

  const [plan] = await db
    .select()
    .from(nsikuPlans)
    .where(eq(nsikuPlans.id, planId))
    .limit(1)

  if (!plan || !plan.isActive) notFound()

  const features = (plan.includedModules as string[]).map(
    (mod) => moduleLabels[mod] ?? mod,
  )

  const session = await auth.api.getSession({ headers: await headers() })
  const initialSession = session?.user
    ? { name: session.user.name, email: session.user.email }
    : null

  return (
    <ContratarPage
      plan={{
        id: plan.id,
        name: plan.name,
        description: plan.description,
        monthlyPriceKz: plan.monthlyPriceKz,
        annualPriceKz: plan.annualPriceKz,
        userLimit: plan.userLimit,
        features,
      }}
      initialSession={initialSession}
      payPayEnabled={isPayPayConfigured()}
    />
  )
}
