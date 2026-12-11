'use client'

import { Banknote, Clock, Plus, Receipt, Trash2 } from 'lucide-react'
import { billTimeEntry, createTimeEntry, deleteTimeEntry } from '@/app/workspace/timesheet/actions'

export type TimeEntryRecord = {
  id: string
  userId: string
  userName: string | null
  description: string
  workDate: string
  durationMinutes: number
  hourlyRate: number
  billable: boolean
  status: string
  clientName: string | null
  caseReference: string | null
}

const formatHours = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h}h ${String(m).padStart(2, '0')}m`
}

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 2 }).format(val)

export function TimesheetPanel({
  entries,
  clients,
  cases,
  currentUserId,
  canBill,
  result,
}: {
  entries: TimeEntryRecord[]
  clients: { id: string; name: string }[]
  cases: { id: string; reference: string; title: string }[]
  currentUserId: string
  canBill: boolean
  result?: string
}) {
  const todayStr = new Date().toISOString().slice(0, 10)
  const totalMinutes = entries.reduce((sum, e) => sum + e.durationMinutes, 0)
  const unbilledMinutes = entries.filter((e) => e.status === 'unbilled').reduce((sum, e) => sum + e.durationMinutes, 0)
  const unbilledValue = entries
    .filter((e) => e.status === 'unbilled' && e.billable)
    .reduce((sum, e) => sum + (e.durationMinutes / 60) * e.hourlyRate, 0)

  return (
    <div className="legal-page">
      <section className="documents-intro">
        <div>
          <span className="management-card-kicker">TIMESHEET &amp; HONORÁRIOS</span>
          <h1>Registo de horas por processo.</h1>
          <p>Aponte o tempo dedicado a cada cliente e processo e converta horas faturáveis diretamente em faturas no Financeiro.</p>
        </div>
        <div className="documents-intro-mark" aria-hidden="true"><Clock /></div>
      </section>

      {result === 'created' && <p className="management-result" role="status">Registo de horas guardado com sucesso.</p>}
      {result === 'billed' && <p className="management-result" role="status">Fatura gerada no módulo Financeiro e horas marcadas como faturadas.</p>}
      {result === 'deleted' && <p className="management-result" role="status">Registo removido do timesheet.</p>}
      {(result === 'invalid' || result === 'error' || result === 'bill-error') && (
        <p className="management-result management-result--error" role="status">
          {result === 'bill-error' ? 'Não foi possível gerar a fatura. Verifique se o valor/hora é superior a zero.' : 'Verifique os dados do apontamento de horas.'}
        </p>
      )}

      <div className="legal-summary-row">
        <div>
          <span className="legal-summary-icon"><Clock aria-hidden="true" /></span>
          <span><strong>{formatHours(totalMinutes)}</strong><small>total registado</small></span>
        </div>
        <div>
          <span className="legal-summary-icon"><Banknote aria-hidden="true" /></span>
          <span><strong>{formatHours(unbilledMinutes)}</strong><small>por faturar ({formatCurrency(unbilledValue)})</small></span>
        </div>
      </div>

      <div className="management-grid management-grid--two legal-grid">
        <section className="management-card" aria-labelledby="timesheet-create-heading">
          <div className="management-card-heading">
            <div>
              <span className="management-card-kicker">APONTAMENTO</span>
              <h2 id="timesheet-create-heading">Registar horas trabalhadas</h2>
            </div>
            <span className="legal-heading-icon"><Plus aria-hidden="true" /></span>
          </div>
          <form action={createTimeEntry} className="management-form">
            <label className="management-label">Descrição da atividade<input className="management-input" name="description" required minLength={3} maxLength={500} placeholder="Ex.: Elaboração de contestação e análise documental" /></label>
            <div className="legal-form-grid">
              <label className="management-label">Data<input className="management-input" type="date" name="workDate" required defaultValue={todayStr} /></label>
              <label className="management-label">Duração (minutos)<input className="management-input" type="number" name="durationMinutes" min={1} max={1440} required defaultValue={60} /></label>
            </div>
            <div className="legal-form-grid">
              <label className="management-label">Valor / hora (AOA)<input className="management-input" type="number" name="hourlyRate" min={0} step="0.01" defaultValue={25000} /></label>
              <label className="management-label">Processo <span className="optional-label">OPCIONAL</span><select className="management-input" name="caseId" defaultValue=""><option value="">Sem processo</option>{cases.map((c) => <option key={c.id} value={c.id}>{c.reference} · {c.title}</option>)}</select></label>
            </div>
            <label className="management-label">Cliente <span className="optional-label">OPCIONAL</span><select className="management-input" name="clientId" defaultValue=""><option value="">Automático pelo processo / nenhum</option>{clients.map((cl) => <option key={cl.id} value={cl.id}>{cl.name}</option>)}</select></label>
            <label className="legal-checkbox"><input type="checkbox" name="billable" defaultChecked /> Horas faturáveis ao cliente</label>
            <button type="submit" className="button-primary management-submit">Registar horas</button>
          </form>
        </section>

        <section className="management-card" aria-labelledby="timesheet-list-heading">
          <div className="management-card-heading">
            <div>
              <span className="management-card-kicker">HISTÓRICO</span>
              <h2 id="timesheet-list-heading">Registos de tempo</h2>
            </div>
            <span className="management-count">{String(entries.length).padStart(2, '0')}</span>
          </div>
          <div className="management-record-list">
            {entries.length === 0 ? (
              <p className="management-empty">Ainda não existem horas registadas.</p>
            ) : (
              entries.map((entry) => {
                const total = (entry.durationMinutes / 60) * entry.hourlyRate
                return (
                  <article key={entry.id} className="management-record">
                    <div className="management-record-top">
                      <strong>{entry.description}</strong>
                      <span className={`management-status${entry.status === 'billed' ? '' : entry.status === 'non_billable' ? ' management-status--inactive' : ''}`}>
                        {entry.status === 'billed' ? 'FATURADO' : entry.status === 'unbilled' ? 'POR FATURAR' : 'NÃO FATURÁVEL'}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-muted, #475569)', marginTop: '0.35rem' }}>
                      {entry.workDate} · <strong>{formatHours(entry.durationMinutes)}</strong>
                      {entry.billable ? ` · ${formatCurrency(total)}` : ''}
                      {entry.userName ? ` · ${entry.userName}` : ''}
                    </p>
                    {(entry.caseReference || entry.clientName) && (
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-muted, #64748b)' }}>
                        {[entry.caseReference, entry.clientName].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
                      {canBill && entry.status === 'unbilled' && entry.billable && entry.hourlyRate > 0 && (
                        <form action={billTimeEntry}>
                          <input type="hidden" name="entryId" value={entry.id} />
                          <button type="submit" className="button-secondary">
                            <Receipt size={14} aria-hidden="true" /> Gerar fatura
                          </button>
                        </form>
                      )}
                      {entry.status !== 'billed' && (entry.userId === currentUserId || canBill) && (
                        <form action={deleteTimeEntry}>
                          <input type="hidden" name="entryId" value={entry.id} />
                          <button type="submit" className="button-secondary">
                            <Trash2 size={14} aria-hidden="true" /> Excluir
                          </button>
                        </form>
                      )}
                    </div>
                  </article>
                )
              })
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
