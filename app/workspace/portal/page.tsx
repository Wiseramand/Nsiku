import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { CopyInviteLink } from '@/components/workspace/copy-invite-link'
import { WhatsAppInviteLink } from '@/components/workspace/whatsapp-invite-link'
import { db } from '@/lib/db'
import { lawFirmClientMessages, lawFirmClientPortalAccess, lawFirmClientPortalInvites, lawFirmClients, lawFirmDocuments, user as userTable } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'
import { createClientPortalInvite, revokeClientPortalAccess, revokeClientPortalInvite, sendFirmPortalMessage, setPortalDocumentSharing } from './actions'

export const metadata = { title: 'Portal do cliente | NSIKU' }

const resultLabels: Record<string, string> = {
  'invite-created': 'Link de acesso pronto. Envie-o ao cliente por WhatsApp ou copie-o.',
  'invite-revoked': 'Link de acesso revogado.',
  'invite-error': 'Não foi possível gerar o link. O cliente precisa de e-mail guardado na ficha.',
  'access-revoked': 'Acesso ao portal desativado.',
  'document-updated': 'Partilha documental atualizada.',
  'message-sent': 'Mensagem enviada ao portal do cliente.',
  invalid: 'Os dados enviados não são válidos.',
}

export default async function FirmPortalPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('clients.manage', { module: 'portal' })
  if (!context.workspace.firm) notFound()
  const { result } = await searchParams
  const headerStore = await headers()
  const configuredOrigin = process.env.BETTER_AUTH_URL?.replace(/\/$/, '')
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host')
  const origin = configuredOrigin || (host ? `${headerStore.get('x-forwarded-proto') ?? 'http'}://${host}` : 'http://localhost:3000')
  const data = await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    await setTenantContext(tx, context.session.user.id, tenantId)
    const clients = await tx.select({ id: lawFirmClients.id, name: lawFirmClients.fullName, email: lawFirmClients.email })
      .from(lawFirmClients).where(and(eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active')))
      .orderBy(lawFirmClients.fullName).limit(250)
    const access = await tx.select({ id: lawFirmClientPortalAccess.id, clientId: lawFirmClientPortalAccess.clientId, clientName: lawFirmClients.fullName, email: userTable.email, status: lawFirmClientPortalAccess.status })
      .from(lawFirmClientPortalAccess)
      .innerJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmClientPortalAccess.clientId), eq(lawFirmClients.tenantId, lawFirmClientPortalAccess.tenantId)))
      .innerJoin(userTable, eq(userTable.id, lawFirmClientPortalAccess.userId))
      .where(eq(lawFirmClientPortalAccess.tenantId, tenantId))
      .orderBy(lawFirmClients.fullName).limit(250)
    const docs = context.permissions.includes('documents.manage')
      ? await tx.select({ id: lawFirmDocuments.id, title: lawFirmDocuments.title, clientId: lawFirmDocuments.clientId, clientName: lawFirmClients.fullName, portalShared: lawFirmDocuments.portalShared })
        .from(lawFirmDocuments)
        .innerJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmDocuments.clientId), eq(lawFirmClients.tenantId, lawFirmDocuments.tenantId)))
        .where(and(eq(lawFirmDocuments.tenantId, tenantId), eq(lawFirmDocuments.isPrivate, false), isNull(lawFirmDocuments.archivedAt)))
        .orderBy(desc(lawFirmDocuments.updatedAt)).limit(150)
      : []
    const messages = await tx.select({ id: lawFirmClientMessages.id, clientId: lawFirmClientMessages.clientId, senderType: lawFirmClientMessages.senderType, body: lawFirmClientMessages.body, createdAt: lawFirmClientMessages.createdAt, readAt: lawFirmClientMessages.readAt, clientName: lawFirmClients.fullName })
      .from(lawFirmClientMessages)
      .innerJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmClientMessages.clientId), eq(lawFirmClients.tenantId, lawFirmClientMessages.tenantId)))
      .where(eq(lawFirmClientMessages.tenantId, tenantId))
      .orderBy(desc(lawFirmClientMessages.createdAt)).limit(40)
    const unreadFromClients = messages.filter((message) => message.senderType === 'client' && !message.readAt).length
    if (unreadFromClients > 0) {
      await tx.update(lawFirmClientMessages).set({ readAt: new Date() })
        .where(and(eq(lawFirmClientMessages.tenantId, tenantId), eq(lawFirmClientMessages.senderType, 'client'), isNull(lawFirmClientMessages.readAt)))
    }
    const invites = await tx.select({ id: lawFirmClientPortalInvites.id, token: lawFirmClientPortalInvites.token, clientName: lawFirmClients.fullName, email: lawFirmClients.email, expiresAt: lawFirmClientPortalInvites.expiresAt })
      .from(lawFirmClientPortalInvites)
      .innerJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmClientPortalInvites.clientId), eq(lawFirmClients.tenantId, lawFirmClientPortalInvites.tenantId)))
      .where(and(
        eq(lawFirmClientPortalInvites.tenantId, tenantId),
        eq(lawFirmClientPortalInvites.status, 'pending'),
        sql`${lawFirmClientPortalInvites.expiresAt} > now()`,
      ))
      .orderBy(lawFirmClients.fullName).limit(250)
    return { clients, access, docs, messages, invites, unreadFromClients }
  })

  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <div className="portal-page">
      <header className="management-heading">
        <div className="management-heading-icon" aria-hidden="true">NS</div>
        <div><span className="eyebrow">FASE 07 · RELAÇÃO COM CLIENTES</span><h1>Uma relação mais próxima, com controlo.</h1><p>Ative acessos individualizados, partilhe documentos e centralize mensagens com os seus clientes.</p></div>
      </header>
      {result && resultLabels[result] && <p className={`portal-notice${result.endsWith('error') || result === 'invalid' ? ' portal-notice--error' : ''}`} role="status">{resultLabels[result]}</p>}

      <section className="portal-stats" aria-label="Resumo do portal">
        <article><span>ACESSOS ATIVOS</span><strong>{data.access.filter((item) => item.status === 'active').length.toString().padStart(2, '0')}</strong></article>
        <article><span>DOCUMENTOS PARTILHADOS</span><strong>{data.docs.filter((item) => item.portalShared).length.toString().padStart(2, '0')}</strong></article>
        <article><span>MENSAGENS RECENTES</span><strong>{data.messages.length.toString().padStart(2, '0')}</strong></article>
      </section>

      <div className="portal-management-grid">
        <section className="management-card portal-panel">
          <div className="management-card-heading"><div><span className="management-card-kicker">ACESSO CONTROLADO</span><h2>Clientes autorizados</h2></div><span className="management-count">{data.access.length}</span></div>
          <p className="management-intro">Gere um link de acesso e envie-o ao cliente por WhatsApp ou e-mail. O cliente abre o link, escolhe uma palavra-passe e entra — sem formulários nem verificações adicionais.</p>
          <form action={createClientPortalInvite} className="portal-grant-form">
            <label className="management-label" htmlFor="portal-client">Enviar acesso ao portal</label>
            <select className="management-input" id="portal-client" name="clientId" required defaultValue=""><option value="" disabled>Selecione um cliente com e-mail</option>{data.clients.filter((client) => client.email).map((client) => <option key={client.id} value={client.id}>{client.name} · {client.email}</option>)}</select>
            <button className="button-primary" type="submit">Gerar link de acesso <span aria-hidden="true">→</span></button>
          </form>
          {data.invites.length > 0 && (
            <div className="pending-invites portal-invite-list">
              <span className="management-card-kicker">LINKS PRONTOS A ENVIAR</span>
              <ul>
                {data.invites.map((invite) => (
                  <li key={invite.id}>
                    <div>
                      <strong>{invite.clientName}</strong>
                      <span>{invite.email} · expira {new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(invite.expiresAt)}</span>
                    </div>
                    <div className="pending-invite-actions">
                      <WhatsAppInviteLink url={`${origin}/portal/convite/${invite.token}`} firmName={context.workspace.firm!.name} />
                      <CopyInviteLink value={`${origin}/portal/convite/${invite.token}`} />
                      <form action={revokeClientPortalInvite}><input type="hidden" name="inviteId" value={invite.id} /><button className="button-secondary invite-copy-button" type="submit">Revogar</button></form>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="portal-access-list">{data.access.length ? data.access.map((item) => <article className="portal-access-row" key={item.id}><span className="portal-avatar" aria-hidden="true">{item.clientName.slice(0, 1)}</span><div className="portal-access-copy"><strong>{item.clientName}</strong><span>{item.email}</span></div><span className={`portal-access-status${item.status === 'active' ? ' is-active' : ''}`}>{item.status === 'active' ? 'Ativo' : 'Desativado'}</span>{item.status === 'active' && <form action={revokeClientPortalAccess}><input type="hidden" name="accessId" value={item.id} /><button className="portal-text-button" type="submit">Desativar</button></form>}</article>) : <p className="portal-empty">Ainda não há acessos ativados.</p>}</div>
        </section>

        {context.permissions.includes('documents.manage') && <section className="management-card portal-panel">
          <div className="management-card-heading"><div><span className="management-card-kicker">PARTILHA EXPLÍCITA</span><h2>Documentos para o cliente</h2></div><span className="management-count">{data.docs.filter((item) => item.portalShared).length}</span></div>
          <p className="management-intro">Apenas documentos não privados e associados a um cliente podem ser publicados no portal. A partilha é registada na auditoria.</p>
          <div className="portal-document-list">{data.docs.length ? data.docs.map((doc) => <article className="portal-document-row" key={doc.id}><div><strong>{doc.title}</strong><span>{doc.clientName}</span></div><form action={setPortalDocumentSharing}><input type="hidden" name="documentId" value={doc.id} /><input type="hidden" name="nextState" value={doc.portalShared ? 'hide' : 'share'} /><button className={doc.portalShared ? 'button-secondary' : 'button-primary'} type="submit">{doc.portalShared ? 'Retirar acesso' : 'Partilhar'}</button></form></article>) : <p className="portal-empty">Não há documentos elegíveis associados a clientes.</p>}</div>
        </section>}
      </div>

      <section className="management-card portal-messages-panel">
        <div className="management-card-heading"><div><span className="management-card-kicker">COMUNICAÇÃO SEGURA</span><h2>Conversas recentes</h2></div>{data.unreadFromClients > 0 && <span className="portal-unread-chip">{data.unreadFromClients} {data.unreadFromClients === 1 ? 'nova' : 'novas'} de clientes</span>}<span className="management-count">{data.messages.length}</span></div>
        <p className="management-intro">Mensagens persistidas e isoladas por escritório. Não substituem comunicações urgentes ou aconselhamento formal.</p>
        <div className="portal-conversation-layout">
          <div className="portal-recent-messages">{data.messages.length ? data.messages.slice(0, 12).map((message) => <article className={`portal-message-preview${message.senderType === 'client' && !message.readAt ? ' portal-message-preview--unread' : ''}`} key={message.id}><div><strong>{message.clientName}{message.senderType === 'client' && !message.readAt && <span className="portal-unread-dot" aria-label="Não lida" />}</strong><time dateTime={message.createdAt.toISOString()}>{new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(message.createdAt)}</time></div><p><span>{message.senderType === 'client' ? 'Cliente' : 'Escritório'}:</span> {message.body}</p></article>) : <p className="portal-empty">As mensagens dos clientes aparecerão aqui.</p>}</div>
          <div className="portal-compose-list">{data.access.filter((item) => item.status === 'active').map((item) => <form className="portal-compose-form" action={sendFirmPortalMessage} key={item.id}><label className="management-label" htmlFor={`message-${item.id}`}>Enviar a {item.clientName}</label><input type="hidden" name="clientId" value={item.clientId} /><textarea className="management-input management-textarea" id={`message-${item.id}`} name="body" required minLength={1} maxLength={5000} placeholder="Escreva uma mensagem segura…" /><button className="button-secondary" type="submit">Enviar mensagem <span aria-hidden="true">→</span></button></form>)}</div>
        </div>
      </section>
    </div>
  </WorkspaceShell>
}
