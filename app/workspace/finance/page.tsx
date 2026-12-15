import { and, desc, eq } from 'drizzle-orm'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmClients, lawFirmFinancialRecords } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'
import { createFinancialRecord, updateFinancialStatus } from './actions'

export const metadata = { title: 'Gestão financeira | NSIKU' }

const statusLabels: Record<string, string> = {
  draft: 'Rascunho', issued: 'Emitida', paid: 'Paga', partial: 'Parcial', pending: 'Pendente', cancelled: 'Cancelada',
}
const typeLabels: Record<string, string> = { invoice: 'Fatura', expense: 'Despesa', payment: 'Pagamento' }
const resultMessages: Record<string, string> = {
  'record-created': 'Registo financeiro criado com sucesso.',
  'status-updated': 'Estado da despesa atualizado.',
  invalid: 'Verifique os dados e tente novamente.',
  'save-error': 'Não foi possível guardar. Confirme os vínculos e os valores informados.',
  'update-error': 'Não foi possível atualizar o estado.',
}
const money = (amount: number, currency = 'AOA') => new Intl.NumberFormat('pt-AO', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)) : '—'

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('finance.read')
  const canManage = context.permissions.includes('finance.manage')
  const { result } = await searchParams
  const data = await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    await setTenantContext(tx, context.session.user.id, tenantId)
    const records = await tx.select().from(lawFirmFinancialRecords)
      .where(eq(lawFirmFinancialRecords.tenantId, tenantId))
      .orderBy(desc(lawFirmFinancialRecords.issuedAt), desc(lawFirmFinancialRecords.createdAt))
      .limit(150)
    const clients = await tx.select({ id: lawFirmClients.id, name: lawFirmClients.fullName })
      .from(lawFirmClients).where(and(eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active')))
    const cases = await tx.select({ id: lawFirmCases.id, reference: lawFirmCases.caseReference, title: lawFirmCases.title })
      .from(lawFirmCases).where(eq(lawFirmCases.tenantId, tenantId))
    return { records, clients, cases }
  })

  const invoices = data.records.filter((record) => record.recordType === 'invoice' && ['issued', 'partial'].includes(record.status))
  const paymentsByInvoice = new Map<string, number>()
  for (const payment of data.records.filter((record) => record.recordType === 'payment')) {
    if (payment.relatedInvoiceId) paymentsByInvoice.set(payment.relatedInvoiceId, (paymentsByInvoice.get(payment.relatedInvoiceId) ?? 0) + Number(payment.amount))
  }
  const billedTotal = data.records.filter((record) => record.recordType === 'invoice' && record.status !== 'cancelled').reduce((sum, record) => sum + Number(record.amount), 0)
  const paidTotal = data.records.filter((record) => record.recordType === 'payment').reduce((sum, record) => sum + Number(record.amount), 0)
  const outstanding = invoices.reduce((sum, invoice) => sum + Math.max(0, Number(invoice.amount) - (paymentsByInvoice.get(invoice.id) ?? 0)), 0)
  const expenses = data.records.filter((record) => record.recordType === 'expense' && record.status !== 'cancelled').reduce((sum, record) => sum + Number(record.amount), 0)

  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm!} permissions={context.permissions}>
      <div className="finance-page">
        <header className="management-heading">
          <div className="management-heading-icon" aria-hidden="true">Kz</div>
          <div><span className="eyebrow">FASE 06 · GESTÃO FINANCEIRA</span><h1>Contas claras. Decisões seguras.</h1><p>Faturação, recebimentos e despesas do escritório num só espaço.</p></div>
          <span className="finance-currency-tag">MOEDA BASE · AOA</span>
        </header>

        {result && resultMessages[result] && <p className={`finance-notice${result.endsWith('error') || result === 'invalid' ? ' finance-notice--error' : ''}`} role="status">{resultMessages[result]}</p>}

        <section className="finance-summary" aria-label="Resumo financeiro">
          <article className="finance-stat"><span>Faturação registada</span><strong>{money(billedTotal)}</strong><small>Faturas não canceladas</small></article>
          <article className="finance-stat finance-stat--gold"><span>Recebimentos</span><strong>{money(paidTotal)}</strong><small>Pagamentos associados a faturas</small></article>
          <article className="finance-stat"><span>Saldo por receber</span><strong>{money(outstanding)}</strong><small>Faturas emitidas e parciais</small></article>
          <article className="finance-stat"><span>Despesas registadas</span><strong>{money(expenses)}</strong><small>Despesas não canceladas</small></article>
        </section>

        {canManage ? (
          <div className="finance-layout">
            <section className="management-card finance-create-card">
              <div className="management-card-heading"><div><span className="management-card-kicker">NOVO LANÇAMENTO</span><h2>Registar movimento</h2></div><span className="management-count">+</span></div>
              <p className="management-intro">Os registos ficam restritos ao escritório e cada alteração relevante é auditada.</p>
              <form action={createFinancialRecord} className="management-form finance-form">
                <label className="management-label">Tipo de movimento<select className="management-input" name="recordType" defaultValue="invoice"><option value="invoice">Fatura</option><option value="expense">Despesa</option><option value="payment">Pagamento</option></select></label>
                <label className="management-label">Descrição<input className="management-input" name="description" required minLength={3} maxLength={180} placeholder="Ex.: Honorários — processo comercial" /></label>
                <div className="finance-form-row">
                  <label className="management-label">Valor<input className="management-input" name="amount" type="number" min="0.01" max="9999999999999999" step="0.01" required placeholder="0,00" /></label>
                  <label className="management-label">Moeda<select className="management-input" name="currency" defaultValue="AOA"><option value="AOA">AOA · Kz</option><option value="USD">USD · $</option><option value="EUR">EUR · €</option></select></label>
                </div>
                <div className="finance-form-row">
                  <label className="management-label">Categoria<input className="management-input" name="category" maxLength={60} placeholder="Honorários, renda, transporte…" /></label>
                  <label className="management-label">Data do registo<input className="management-input" name="issuedAt" type="date" /></label>
                </div>
                <label className="management-label">Cliente <span className="optional-label">OPCIONAL</span><select className="management-input" name="clientId" defaultValue=""><option value="">Sem cliente associado</option>{data.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
                <label className="management-label">Processo <span className="optional-label">OPCIONAL</span><select className="management-input" name="caseId" defaultValue=""><option value="">Sem processo associado</option>{data.cases.map((legalCase) => <option key={legalCase.id} value={legalCase.id}>{legalCase.reference} · {legalCase.title}</option>)}</select></label>
                <label className="management-label">Vencimento <span className="optional-label">OPCIONAL</span><input className="management-input" name="dueDate" type="date" /></label>
                <label className="management-label">Fatura a liquidar <span className="optional-label">APENAS PARA PAGAMENTOS</span><select className="management-input" name="relatedInvoiceId" defaultValue=""><option value="">Selecione a fatura</option>{invoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.reference} · {money(Number(invoice.amount), invoice.currency)} · {invoice.description}</option>)}</select></label>
                <div className="finance-form-row">
                  <label className="management-label">Meio de pagamento<input className="management-input" name="paymentMethod" maxLength={60} placeholder="Transferência, numerário…" /></label>
                  <label className="management-label">Entidade / contraparte<input className="management-input" name="counterparty" maxLength={160} placeholder="Nome ou entidade" /></label>
                </div>
                <label className="management-label">Notas <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="notes" maxLength={1200} placeholder="Observações internas" /></label>
                <button className="button-primary management-submit" type="submit">Guardar lançamento <span aria-hidden="true">→</span></button>
              </form>
            </section>

            <section className="management-card finance-ledger">
              <div className="management-card-heading"><div><span className="management-card-kicker">LIVRO FINANCEIRO</span><h2>Movimentos recentes</h2></div><span className="management-count">{data.records.length}</span></div>
              <p className="management-intro">Até 150 lançamentos recentes da firma, ordenados pela data de emissão.</p>
              {data.records.length ? <div className="finance-record-list">{data.records.map((record) => {
                const clientName = data.clients.find((client) => client.id === record.clientId)?.name
                const due = record.dueDate ? dateLabel(record.dueDate) : null
                return <article className="finance-record" key={record.id}>
                  <div className="finance-record-main"><span className={`finance-type finance-type--${record.recordType}`}>{typeLabels[record.recordType] ?? record.recordType}</span><span className={`finance-status finance-status--${record.status}`}>{statusLabels[record.status] ?? record.status}</span></div>
                  <h3>{record.description}</h3><p>{record.reference} · {record.category}{clientName ? ` · ${clientName}` : ''}</p>
                  <div className="finance-record-bottom"><strong>{money(Number(record.amount), record.currency)}</strong><span>{dateLabel(record.issuedAt)}{due ? ` · vence ${due}` : ''}</span></div>
                  {record.recordType === 'payment' && record.relatedInvoiceId && <small className="finance-payment-link">Associado à fatura {data.records.find((invoice) => invoice.id === record.relatedInvoiceId)?.reference ?? '—'}</small>}
                  {canManage && record.recordType === 'expense' && <form action={updateFinancialStatus} className="finance-status-form"><input type="hidden" name="recordId" value={record.id} /><label className="sr-only" htmlFor={`expense-status-${record.id}`}>Estado da despesa {record.reference}</label><select className="management-input" id={`expense-status-${record.id}`} name="status" defaultValue={record.status}>{(['pending', 'paid', 'cancelled'] as const).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select><button className="button-secondary" type="submit">Atualizar estado</button></form>}
                </article>
              })}</div> : <div className="finance-empty"><span className="finance-empty-mark">Kz</span><strong>Ainda sem movimentos</strong><p>O primeiro lançamento financeiro aparecerá aqui, com referência e histórico auditável.</p></div>}
            </section>
          </div>
        ) : (
          <section className="management-card finance-ledger finance-readonly">
            <div className="management-card-heading"><div><span className="management-card-kicker">LIVRO FINANCEIRO</span><h2>Movimentos recentes</h2></div><span className="management-count">{data.records.length}</span></div>
            <div className="finance-record-list">{data.records.map((record) => <article className="finance-record" key={record.id}><div className="finance-record-main"><span className={`finance-type finance-type--${record.recordType}`}>{typeLabels[record.recordType] ?? record.recordType}</span><span className={`finance-status finance-status--${record.status}`}>{statusLabels[record.status] ?? record.status}</span></div><h3>{record.description}</h3><p>{record.reference} · {record.category}</p><div className="finance-record-bottom"><strong>{money(Number(record.amount), record.currency)}</strong><span>{dateLabel(record.issuedAt)}</span></div></article>)}</div>
          </section>
        )}
      </div>
    </WorkspaceShell>
  )
}
