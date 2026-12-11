'use client'

import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, MailCheck, Plus, Search } from 'lucide-react'
import { createCorrespondence, updateCorrespondenceStatus } from '@/app/workspace/correspondence/actions'

export type CorrespondenceRecord = {
  id: string
  protocolNumber: string
  direction: string
  subject: string
  counterparty: string
  channel: string
  externalReference: string | null
  recordedDate: string
  status: string
  notes: string
  clientName: string | null
  caseReference: string | null
}

const channelLabels: Record<string, string> = {
  hand_delivered: 'Entrega em mão / Protocolo físico',
  court_filing: 'Protocolo judicial / Tribunal',
  email: 'Correio eletrónico',
  courier: 'Correio expresso / Estafeta',
  mail: 'Correio postal',
}

const statusLabels: Record<string, string> = {
  registered: 'REGISTADO',
  pending_reply: 'AGUARDA RESPOSTA',
  replied: 'RESPONDIDO',
  archived: 'ARQUIVADO',
}

export function CorrespondencePanel({
  items,
  clients,
  cases,
  canCreate,
  result,
}: {
  items: CorrespondenceRecord[]
  clients: { id: string; name: string }[]
  cases: { id: string; reference: string; title: string }[]
  canCreate: boolean
  result?: string
}) {
  const [query, setQuery] = useState('')
  const [directionFilter, setDirectionFilter] = useState<'all' | 'incoming' | 'outgoing'>('all')
  const todayStr = new Date().toISOString().slice(0, 10)

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-AO')
    return items.filter((item) => {
      if (directionFilter !== 'all' && item.direction !== directionFilter) return false
      if (!q) return true
      return `${item.protocolNumber} ${item.subject} ${item.counterparty} ${item.externalReference ?? ''} ${item.caseReference ?? ''}`
        .toLocaleLowerCase('pt-AO')
        .includes(q)
    })
  }, [items, query, directionFilter])

  return (
    <div className="legal-page">
      <section className="documents-intro">
        <div>
          <span className="management-card-kicker">PROTOCOLO &amp; CORRESPONDÊNCIA</span>
          <h1>Registo oficial de ofícios e notificações.</h1>
          <p>Controle a entrada e saída de ofícios, notificações judiciais e correspondência com numeração automática de protocolo.</p>
        </div>
        <div className="documents-intro-mark" aria-hidden="true"><MailCheck /></div>
      </section>

      {result === 'created' && <p className="management-result" role="status">Correspondência protocolada com número oficial do escritório.</p>}
      {result === 'updated' && <p className="management-result" role="status">Estado do protocolo atualizado.</p>}
      {(result === 'invalid' || result === 'error') && <p className="management-result management-result--error" role="status">Verifique os campos do protocolo e tente novamente.</p>}

      <div className="management-grid management-grid--two legal-grid">
        {canCreate && (
          <section className="management-card" aria-labelledby="correspondence-create-heading">
            <div className="management-card-heading">
              <div>
                <span className="management-card-kicker">NOVO PROTOCOLO</span>
                <h2 id="correspondence-create-heading">Registar entrada ou saída</h2>
              </div>
              <span className="legal-heading-icon"><Plus aria-hidden="true" /></span>
            </div>
            <form action={createCorrespondence} className="management-form">
              <div className="legal-form-grid">
                <label className="management-label">
                  Movimento
                  <select className="management-input" name="direction" defaultValue="outgoing">
                    <option value="outgoing">Saída (Ofício / Carta enviada)</option>
                    <option value="incoming">Entrada (Notificação / Ofício recebido)</option>
                  </select>
                </label>
                <label className="management-label">
                  Data
                  <input className="management-input" type="date" name="recordedDate" required defaultValue={todayStr} />
                </label>
              </div>
              <label className="management-label">Assunto / Objeto<input className="management-input" name="subject" required minLength={3} maxLength={200} placeholder="Ex.: Ofício de junção de procuração" /></label>
              <label className="management-label">Entidade / Destinatário / Remetente<input className="management-input" name="counterparty" required minLength={2} maxLength={180} placeholder="Ex.: Tribunal da Comarca de Luanda — 2.ª Secção" /></label>
              <div className="legal-form-grid">
                <label className="management-label">
                  Meio de envio / receção
                  <select className="management-input" name="channel" defaultValue="court_filing">
                    <option value="court_filing">Protocolo judicial / Tribunal</option>
                    <option value="hand_delivered">Entrega em mão</option>
                    <option value="email">Correio eletrónico</option>
                    <option value="courier">Estafeta / Expresso</option>
                    <option value="mail">Correio postal</option>
                  </select>
                </label>
                <label className="management-label">Ref. externa <span className="optional-label">OPCIONAL</span><input className="management-input" name="externalReference" maxLength={100} placeholder="N.º do ofício recebido" /></label>
              </div>
              <div className="legal-form-grid">
                <label className="management-label">Processo <span className="optional-label">OPCIONAL</span><select className="management-input" name="caseId" defaultValue=""><option value="">Sem processo</option>{cases.map((c) => <option key={c.id} value={c.id}>{c.reference} · {c.title}</option>)}</select></label>
                <label className="management-label">Cliente <span className="optional-label">OPCIONAL</span><select className="management-input" name="clientId" defaultValue=""><option value="">Automático / nenhum</option>{clients.map((cl) => <option key={cl.id} value={cl.id}>{cl.name}</option>)}</select></label>
              </div>
              <label className="management-label">Observações <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="notes" rows={2} maxLength={1500} /></label>
              <button type="submit" className="button-primary management-submit">Gerar protocolo</button>
            </form>
          </section>
        )}

        <section className="management-card" aria-labelledby="correspondence-list-heading">
          <div className="management-card-heading">
            <div>
              <span className="management-card-kicker">LIVRO DE PROTOCOLO</span>
              <h2 id="correspondence-list-heading">Correspondência registada</h2>
            </div>
            <span className="management-count">{String(filtered.length).padStart(2, '0')}</span>
          </div>

          <div className="documents-library-tools" style={{ marginBottom: '1rem' }}>
            <label className="documents-search">
              <Search aria-hidden="true" />
              <span className="sr-only">Pesquisar protocolo</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pesquisar por n.º protocolo, assunto ou entidade" />
            </label>
            <select className="management-input documents-folder-filter" value={directionFilter} onChange={(e) => setDirectionFilter(e.target.value as 'all' | 'incoming' | 'outgoing')}>
              <option value="all">Todas</option>
              <option value="incoming">Entradas</option>
              <option value="outgoing">Saídas</option>
            </select>
          </div>

          <div className="management-record-list">
            {filtered.length === 0 ? (
              <p className="management-empty">Sem registos de correspondência para os filtros selecionados.</p>
            ) : (
              filtered.map((item) => (
                <article key={item.id} className="management-record">
                  <div className="management-record-top">
                    <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="management-status">
                        {item.direction === 'incoming' ? <ArrowDownLeft size={12} style={{ display: 'inline', marginRight: '0.2rem' }} /> : <ArrowUpRight size={12} style={{ display: 'inline', marginRight: '0.2rem' }} />}
                        {item.protocolNumber}
                      </span>
                      <strong>{item.subject}</strong>
                    </div>
                    <span className={`management-status${item.status === 'pending_reply' ? ' management-status--inactive' : ''}`}>
                      {statusLabels[item.status] ?? item.status}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-muted, #475569)', marginTop: '0.35rem' }}>
                    <strong>{item.counterparty}</strong> · {item.recordedDate} · {channelLabels[item.channel] ?? item.channel}
                  </p>
                  {(item.caseReference || item.clientName || item.externalReference) && (
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-muted, #64748b)' }}>
                      {[item.caseReference, item.clientName, item.externalReference ? `Ref. ext.: ${item.externalReference}` : null].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {item.notes && <p style={{ fontSize: '0.82rem', marginTop: '0.3rem' }}>{item.notes}</p>}
                  {canCreate && (
                    <form action={updateCorrespondenceStatus} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.6rem' }}>
                      <input type="hidden" name="correspondenceId" value={item.id} />
                      <select className="management-input" name="status" defaultValue={item.status} style={{ maxWidth: '180px' }}>
                        <option value="registered">Registado</option>
                        <option value="pending_reply">Aguarda resposta</option>
                        <option value="replied">Respondido</option>
                        <option value="archived">Arquivado</option>
                      </select>
                      <button type="submit" className="button-secondary">Atualizar estado</button>
                    </form>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
