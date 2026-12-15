'use client'

import { reviewManualPayment } from '@/app/platform-admin/actions'
import { StatusBadge } from './status-badge'
import { Check, X } from 'lucide-react'

type Transaction = {
  id: string; firmName: string; reference: string; payerNote: string
  provider: string; method: string; amountKz: number; currency: string
  status: string; createdAt: Date
}

function formatKz(v: number) {
  return new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(v) + ' Kz'
}

function providerLabel(provider: string) {
  const map: Record<string, string> = { manual_bank: 'Transferência bancária', emis_gpo: 'EMIS GPO', appypay: 'AppyPay', izi_pay: 'IZI Pay' }
  return map[provider] ?? provider
}

function formatDate(d: Date) {
  return new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(d)
}

export function PaymentsConsole({ transactions }: { transactions: Transaction[] }) {
  const pending = transactions.filter(t => ['pending', 'submitted'].includes(t.status))
  const rest    = transactions.filter(t => !['pending', 'submitted'].includes(t.status))

  return (
    <div className="space-y-8">
      {/* Pending — destaque */}
      <section>
        <span className="eyebrow mb-4 block"><span className="eyebrow-line" />A AGUARDAR REVISÃO ({pending.length})</span>
        {pending.length === 0 ? (
          <div className="rounded py-10 text-center" style={{ border: '1px dashed var(--nsiku-border)' }}>
            <p style={{ fontSize: 12, color: '#85837d' }}>Nenhum pagamento pendente de revisão.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {pending.map((t) => <PaymentRow key={t.id} t={t} highlight />)}
          </div>
        )}
      </section>

      {/* History */}
      {rest.length > 0 && (
        <section>
          <span className="eyebrow mb-4 block"><span className="eyebrow-line" />HISTÓRICO</span>
          <div className="rounded overflow-hidden" style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
            <div className="overflow-x-auto">
              <table className="w-full" style={{ fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--nsiku-border)' }}>
                    {['Referência', 'Escritório', 'Provedor', 'Valor', 'Estado', 'Data'].map(col => (
                      <th key={col} className="px-5 py-3 text-left" style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.14em', color: '#85837d', textTransform: 'uppercase' }}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rest.map(t => (
                    <tr key={t.id} style={{ borderBottom: '1px solid #f0ece3' }}>
                      <td className="px-5 py-3"><span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 600 }}>{t.reference}</span></td>
                      <td className="px-5 py-3" style={{ color: '#85837d' }}>{t.firmName}</td>
                      <td className="px-5 py-3" style={{ color: '#85837d' }}>{providerLabel(t.provider)}</td>
                      <td className="px-5 py-3"><span style={{ fontWeight: 600 }}>{formatKz(t.amountKz)}</span></td>
                      <td className="px-5 py-3"><StatusBadge status={t.status} /></td>
                      <td className="px-5 py-3" style={{ color: '#85837d' }}>{formatDate(t.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

function PaymentRow({ t, highlight }: { t: Transaction; highlight?: boolean }) {
  const canReview = t.provider === 'manual_bank' && t.method === 'bank_transfer' && ['pending', 'submitted'].includes(t.status)

  return (
    <div className="rounded p-5" style={{ background: '#fffefa', border: `1px solid ${highlight ? 'rgba(200,169,106,0.4)' : 'var(--nsiku-border)'}` }}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap mb-2">
            <code style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: 'var(--nsiku-ink)' }}>{t.reference}</code>
            <StatusBadge status={t.status} />
          </div>
          <div className="flex items-center gap-4 flex-wrap" style={{ fontSize: 11, color: '#85837d' }}>
            <span><strong style={{ color: 'var(--nsiku-ink)', fontWeight: 600 }}>{t.firmName}</strong></span>
            <span>{providerLabel(t.provider)}</span>
            <span style={{ fontFamily: 'Georgia, serif', fontSize: 15, color: '#987944' }}>{formatKz(t.amountKz)}</span>
            <span>{formatDate(t.createdAt)}</span>
          </div>
          {t.payerNote && (
            <p className="mt-2 rounded px-3 py-2" style={{ fontSize: 11, color: '#7e7b73', background: 'var(--nsiku-ivory)', border: '1px solid var(--nsiku-border)' }}>
              <strong style={{ color: '#85837d', fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Nota: </strong>
              {t.payerNote}
            </p>
          )}
        </div>

        {canReview && (
          <div className="flex items-center gap-2 shrink-0">
            {t.status === 'submitted' && (
              <form action={reviewManualPayment}>
                <input type="hidden" name="transactionId" value={t.id} />
                <button type="submit" name="decision" value="confirm"
                  title="Confirme apenas após verificar no extrato bancário"
                  className="flex items-center gap-2 rounded px-3 py-2"
                  style={{ background: 'rgba(95,118,94,0.1)', color: '#3d5c3c', border: '1px solid rgba(95,118,94,0.25)', fontSize: 10, fontWeight: 600, cursor: 'pointer' }}
                >
                  <Check className="h-4 w-4" /> Confirmar
                </button>
              </form>
            )}
            <form action={reviewManualPayment}>
              <input type="hidden" name="transactionId" value={t.id} />
              <button type="submit" name="decision" value="reject"
                className="flex items-center gap-2 rounded px-3 py-2"
                style={{ background: 'rgba(154,63,54,0.08)', color: '#9a3f36', border: '1px solid rgba(154,63,54,0.2)', fontSize: 10, fontWeight: 600, cursor: 'pointer' }}
              >
                <X className="h-4 w-4" /> Rejeitar
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
