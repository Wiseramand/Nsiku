import { desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirms, nsikuPaymentTransactions } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'
import { AdminLayout } from '@/components/platform-admin/admin-layout'
import { PaymentsConsole } from '@/components/platform-admin/payments-console'

export const metadata = { title: 'Pagamentos | NSIKU Admin' }

const notices: Record<string, string> = {
  'payment-review-invalid':        'Pedido de revisão inválido.',
  'payment-review-error':          'Não foi possível rever este pagamento.',
  'payment-verified':              'Pagamento confirmado. A subscrição foi ativada.',
  'payment-rejected':              'Pagamento rejeitado.',
  'payment-promotion-cap-reached': 'O limite da oferta foi alcançado.',
  'payment-promotion-invalid':     'A oferta deixou de estar válida.',
}

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const admin = await requirePlatformAdmin()
  const { result } = await searchParams

  const transactions = await db
    .select({
      id: nsikuPaymentTransactions.id,
      firmName: lawFirms.name,
      reference: nsikuPaymentTransactions.reference,
      payerNote: nsikuPaymentTransactions.payerNote,
      provider: nsikuPaymentTransactions.provider,
      method: nsikuPaymentTransactions.method,
      amountKz: nsikuPaymentTransactions.amountKz,
      currency: nsikuPaymentTransactions.currency,
      status: nsikuPaymentTransactions.status,
      createdAt: nsikuPaymentTransactions.createdAt,
    })
    .from(nsikuPaymentTransactions)
    .innerJoin(lawFirms, eq(lawFirms.id, nsikuPaymentTransactions.firmId))
    .orderBy(desc(nsikuPaymentTransactions.createdAt))
    .limit(50)

  const isSuccess = (r: string) => r === 'payment-verified' || r === 'payment-rejected'

  return (
    <AdminLayout admin={admin}>
      <div className="workspace-content">
        <div className="workspace-heading">
          <div>
            <span className="eyebrow"><span className="eyebrow-line" />TRANSAÇÕES DE PAGAMENTO</span>
            <h1>Pagamentos e transferências.</h1>
            <p>Reveja e confirme pagamentos por transferência bancária manual.</p>
          </div>
        </div>

        {result && notices[result] && (
          <div className="rounded px-4 py-3 mb-6" style={{
            background: isSuccess(result) ? 'rgba(95,118,94,0.08)' : 'rgba(154,63,54,0.08)',
            border: `1px solid ${isSuccess(result) ? 'rgba(95,118,94,0.25)' : 'rgba(154,63,54,0.25)'}`,
            color: isSuccess(result) ? '#3d5c3c' : '#9a3f36',
            fontSize: 12,
          }}>
            {notices[result]}
          </div>
        )}

        <PaymentsConsole transactions={transactions} />
      </div>
    </AdminLayout>
  )
}
