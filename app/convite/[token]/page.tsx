import { headers } from 'next/headers'
import { and, eq, sql } from 'drizzle-orm'
import { BrandMark } from '@/components/brand-mark'
import { InvitationJoin } from '@/components/auth/invitation-join'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { lawFirmInvitations, lawFirmRoles, lawFirms } from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'

export const metadata = { title: 'Convite para a equipa | NSIKU' }

const tokenPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const session = await auth.api.getSession({ headers: await headers() })

  if (!tokenPattern.test(token)) {
    return <Unavailable message="Este convite não é válido." />
  }

  const invitation = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.invitation_token', ${token}, true)`)
    if (session?.user) {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
      await tx.execute(sql`select set_config('app.user_email', ${session.user.email.trim().toLowerCase()}, true)`)
    }
    const [row] = await tx
      .select({
        email: lawFirmInvitations.email,
        role: lawFirmInvitations.role,
        expiresAt: lawFirmInvitations.expiresAt,
        tenantId: lawFirmInvitations.tenantId,
        firmName: lawFirms.name,
        firmStatus: lawFirms.status,
      })
      .from(lawFirmInvitations)
      .innerJoin(lawFirms, eq(lawFirms.id, lawFirmInvitations.tenantId))
      .where(and(eq(lawFirmInvitations.token, token), eq(lawFirmInvitations.status, 'pending')))
      .limit(1)
    if (!row) return null
    const [role] = await tx
      .select({ name: lawFirmRoles.name })
      .from(lawFirmRoles)
      .where(and(eq(lawFirmRoles.tenantId, row.tenantId), eq(lawFirmRoles.code, row.role)))
      .limit(1)
    return { ...row, roleName: role?.name ?? defaultRoles.find(({ code }) => code === row.role)?.name ?? row.role }
  })

  if (!invitation || invitation.expiresAt.getTime() <= Date.now()) {
    return <Unavailable message="Este convite já não está disponível. Peça um novo link ao administrador do escritório." />
  }
  if (invitation.firmStatus !== 'active') {
    return <Unavailable message="Este escritório não está a aceitar acessos." />
  }

  const sessionEmail = session?.user?.email.trim().toLowerCase()
  const invitedEmail = invitation.email.trim().toLowerCase()
  const mode = !session?.user ? 'join' : sessionEmail === invitedEmail ? 'accept' : 'mismatch'

  return (
    <main className="auth-layout">
      <section className="auth-story" aria-label="Sobre a NSIKU">
        <div className="auth-story-top"><BrandMark /></div>
        <div className="story-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> CONVITE DE EQUIPA</span>
          <h1>O seu lugar<br /><span>na equipa.</span></h1>
          <p>Crie a sua conta pessoal, ou inicie sessão, para entrar na lista de pessoal do escritório.</p>
        </div>
        <div className="story-footer"><span>ANGOLA · DESDE 2026</span><span>CONFIDENCIALIDADE EM PRIMEIRO LUGAR</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-brand"><BrandMark compact /></div>
        <InvitationJoin token={token} email={invitedEmail} firmName={invitation.firmName} roleName={invitation.roleName} mode={mode} />
        <footer className="auth-panel-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </section>
    </main>
  )
}

function Unavailable({ message }: { message: string }) {
  return (
    <main className="onboarding-page">
      <div className="onboarding-top"><span>NSIKU <span className="gold-dot">/</span> CONVITE</span><span className="secure-label">AMBIENTE PROTEGIDO</span></div>
      <section className="onboarding-card">
        <span className="eyebrow">CONVITE</span>
        <h1>Não foi possível abrir este convite.</h1>
        <p>{message}</p>
      </section>
    </main>
  )
}
