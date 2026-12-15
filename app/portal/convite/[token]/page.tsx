import { headers } from 'next/headers'
import { and, eq, sql } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { lawFirmClientPortalInvites, lawFirmClients, lawFirms, user as userTable } from '@/lib/db/schema'
import { LeaveSessionButton } from '@/components/auth/leave-session-button'
import { PortalInviteForm } from '@/components/portal/portal-invite-form'

export const metadata = { title: 'Acesso ao portal do cliente | NSIKU' }

export default async function PortalInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const validToken = /^[0-9a-f-]{36}$/i.test(token)
  const session = await auth.api.getSession({ headers: await headers() })

  const data = validToken
    ? await db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.portal_invite_token', ${token}, true)`)
        const [invite] = await tx
          .select({ id: lawFirmClientPortalInvites.id, tenantId: lawFirmClientPortalInvites.tenantId, clientId: lawFirmClientPortalInvites.clientId, expiresAt: lawFirmClientPortalInvites.expiresAt })
          .from(lawFirmClientPortalInvites)
          .where(and(eq(lawFirmClientPortalInvites.token, token), eq(lawFirmClientPortalInvites.status, 'pending')))
          .limit(1)
        if (!invite || invite.expiresAt.getTime() <= Date.now()) return null
        const [client] = await tx
          .select({ fullName: lawFirmClients.fullName, email: lawFirmClients.email, status: lawFirmClients.status })
          .from(lawFirmClients)
          .where(eq(lawFirmClients.id, invite.clientId))
          .limit(1)
        if (!client || client.status !== 'active' || !client.email) return null
        const [firm] = await tx.select({ name: lawFirms.name }).from(lawFirms).where(eq(lawFirms.id, invite.tenantId)).limit(1)
        return { client, email: client.email, firmName: firm?.name ?? 'O seu escritório' }
      }).catch(() => null)
    : null

  const clientEmail = data?.email.trim().toLowerCase() ?? ''
  const sessionEmail = session?.user.email.trim().toLowerCase() ?? ''
  const sessionMatches = Boolean(session?.user) && sessionEmail === clientEmail
  const [existingAccount] = data && !session?.user
    ? await db.select({ id: userTable.id }).from(userTable).where(sql`lower(${userTable.email}) = ${clientEmail}`).limit(1)
    : []

  return (
    <main className="portal-auth-page">
      <header className="client-portal-topbar">
        <a className="client-portal-brand" href="/portal/entrar"><span className="client-portal-mark" aria-hidden="true">NS</span><span>NSIKU<small>PORTAL DO CLIENTE</small></span></a>
        <div className="client-portal-user"><span>CONVITE DE ACESSO</span><span>{data?.firmName ?? 'Espaço seguro'}</span></div>
      </header>
      <div className="portal-auth-body">
        <section className="portal-auth-card">
          {!data ? (
            <>
              <span className="eyebrow">LINK DE ACESSO</span>
              <h1>Este link já não está válido.</h1>
              <p>Os links de acesso expiram ao fim de 7 dias ou depois de utilizados. Peça um novo link ao seu escritório — é rápido.</p>
              <a className="button-primary auth-submit" href="/portal/entrar">Ir para a entrada do portal</a>
            </>
          ) : (
            <>
              <span className="eyebrow">ACESSO AO PORTAL · {data.firmName.toUpperCase()}</span>
              <h1>Olá, {data.client.fullName.split(' ')[0]}.</h1>
              <p>{data.firmName} preparou o seu acesso ao portal do cliente. Confirme os seus dados e escolha uma palavra-passe para entrar.</p>
              <div className="portal-invite-identity">
                <div><span>NOME</span><strong>{data.client.fullName}</strong></div>
                <div><span>E-MAIL</span><strong>{clientEmail}</strong></div>
              </div>
              {session?.user && !sessionMatches ? (
                <>
                  <p className="form-message" role="alert">Está com a conta {sessionEmail}, mas este convite é para {clientEmail}. Termine a sessão e entre com o e-mail convidado.</p>
                  <LeaveSessionButton label="Entrar com o e-mail convidado" redirectTo={`/portal/entrar?next=/portal/convite/${token}`} />
                </>
              ) : sessionMatches ? (
                <PortalInviteForm token={token} needsPassword={false} />
              ) : existingAccount ? (
                <>
                  <p className="portal-auth-help">Já tem uma conta NSIKU com este e-mail. Inicie sessão para concluir o acesso ao portal.</p>
                  <a className="button-primary auth-submit" href={`/portal/entrar?next=/portal/convite/${token}`}>Iniciar sessão para concluir</a>
                </>
              ) : (
                <PortalInviteForm token={token} needsPassword />
              )}
            </>
          )}
        </section>
      </div>
      <footer className="client-portal-footer portal-auth-footer"><span>NSIKU · INFORMAÇÃO PROTEGIDA</span><span>Este portal apresenta apenas informação autorizada pelo seu escritório.</span></footer>
    </main>
  )
}