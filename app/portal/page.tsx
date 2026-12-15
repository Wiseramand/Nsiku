import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmClientMessages, lawFirmClientPortalAccess, lawFirmClients, lawFirmDocuments, lawFirmFinancialRecords, lawFirmMemberships, lawFirms } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { getFirmBilling } from '@/lib/subscription'
import { requestClientMeeting, sendClientPortalMessage } from '@/app/workspace/portal/actions'
import { LeaveSessionButton } from '@/components/auth/leave-session-button'

export const metadata = { title: 'Portal do cliente | NSIKU', description: 'Acompanhe processos, documentos partilhados, pagamentos e comunicações com o seu escritório jurídico.' }

function documentText(content: unknown): string {
  if (!content || typeof content !== 'object') return ''
  const value = content as { text?: unknown; content?: unknown[] }
  const own = typeof value.text === 'string' ? value.text : ''
  return [own, ...(Array.isArray(value.content) ? value.content.map(documentText) : [])].filter(Boolean).join(' ')
}

const money = (amount: number, currency: string) => new Intl.NumberFormat('pt-AO', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
const dateLabel = (date: Date | string | null) => date ? new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(new Date(date)) : 'A definir'

export default async function ClientPortalPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/portal/entrar')
  const { result } = await searchParams
  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
    const [access] = await tx.select({ tenantId: lawFirmClientPortalAccess.tenantId, clientId: lawFirmClientPortalAccess.clientId })
      .from(lawFirmClientPortalAccess)
      .where(and(eq(lawFirmClientPortalAccess.userId, session.user.id), eq(lawFirmClientPortalAccess.status, 'active')))
      .orderBy(desc(lawFirmClientPortalAccess.createdAt)).limit(1)
    if (!access) return null
    await setTenantContext(tx, session.user.id, access.tenantId)
    const [client] = await tx.select({ id: lawFirmClients.id, name: lawFirmClients.fullName })
      .from(lawFirmClients).where(and(eq(lawFirmClients.id, access.clientId), eq(lawFirmClients.tenantId, access.tenantId), eq(lawFirmClients.status, 'active'))).limit(1)
    if (!client) return null
    const [firm] = await tx.select({ name: lawFirms.name }).from(lawFirms).where(eq(lawFirms.id, access.tenantId)).limit(1)
    const cases = await tx.select({ id: lawFirmCases.id, reference: lawFirmCases.caseReference, title: lawFirmCases.title, area: lawFirmCases.areaOfLaw, status: lawFirmCases.status, nextHearingAt: lawFirmCases.nextHearingAt, nextDeadlineAt: lawFirmCases.nextDeadlineAt })
      .from(lawFirmCases).where(and(eq(lawFirmCases.tenantId, access.tenantId), eq(lawFirmCases.clientId, client.id))).orderBy(desc(lawFirmCases.updatedAt)).limit(100)
    const documents = await tx.select({ id: lawFirmDocuments.id, title: lawFirmDocuments.title, content: lawFirmDocuments.content, updatedAt: lawFirmDocuments.updatedAt })
      .from(lawFirmDocuments).where(and(eq(lawFirmDocuments.tenantId, access.tenantId), eq(lawFirmDocuments.clientId, client.id), eq(lawFirmDocuments.portalShared, true), eq(lawFirmDocuments.isPrivate, false), isNull(lawFirmDocuments.archivedAt))).orderBy(desc(lawFirmDocuments.updatedAt)).limit(100)
    const records = await tx.select({ id: lawFirmFinancialRecords.id, reference: lawFirmFinancialRecords.reference, description: lawFirmFinancialRecords.description, recordType: lawFirmFinancialRecords.recordType, amount: lawFirmFinancialRecords.amount, currency: lawFirmFinancialRecords.currency, status: lawFirmFinancialRecords.status, dueDate: lawFirmFinancialRecords.dueDate, issuedAt: lawFirmFinancialRecords.issuedAt })
      .from(lawFirmFinancialRecords).where(and(eq(lawFirmFinancialRecords.tenantId, access.tenantId), eq(lawFirmFinancialRecords.clientId, client.id))).orderBy(desc(lawFirmFinancialRecords.issuedAt)).limit(100)
    const messages = await tx.select({ id: lawFirmClientMessages.id, senderType: lawFirmClientMessages.senderType, body: lawFirmClientMessages.body, createdAt: lawFirmClientMessages.createdAt, readAt: lawFirmClientMessages.readAt })
      .from(lawFirmClientMessages).where(and(eq(lawFirmClientMessages.tenantId, access.tenantId), eq(lawFirmClientMessages.clientId, client.id))).orderBy(asc(lawFirmClientMessages.createdAt)).limit(100)
    const unreadFromFirm = messages.filter((message) => message.senderType === 'firm' && !message.readAt).length
    if (unreadFromFirm > 0) {
      await tx.update(lawFirmClientMessages).set({ readAt: new Date() })
        .where(and(eq(lawFirmClientMessages.tenantId, access.tenantId), eq(lawFirmClientMessages.clientId, client.id), eq(lawFirmClientMessages.senderType, 'firm'), isNull(lawFirmClientMessages.readAt)))
    }
    return { tenantId: access.tenantId, firmName: firm?.name ?? 'NSIKU', clientName: client.name, cases, documents, records: records.filter((record) => ['invoice', 'payment'].includes(record.recordType)), messages, unreadFromFirm }
  })
  if (!data) {
    const [membership] = await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
      return tx.select({ id: lawFirmMemberships.id }).from(lawFirmMemberships).where(eq(lawFirmMemberships.userId, session.user.id)).limit(1)
    })
    if (membership) redirect('/workspace')
    return (
      <main className="portal-auth-page">
        <header className="client-portal-topbar">
          <a className="client-portal-brand" href="/portal"><span className="client-portal-mark" aria-hidden="true">NS</span><span>NSIKU<small>PORTAL DO CLIENTE</small></span></a>
          <div className="client-portal-user"><span>ESPAÇO SEGURO</span><span>{session.user.email}</span></div>
        </header>
        <div className="portal-auth-body">
          <section className="portal-auth-card">
            <span className="eyebrow">PORTAL DO CLIENTE</span>
            <h1>O seu acesso ainda não foi activado.</h1>
            <p>Peça ao seu escritório o <strong>link de acesso ao portal</strong>. Quando o receber por WhatsApp ou e-mail, abra-o e escolha uma palavra-passe — o acesso fica pronto na hora.</p>
            <LeaveSessionButton label="Entrar com outra conta" redirectTo="/portal/entrar" />
          </section>
        </div>
        <footer className="client-portal-footer portal-auth-footer"><span>NSIKU · INFORMAÇÃO PROTEGIDA</span><span>Este portal apresenta apenas informação autorizada pelo seu escritório.</span></footer>
      </main>
    )
  }
  const billing = await getFirmBilling(data.tenantId)
  if (billing.suspended || !billing.modules.includes('portal')) {
    return (
      <main className="portal-auth-page">
        <header className="client-portal-topbar">
          <a className="client-portal-brand" href="/portal"><span className="client-portal-mark" aria-hidden="true">NS</span><span>NSIKU<small>PORTAL DO CLIENTE</small></span></a>
          <div className="client-portal-user"><span>ESPAÇO SEGURO</span><span>{session.user.email}</span></div>
        </header>
        <div className="portal-auth-body">
          <section className="portal-auth-card">
            <span className="eyebrow">PORTAL DO CLIENTE</span>
            <h1>O portal está temporariamente indisponível.</h1>
            <p>O acesso ao portal do cliente não está ativo neste momento para <strong>{data.firmName}</strong>. Contacte o seu escritório para mais informações.</p>
            <LeaveSessionButton label="Entrar com outra conta" redirectTo="/portal/entrar" />
          </section>
        </div>
        <footer className="client-portal-footer portal-auth-footer"><span>NSIKU · INFORMAÇÃO PROTEGIDA</span><span>Este portal apresenta apenas informação autorizada pelo seu escritório.</span></footer>
      </main>
    )
  }
  const invoiceTotal = data.records.filter((record) => record.recordType === 'invoice' && record.status !== 'cancelled').reduce((total, record) => total + Number(record.amount), 0)

  return <main className="client-portal">
    <header className="client-portal-topbar"><a className="client-portal-brand" href="/portal"><span className="client-portal-mark" aria-hidden="true">NS</span><span>NSIKU<small>PORTAL DO CLIENTE</small></span></a><div className="client-portal-user"><span>Espaço seguro de {data.firmName}</span><span>{session.user.email}</span></div></header>
    <div className="client-portal-content">
      <section className="client-welcome"><div><span className="eyebrow">ÁREA RESERVADA · {data.firmName.toUpperCase()}</span><h1>Olá, {data.clientName.split(' ')[0]}.</h1><p>Acompanhe as informações que o seu escritório escolheu partilhar consigo.</p></div><span className="client-welcome-seal" aria-hidden="true">NS</span></section>
      {result === 'message-sent' && <p className="portal-notice" role="status">Mensagem enviada ao escritório.</p>}
      {result === 'meeting-requested' && <p className="portal-notice" role="status">Pedido de reunião enviado ao escritório. Será contactado para confirmar.</p>}
      <section className="client-portal-stats" aria-label="Resumo do seu acompanhamento"><article><span>PROCESSOS</span><strong>{data.cases.length.toString().padStart(2, '0')}</strong></article><article><span>DOCUMENTOS DISPONÍVEIS</span><strong>{data.documents.length.toString().padStart(2, '0')}</strong></article><article><span>FATURAÇÃO REGISTADA</span><strong>{money(invoiceTotal, 'AOA')}</strong></article></section>
      <div className="client-portal-grid">
        <section className="client-portal-card client-case-card"><div className="client-section-heading"><div><span className="management-card-kicker">ACOMPANHAMENTO JURÍDICO</span><h2>Os seus processos</h2></div><span>{data.cases.length}</span></div>{data.cases.length ? <div className="client-case-list">{data.cases.map((legalCase) => <article className="client-case-row" key={legalCase.id}><div className="client-case-symbol" aria-hidden="true">§</div><div className="client-case-copy"><span>{legalCase.reference} · {legalCase.area}</span><h3>{legalCase.title}</h3><p>Estado: {legalCase.status === 'open' ? 'Em curso' : legalCase.status === 'on_hold' ? 'Suspenso' : 'Concluído'}</p></div><div className="client-case-dates"><span>Próxima audiência</span><strong>{dateLabel(legalCase.nextHearingAt)}</strong><span>Prazo seguinte</span><strong>{dateLabel(legalCase.nextDeadlineAt)}</strong></div></article>)}</div> : <p className="portal-empty">Ainda não há processos associados ao seu acesso.</p>}</section>
        <section className="client-portal-card"><div className="client-section-heading"><div><span className="management-card-kicker">PARTILHA DO ESCRITÓRIO</span><h2>Documentos</h2></div><span>{data.documents.length}</span></div>{data.documents.length ? <div className="client-doc-list">{data.documents.map((document) => <article className="client-doc-row" key={document.id}><span className="client-doc-icon" aria-hidden="true">DOC</span><div><strong>{document.title}</strong><span>Atualizado em {dateLabel(document.updatedAt)}</span>{documentText(document.content) && <p>{documentText(document.content).slice(0, 220)}{documentText(document.content).length > 220 ? '…' : ''}</p>}</div></article>)}</div> : <p className="portal-empty">O escritório ainda não partilhou documentos.</p>}</section>
        <section className="client-portal-card"><div className="client-section-heading"><div><span className="management-card-kicker">INFORMAÇÃO FINANCEIRA</span><h2>Faturas e pagamentos</h2></div><span>{data.records.length}</span></div>{data.records.length ? <div className="client-invoice-list">{data.records.map((record) => <article className="client-invoice-row" key={record.id}><div><strong>{record.description}</strong><span>{record.reference} · {dateLabel(record.issuedAt)}</span></div><div><strong>{money(Number(record.amount), record.currency)}</strong><span>{record.status === 'paid' ? 'Liquidada' : record.status === 'partial' ? 'Parcial' : record.status === 'cancelled' ? 'Cancelada' : 'Emitida'}</span></div></article>)}</div> : <p className="portal-empty">Não há faturas ou pagamentos partilhados.</p>}</section>
        <section className="client-portal-card client-messages-card"><div className="client-section-heading"><div><span className="management-card-kicker">CANAL DIRETO</span><h2>Mensagens</h2></div>{data.unreadFromFirm > 0 && <span className="portal-unread-chip">{data.unreadFromFirm} {data.unreadFromFirm === 1 ? 'nova' : 'novas'}</span>}<span>{data.messages.length}</span></div><div className="client-message-thread">{data.messages.length ? data.messages.map((message) => <article className={`client-message${message.senderType === 'client' ? ' client-message--mine' : ''}`} key={message.id}><div><strong>{message.senderType === 'client' ? 'Você' : data.firmName}</strong><time dateTime={message.createdAt.toISOString()}>{new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(message.createdAt)}</time></div><p>{message.body}</p></article>) : <p className="portal-empty">Inicie uma conversa segura com o escritório.</p>}</div><form className="client-message-form" action={sendClientPortalMessage}><label className="management-label" htmlFor="client-message">Nova mensagem</label><textarea className="management-input management-textarea" id="client-message" name="body" required maxLength={5000} placeholder="Escreva a sua mensagem…" /><button className="button-primary" type="submit">Enviar ao escritório <span aria-hidden="true">→</span></button></form><details className="client-meeting-request"><summary>Pedir uma reunião ao escritório</summary><form className="client-meeting-form" action={requestClientMeeting}><label className="management-label" htmlFor="meeting-subject">Assunto</label><input className="management-input" id="meeting-subject" name="subject" required maxLength={120} placeholder="Ex.: Assinar a procuração" /><label className="management-label" htmlFor="meeting-when">Data e hora preferidas (opcional)</label><input className="management-input" id="meeting-when" name="preferredAt" type="datetime-local" /><label className="management-label" htmlFor="meeting-note">Nota (opcional)</label><textarea className="management-input management-textarea" id="meeting-note" name="note" maxLength={500} placeholder="Algum detalhe adicional…" /><button className="button-secondary" type="submit">Enviar pedido de reunião <span aria-hidden="true">→</span></button></form></details></section>
      </div>
      <footer className="client-portal-footer"><span>NSIKU · INFORMAÇÃO PROTEGIDA</span><span>Este portal apresenta apenas informação autorizada pelo seu escritório.</span></footer>
    </div>
  </main>
}
