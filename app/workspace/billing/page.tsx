import { desc, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { BillingCenter } from '@/components/workspace/billing-center'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { nsikuFirmSubscriptions, nsikuPaymentTransactions, nsikuPlans } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Plano e pagamentos | NSIKU' }

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>
}) {
  const context = await requireWorkspacePermission('dashboard.read')
  const firm = context.workspace.firm
  if (!firm || context.workspace.roleCode !== 'firm_admin') notFound()
  const { result } = await searchParams
  const firmId = context.workspace.tenantId

  const [plans, subscriptions, payments] = await Promise.all([
    db.select().from(nsikuPlans).where(eq(nsikuPlans.isActive, true)).orderBy(nsikuPlans.monthlyPriceKz, nsikuPlans.name),
    db.select({
      id: nsikuFirmSubscriptions.id,
      planId: nsikuFirmSubscriptions.planId,
      planName: nsikuPlans.name,
      billingInterval: nsikuFirmSubscriptions.billingInterval,
      status: nsikuFirmSubscriptions.status,
      priceKz: nsikuFirmSubscriptions.priceKz,
      currency: nsikuFirmSubscriptions.currency,
      discountPercent: nsikuFirmSubscriptions.discountPercent,
      currentPeriodStart: nsikuFirmSubscriptions.currentPeriodStart,
      currentPeriodEnd: nsikuFirmSubscriptions.currentPeriodEnd,
      createdAt: nsikuFirmSubscriptions.createdAt,
    }).from(nsikuFirmSubscriptions)
      .leftJoin(nsikuPlans, eq(nsikuPlans.id, nsikuFirmSubscriptions.planId))
      .where(eq(nsikuFirmSubscriptions.firmId, firmId))
      .orderBy(desc(nsikuFirmSubscriptions.createdAt)).limit(6),
    db.select({
      id: nsikuPaymentTransactions.id,
      subscriptionId: nsikuPaymentTransactions.subscriptionId,
      reference: nsikuPaymentTransactions.reference,
      provider: nsikuPaymentTransactions.provider,
      amountKz: nsikuPaymentTransactions.amountKz,
      currency: nsikuPaymentTransactions.currency,
      status: nsikuPaymentTransactions.status,
      payerNote: nsikuPaymentTransactions.payerNote,
      createdAt: nsikuPaymentTransactions.createdAt,
    }).from(nsikuPaymentTransactions)
      .where(eq(nsikuPaymentTransactions.firmId, firmId))
      .orderBy(desc(nsikuPaymentTransactions.createdAt)).limit(10),
  ])

  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
      <BillingCenter
        firmName={firm.name}
        plans={plans}
        subscriptions={subscriptions}
        payments={payments}
        result={result ?? ''}
      />
    </WorkspaceShell>
  )
}
