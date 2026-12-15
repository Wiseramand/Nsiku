import { and, desc, eq, inArray } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { MessageCircle, LifeBuoy, BookOpen, Clock3 } from 'lucide-react'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { nsikuKnowledgeArticles, nsikuSupportMessages, nsikuSupportTickets, lawFirmMemberships, user as userTable } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'
import { createSupportTicket, replyToSupportTicket } from './actions'

export const metadata = { title: 'Centro de suporte | NSIKU' }

const statusLabels: Record<string, string> = { open: 'Aberto', pending: 'A aguardar resposta', resolved: 'Resolvido', closed: 'Fechado' }

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('dashboard.read', { allowWhenSuspended: true })
  const firm = context.workspace.firm
  if (!firm) notFound()
  const { result } = await searchParams
  const data = await db.transaction(async (tx) => {
    await setTenantContext(tx, context.session.user.id, context.workspace.tenantId)
    const ticketFilter = context.workspace.roleCode === 'firm_admin'
      ? eq(nsikuSupportTickets.firmId, context.workspace.tenantId)
      : and(eq(nsikuSupportTickets.firmId, context.workspace.tenantId), eq(nsikuSupportTickets.createdBy, context.session.user.id))
    const tickets = await tx.select().from(nsikuSupportTickets).where(ticketFilter).orderBy(desc(nsikuSupportTickets.updatedAt)).limit(20)
    const messages = tickets.length ? await tx.select().from(nsikuSupportMessages).where(and(
      eq(nsikuSupportMessages.firmId, context.workspace.tenantId),
      inArray(nsikuSupportMessages.ticketId, tickets.map(({ id }) => id)),
      eq(nsikuSupportMessages.isInternal, false),
    )).orderBy(nsikuSupportMessages.createdAt) : []
    const articles = await tx.select().from(nsikuKnowledgeArticles).where(eq(nsikuKnowledgeArticles.isPublished, true)).orderBy(desc(nsikuKnowledgeArticles.updatedAt)).limit(8)
    const members = await tx.select({ userId: lawFirmMemberships.userId, name: userTable.name }).from(lawFirmMemberships).innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId)).where(eq(lawFirmMemberships.tenantId, context.workspace.tenantId))
    return { tickets, messages, articles, members }
  })
  const firmMemberIds = new Set(data.members.map((m) => m.userId))
  const memberNames = new Map(data.members.map((m) => [m.userId, m.name]))
  const senderLabel = (senderId: string) => senderId === context.session.user.id
    ? 'Você'
    : firmMemberIds.has(senderId) ? (memberNames.get(senderId) || 'A sua equipa') : 'Equipa NSIKU'
  const messagesByTicket = new Map<string, typeof data.messages>()
  for (const message of data.messages) messagesByTicket.set(message.ticketId, [...(messagesByTicket.get(message.ticketId) ?? []), message])
  const resultMessages: Record<string, string> = {
    'ticket-created': 'Pedido enviado. A equipa de suporte responderá nesta conversa.',
    'reply-sent': 'Resposta enviada.',
    invalid: 'Preencha o assunto e uma descrição com os detalhes necessários.',
    'ticket-unavailable': 'Este pedido já não está disponível para resposta.',
  }

  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={firm} permissions={context.permissions}>
    <div className="workspace-heading"><div><span className="eyebrow">AJUDA E ACOMPANHAMENTO</span><h1>Estamos aqui para ajudar.</h1><p>Encontre orientação ou fale com a equipa NSIKU em segurança.</p></div><span className="date-chip">SUPORTE DO ESCRITÓRIO</span></div>
    {result && resultMessages[result] && <p className={`support-notice${result === 'invalid' || result === 'ticket-unavailable' ? ' support-notice--error' : ''}`} role={result === 'invalid' ? 'alert' : 'status'}>{resultMessages[result]}</p>}
    <div className="support-layout">
      <section className="support-card"><div className="support-card-heading"><div><span className="eyebrow">NOVO PEDIDO</span><h2>Como podemos ajudar?</h2></div><LifeBuoy size={21} aria-hidden="true" /></div>
        <form action={createSupportTicket} className="support-form"><label>Assunto<input name="subject" required minLength={4} maxLength={160} placeholder="Ex.: Acesso à equipa" /></label><label>Prioridade<select name="priority" defaultValue="normal"><option value="normal">Normal</option><option value="high">Alta</option></select></label><label>Detalhes<textarea name="body" required minLength={10} maxLength={4000} rows={5} placeholder="Descreva o que aconteceu e o que esperava que acontecesse." /></label><button className="button-primary">Enviar pedido</button><small>Não inclua informação confidencial de clientes ou documentos privilegiados.</small></form>
      </section>
      <section className="support-card"><div className="support-card-heading"><div><span className="eyebrow">BASE DE CONHECIMENTO</span><h2>Orientação rápida</h2></div><BookOpen size={21} aria-hidden="true" /></div>
        {data.articles.length ? <div className="knowledge-list">{data.articles.map((article) => <details key={article.id}><summary><span>{article.category}</span><strong>{article.title}</strong></summary><p>{article.body}</p></details>)}</div> : <div className="support-empty"><BookOpen size={20} /><p>Os guias de utilização aparecerão aqui assim que forem publicados.</p></div>}
      </section>
    </div>
    <section className="support-card support-tickets"><div className="support-card-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Pedidos recentes</h2></div><span className="support-count">{data.tickets.length}</span></div>
      {data.tickets.length ? <div className="support-ticket-list">{data.tickets.map((ticket) => <article className="support-ticket" key={ticket.id}><div className="support-ticket-title"><div><span className="eyebrow">{ticket.priority === 'high' ? 'PRIORIDADE ALTA' : 'SUPORTE NSIKU'}</span><h3>{ticket.subject}</h3></div><span className={`ticket-status ticket-status--${ticket.status}`}>{statusLabels[ticket.status] ?? ticket.status}</span></div>
        <div className="support-thread">{(messagesByTicket.get(ticket.id) ?? []).map((message) => <div className={`support-message${message.senderId === context.session.user.id ? ' support-message--mine' : ''}`} key={message.id}><p>{message.body}</p><small>{senderLabel(message.senderId)} · {new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(message.createdAt)}</small></div>)}</div>
        {ticket.status !== 'closed' && <form action={replyToSupportTicket} className="support-reply"><input type="hidden" name="ticketId" value={ticket.id} /><label className="sr-only" htmlFor={`reply-${ticket.id}`}>Responder ao pedido {ticket.subject}</label><input id={`reply-${ticket.id}`} name="body" required maxLength={4000} placeholder="Escreva uma resposta…" /><button className="button-secondary">Responder</button></form>}
        </article>)}</div> : <div className="support-empty"><MessageCircle size={20} /><p>Ainda não há pedidos. Se precisar de ajuda, envie uma mensagem acima.</p></div>}
      <p className="support-footnote"><Clock3 size={14} /> A equipa acompanha os pedidos em dias úteis.</p>
    </section>
  </WorkspaceShell>
}
