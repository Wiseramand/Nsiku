import Link from 'next/link'
import { desc, eq, inArray } from 'drizzle-orm'
import { ArrowLeft, LifeBuoy } from 'lucide-react'
import { db } from '@/lib/db'
import { lawFirms, nsikuSupportMessages, nsikuSupportTickets, user as userTable } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'
import { respondToSupportTicket, updateSupportTicketStatus } from './actions'

export const metadata = { title: 'Suporte | Administração NSIKU' }

const labels: Record<string, string> = { open: 'Aberto', pending: 'A aguardar', resolved: 'Resolvido', closed: 'Fechado' }

export default async function PlatformSupportPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  await requirePlatformAdmin()
  const { result } = await searchParams
  const tickets = await db.select({
    id: nsikuSupportTickets.id, firmId: nsikuSupportTickets.firmId, firmName: lawFirms.name,
    createdBy: nsikuSupportTickets.createdBy, creatorName: userTable.name, subject: nsikuSupportTickets.subject,
    priority: nsikuSupportTickets.priority, status: nsikuSupportTickets.status, assignedTo: nsikuSupportTickets.assignedTo,
    createdAt: nsikuSupportTickets.createdAt, updatedAt: nsikuSupportTickets.updatedAt,
  }).from(nsikuSupportTickets).innerJoin(lawFirms, eq(lawFirms.id, nsikuSupportTickets.firmId))
    .innerJoin(userTable, eq(userTable.id, nsikuSupportTickets.createdBy)).orderBy(desc(nsikuSupportTickets.updatedAt)).limit(60)
  const messages = tickets.length ? await db.select({
    id: nsikuSupportMessages.id, ticketId: nsikuSupportMessages.ticketId, senderId: nsikuSupportMessages.senderId,
    senderName: userTable.name, body: nsikuSupportMessages.body, isInternal: nsikuSupportMessages.isInternal, createdAt: nsikuSupportMessages.createdAt,
  }).from(nsikuSupportMessages).innerJoin(userTable, eq(userTable.id, nsikuSupportMessages.senderId))
    .where(inArray(nsikuSupportMessages.ticketId, tickets.map(({ id }) => id))).orderBy(nsikuSupportMessages.createdAt) : []
  const messagesByTicket = new Map<string, typeof messages>()
  for (const message of messages) messagesByTicket.set(message.ticketId, [...(messagesByTicket.get(message.ticketId) ?? []), message])
  const notices: Record<string, string> = { 'reply-sent': 'Resposta enviada ao escritório.', 'status-updated': 'Estado do pedido atualizado.', invalid: 'Revise os dados do pedido.', 'not-found': 'O pedido não foi encontrado.' }
  const openCount = tickets.filter(({ status }) => ['open', 'pending'].includes(status)).length

  return <main className="platform-admin-page"><header className="platform-admin-topbar"><span className="platform-admin-brand"><span className="platform-admin-monogram">N</span><span>NSIKU <small>SUPORTE DA PLATAFORMA</small></span></span><div className="platform-admin-identity"><Link href="/platform-admin"><ArrowLeft size={15} /> Administração</Link></div></header>
    <div className="platform-admin-content"><div className="platform-admin-heading"><div><span className="eyebrow">CENTRO DE SUPORTE</span><h1>Apoio aos escritórios.</h1><p>Pedidos e conversas de suporte, separados dos registos jurídicos dos escritórios.</p></div><span className="platform-admin-mode"><i /> {openCount} EM ACOMPANHAMENTO</span></div>
      {result && notices[result] && <p className="platform-admin-notice" role="status">{notices[result]}</p>}
      {tickets.length ? <div className="admin-ticket-list">{tickets.map((ticket) => <article className="admin-ticket" key={ticket.id}><div className="admin-ticket-heading"><div><span className="eyebrow">{ticket.firmName} · {ticket.creatorName}</span><h2>{ticket.subject}</h2><small>{ticket.priority === 'high' ? 'Prioridade alta' : 'Prioridade normal'} · Aberto {new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(ticket.createdAt)}</small></div><span className={`ticket-status ticket-status--${ticket.status}`}>{labels[ticket.status] ?? ticket.status}</span></div>
        <div className="admin-thread">{(messagesByTicket.get(ticket.id) ?? []).filter(({ isInternal }) => !isInternal).map((message) => <div className={`support-message${message.senderId === ticket.createdBy ? '' : ' support-message--mine'}`} key={message.id}><p>{message.body}</p><small>{message.senderName} · {new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(message.createdAt)}</small></div>)}</div>
        {ticket.status !== 'closed' && <form action={respondToSupportTicket} className="support-reply"><input type="hidden" name="ticketId" value={ticket.id} /><label className="sr-only" htmlFor={`admin-reply-${ticket.id}`}>Responder a {ticket.subject}</label><input id={`admin-reply-${ticket.id}`} name="body" required maxLength={4000} placeholder="Responder ao escritório…" /><button className="button-primary">Enviar resposta</button></form>}
        <form action={updateSupportTicketStatus} className="admin-ticket-status"><input type="hidden" name="ticketId" value={ticket.id} /><label htmlFor={`status-${ticket.id}`}>Estado</label><select id={`status-${ticket.id}`} name="status" defaultValue={ticket.status}><option value="open">Aberto</option><option value="pending">A aguardar resposta</option><option value="resolved">Resolvido</option><option value="closed">Fechado</option></select><button className="button-secondary">Atualizar</button></form>
      </article>)}</div> : <div className="admin-ticket-empty"><LifeBuoy size={24} /><h2>Sem pedidos neste momento</h2><p>Os novos pedidos dos escritórios aparecerão nesta fila.</p></div>}
    </div>
  </main>
}
