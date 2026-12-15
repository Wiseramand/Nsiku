import { desc, eq, inArray } from 'drizzle-orm'
import { LifeBuoy } from 'lucide-react'
import { db } from '@/lib/db'
import { lawFirms, nsikuSupportMessages, nsikuSupportTickets, user as userTable } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'
import { respondToSupportTicket, updateSupportTicketStatus } from './actions'
import { AdminLayout } from '@/components/platform-admin/admin-layout'
import { StatusBadge } from '@/components/platform-admin/status-badge'

export const metadata = { title: 'Suporte | NSIKU Admin' }

const notices: Record<string, string> = {
  'reply-sent':     'Resposta enviada ao escritório.',
  'status-updated': 'Estado do pedido atualizado.',
  'invalid':        'Revise os dados do pedido.',
  'not-found':      'O pedido não foi encontrado.',
}

export default async function PlatformSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>
}) {
  const admin = await requirePlatformAdmin()
  const { result } = await searchParams

  const tickets = await db
    .select({
      id: nsikuSupportTickets.id,
      firmId: nsikuSupportTickets.firmId,
      firmName: lawFirms.name,
      createdBy: nsikuSupportTickets.createdBy,
      creatorName: userTable.name,
      subject: nsikuSupportTickets.subject,
      priority: nsikuSupportTickets.priority,
      status: nsikuSupportTickets.status,
      createdAt: nsikuSupportTickets.createdAt,
      updatedAt: nsikuSupportTickets.updatedAt,
    })
    .from(nsikuSupportTickets)
    .innerJoin(lawFirms, eq(lawFirms.id, nsikuSupportTickets.firmId))
    .innerJoin(userTable, eq(userTable.id, nsikuSupportTickets.createdBy))
    .orderBy(desc(nsikuSupportTickets.updatedAt))
    .limit(60)

  const messages = tickets.length
    ? await db
        .select({
          id: nsikuSupportMessages.id,
          ticketId: nsikuSupportMessages.ticketId,
          senderId: nsikuSupportMessages.senderId,
          senderName: userTable.name,
          body: nsikuSupportMessages.body,
          isInternal: nsikuSupportMessages.isInternal,
          createdAt: nsikuSupportMessages.createdAt,
        })
        .from(nsikuSupportMessages)
        .innerJoin(userTable, eq(userTable.id, nsikuSupportMessages.senderId))
        .where(inArray(nsikuSupportMessages.ticketId, tickets.map(({ id }) => id)))
        .orderBy(nsikuSupportMessages.createdAt)
    : []

  const messagesByTicket = new Map<string, typeof messages>()
  for (const msg of messages) {
    messagesByTicket.set(msg.ticketId, [...(messagesByTicket.get(msg.ticketId) ?? []), msg])
  }

  const openCount     = tickets.filter(t => ['open', 'pending'].includes(t.status)).length
  const resolvedCount = tickets.filter(t => t.status === 'resolved').length
  const isSuccess     = result === 'reply-sent' || result === 'status-updated'

  return (
    <AdminLayout admin={admin}>
      <div className="workspace-content">

        {/* Cabeçalho */}
        <div className="workspace-heading">
          <div>
            <span className="eyebrow"><span className="eyebrow-line" />CENTRO DE SUPORTE</span>
            <h1>Apoio aos escritórios.</h1>
            <p>Pedidos e conversas de suporte, separados dos registos jurídicos.</p>
          </div>
          <div className="date-chip">{openCount} em aberto</div>
        </div>

        {/* Notificação */}
        {result && notices[result] && (
          <div
            className="rounded px-4 py-3 mb-6"
            style={{
              background: isSuccess ? 'rgba(95,118,94,0.08)' : 'rgba(154,63,54,0.08)',
              border: `1px solid ${isSuccess ? 'rgba(95,118,94,0.25)' : 'rgba(154,63,54,0.25)'}`,
              color: isSuccess ? '#3d5c3c' : '#9a3f36',
              fontSize: 12,
            }}
          >
            {notices[result]}
          </div>
        )}

        {/* Métricas */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: 'Em aberto',  value: openCount,       color: '#9a3f36' },
            { label: 'Resolvidos', value: resolvedCount,   color: '#5f765e' },
            { label: 'Total',      value: tickets.length,  color: '#987944' },
          ].map(({ label, value, color }) => (
            <div
              key={label}
              className="rounded p-4"
              style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}
            >
              <p style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.13em', color: '#85837d', textTransform: 'uppercase' }}>
                {label}
              </p>
              <p style={{ fontFamily: 'Georgia, serif', fontSize: 28, fontWeight: 400, color, marginTop: 4 }}>
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* Lista de tickets */}
        {tickets.length === 0 ? (
          <div
            className="rounded py-20 text-center"
            style={{ border: '1px dashed var(--nsiku-border)', background: '#fffefa' }}
          >
            <LifeBuoy style={{ width: 32, height: 32, color: '#d8d4c8', margin: '0 auto 16px' }} />
            <p style={{ fontSize: 13, color: 'var(--nsiku-ink)', fontWeight: 600 }}>
              Sem pedidos neste momento
            </p>
            <p style={{ fontSize: 11, color: '#85837d', marginTop: 6 }}>
              Os novos pedidos dos escritórios aparecerão nesta fila.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {tickets.map((ticket) => {
              const msgs = (messagesByTicket.get(ticket.id) ?? []).filter(m => !m.isInternal)

              return (
                <div
                  key={ticket.id}
                  className="rounded overflow-hidden"
                  style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}
                >
                  {/* Cabeçalho do ticket */}
                  <div
                    className="flex items-start justify-between gap-4 p-5"
                    style={{ borderBottom: '1px solid var(--nsiku-border)' }}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span style={{ fontSize: 10, fontWeight: 600, color: '#85837d' }}>
                          {ticket.firmName}
                        </span>
                        <span style={{ color: '#d8d4c8' }}>·</span>
                        <span style={{ fontSize: 10, color: '#85837d' }}>
                          {ticket.creatorName}
                        </span>
                        {ticket.priority === 'high' && (
                          <span
                            className="rounded-full px-2 py-0.5"
                            style={{ fontSize: 9, fontWeight: 600, background: 'rgba(154,63,54,0.08)', color: '#9a3f36', border: '1px solid rgba(154,63,54,0.2)' }}
                          >
                            ALTA PRIORIDADE
                          </span>
                        )}
                      </div>
                      <h2 style={{ fontFamily: 'Georgia, serif', fontSize: 17, fontWeight: 400, color: 'var(--nsiku-ink)', margin: '4px 0 6px' }}>
                        {ticket.subject}
                      </h2>
                      <p style={{ fontSize: 9, color: '#85837d', letterSpacing: '0.08em' }}>
                        {new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(ticket.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={ticket.status} labels={{ open: 'Aberto', pending: 'A aguardar', resolved: 'Resolvido', closed: 'Fechado' }} />
                  </div>

                  {/* Thread de mensagens */}
                  {msgs.length > 0 && (
                    <div
                      className="p-5 space-y-3"
                      style={{ background: 'var(--nsiku-ivory)', borderBottom: '1px solid var(--nsiku-border)' }}
                    >
                      {msgs.map((msg) => {
                        const isAdmin = msg.senderId !== ticket.createdBy
                        return (
                          <div key={msg.id} className={`flex ${isAdmin ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className="max-w-[80%] rounded px-4 py-3"
                              style={
                                isAdmin
                                  ? { background: 'var(--nsiku-ink)', color: '#f1eee7' }
                                  : { background: '#fffefa', border: '1px solid var(--nsiku-border)', color: 'var(--nsiku-ink)' }
                              }
                            >
                              <p style={{ fontSize: 12, lineHeight: 1.6 }}>{msg.body}</p>
                              <p style={{ fontSize: 9, marginTop: 6, opacity: 0.6, letterSpacing: '0.08em' }}>
                                {msg.senderName} · {new Intl.DateTimeFormat('pt-AO', { dateStyle: 'short', timeStyle: 'short' }).format(msg.createdAt)}
                              </p>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Acções */}
                  <div className="p-5 space-y-3">
                    {ticket.status !== 'closed' && (
                      <form action={respondToSupportTicket} className="flex gap-3">
                        <input type="hidden" name="ticketId" value={ticket.id} />
                        <div className="input-wrap flex-1">
                          <input
                            name="body"
                            required
                            maxLength={4000}
                            placeholder="Responder ao escritório…"
                          />
                        </div>
                        <button type="submit" className="button-primary" style={{ minHeight: 47, padding: '0 20px', whiteSpace: 'nowrap' }}>
                          Enviar
                        </button>
                      </form>
                    )}

                    <form action={updateSupportTicketStatus} className="flex items-center gap-3">
                      <input type="hidden" name="ticketId" value={ticket.id} />
                      <span className="field-label" style={{ whiteSpace: 'nowrap' }}>Estado</span>
                      <div className="input-wrap flex-1" style={{ minHeight: 40 }}>
                        <select
                          name="status"
                          defaultValue={ticket.status}
                          style={{ width: '100%', border: 0, outline: 0, background: 'transparent', color: 'var(--nsiku-ink)', fontSize: 12 }}
                        >
                          <option value="open">Aberto</option>
                          <option value="pending">A aguardar resposta</option>
                          <option value="resolved">Resolvido</option>
                          <option value="closed">Fechado</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        style={{ minHeight: 40, padding: '0 16px', border: '1px solid var(--nsiku-border)', borderRadius: 4, background: 'var(--nsiku-ivory)', color: '#7e7b73', fontSize: 9, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Actualizar
                      </button>
                    </form>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
