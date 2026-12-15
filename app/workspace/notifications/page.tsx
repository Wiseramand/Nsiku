import { and, desc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { Bell, Trash2 } from 'lucide-react'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmNotifications } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'
import { deleteNotification, markAllNotificationsRead } from './actions'

export const metadata = { title: 'Notificações | NSIKU' }

export default async function NotificationsPage() {
  const context = await requireWorkspacePermission('dashboard.read')

  const allNotifications = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    return tx
      .select()
      .from(lawFirmNotifications)
      .where(and(
        eq(lawFirmNotifications.tenantId, context.workspace.tenantId),
        eq(lawFirmNotifications.userId, context.session.user.id),
      ))
      .orderBy(desc(lawFirmNotifications.createdAt))
      .limit(100)
  })

  const unreadCount = allNotifications.filter(n => !n.readAt).length

  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm!} permissions={context.permissions}>
      <div className="workspace-heading">
        <div>
          <span className="eyebrow">CENTRO DE NOTIFICAÇÕES</span>
          <h1>Notificações.</h1>
          <p>Acompanhe tarefas, mensagens e atualizações do seu espaço de trabalho.</p>
        </div>
        <span className="date-chip">
          {unreadCount > 0 ? `${unreadCount} ${unreadCount === 1 ? 'não lida' : 'não lidas'}` : 'Tudo lido'}
        </span>
      </div>

      <section className="management-card" style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
        {allNotifications.length === 0 ? (
          <div style={{ padding: '48px 32px', textAlign: 'center' }}>
            <Bell style={{ width: 48, height: 48, margin: '0 auto 16px', color: '#d8d4c8' }} />
            <p style={{ fontSize: 14, color: '#85837d', margin: 0 }}>Sem notificações ainda</p>
          </div>
        ) : (
          <div>
            {/* Header com opção de marcar todas como lidas */}
            {unreadCount > 0 && (
              <div style={{ padding: '12px 20px', borderBottom: '1px solid #f0ece3', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: '#85837d' }}>
                  {unreadCount} {unreadCount === 1 ? 'não lida' : 'não lidas'}
                </span>
                <form action={markAllNotificationsRead}>
                  <button
                    type="submit"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11,
                      color: '#987944',
                      textDecoration: 'underline',
                      fontWeight: 600,
                    }}
                  >
                    Marcar todas como lidas
                  </button>
                </form>
              </div>
            )}

            {/* Lista de notificações */}
            {allNotifications.map(notification => (
              <article
                key={notification.id}
                style={{
                  padding: '16px 20px',
                  borderBottom: '1px solid #f0ece3',
                  background: !notification.readAt ? '#fffae6' : 'transparent',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 16,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 12 }}>{notification.title}</strong>
                    {!notification.readAt && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: '#c8384a',
                        }}
                      />
                    )}
                  </div>
                  <p style={{ fontSize: 12, color: '#7e7b73', margin: '0 0 6px' }}>
                    {notification.body}
                  </p>
                  <small style={{ fontSize: 10, color: '#a09d94' }}>
                    {new Intl.DateTimeFormat('pt-AO', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(notification.createdAt)}
                  </small>
                </div>
                <form action={deleteNotification}>
                  <input type="hidden" name="notificationId" value={notification.id} />
                  <button
                    type="submit"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      color: '#d8d4c8',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                    title="Remover notificação"
                    aria-label="Remover notificação"
                  >
                    <Trash2 size={16} />
                  </button>
                </form>
              </article>
            ))}
          </div>
        )}
      </section>
    </WorkspaceShell>
  )
}
