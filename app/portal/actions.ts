'use server'

import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, eq, sql } from 'drizzle-orm'
import { parseSetCookieHeader } from 'better-auth/cookies'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmClientPortalAccess,
  lawFirmClientPortalInvites,
  lawFirmClients,
  lawFirmMemberships,
  user as userTable,
} from '@/lib/db/schema'

export type PortalInviteState = { message: string; signInUrl?: string }

const tokenPattern = /^[0-9a-f-]{36}$/i

export async function acceptClientPortalInvite(
  _previousState: PortalInviteState,
  formData: FormData,
): Promise<PortalInviteState> {
  const token = String(formData.get('portalToken') ?? '').trim()
  if (!tokenPattern.test(token)) return { message: 'Link inválido. Peça um novo ao seu escritório.' }
  const password = String(formData.get('password') ?? '')
  const session = await auth.api.getSession({ headers: await headers() })

  const invitation = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.portal_invite_token', ${token}, true)`)
    const [invite] = await tx
      .select({ id: lawFirmClientPortalInvites.id, tenantId: lawFirmClientPortalInvites.tenantId, clientId: lawFirmClientPortalInvites.clientId, expiresAt: lawFirmClientPortalInvites.expiresAt })
      .from(lawFirmClientPortalInvites)
      .where(and(eq(lawFirmClientPortalInvites.token, token), eq(lawFirmClientPortalInvites.status, 'pending')))
      .limit(1)
    if (!invite || invite.expiresAt.getTime() <= Date.now()) return null
    const [client] = await tx
      .select({ id: lawFirmClients.id, fullName: lawFirmClients.fullName, email: lawFirmClients.email, status: lawFirmClients.status })
      .from(lawFirmClients)
      .where(eq(lawFirmClients.id, invite.clientId))
      .limit(1)
    if (!client || client.status !== 'active' || !client.email) return null
    return { invite, client, email: client.email }
  }).catch(() => null)
  if (!invitation) {
    return { message: 'Este link já não está válido. Peça um novo acesso ao seu escritório.' }
  }
  const { invite, client } = invitation
  const clientEmail = invitation.email.trim().toLowerCase()

  let userId = ''
  if (session?.user) {
    if (session.user.email.trim().toLowerCase() !== clientEmail) {
      return { message: `Este convite foi emitido para ${clientEmail}. Termine a sessão actual e entre com esse e-mail.` }
    }
    userId = session.user.id
  } else {
    const [account] = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(sql`lower(${userTable.email}) = ${clientEmail}`)
      .limit(1)
    if (account) {
      return {
        message: 'Já existe uma conta NSIKU com este e-mail. Inicie sessão para concluir o acesso.',
        signInUrl: `/portal/entrar?next=/portal/convite/${token}`,
      }
    }
    if (password.length < 8 || password.length > 128) {
      return { message: 'Escolha uma palavra-passe com pelo menos 8 caracteres.' }
    }
    const response = await auth.api.signUpEmail({
      body: { name: client.fullName, email: clientEmail, password },
      asResponse: true,
    }).catch(() => null)
    if (!response?.ok) {
      return { message: 'Não foi possível criar a conta. Verifique a palavra-passe e tente novamente.' }
    }
    const payload = await response.json() as { user?: { id?: string } }
    if (!payload.user?.id) {
      return { message: 'Não foi possível criar a conta. Tente novamente.' }
    }
    userId = payload.user.id
    const cookieStore = await cookies()
    for (const header of response.headers.getSetCookie()) {
      for (const [name, attributes] of parseSetCookieHeader(header)) {
        cookieStore.set({
          name,
          value: attributes.value,
          path: attributes.path || '/',
          ...(attributes['max-age'] !== undefined ? { maxAge: Number(attributes['max-age']) } : {}),
          httpOnly: Boolean(attributes.httponly),
          secure: Boolean(attributes.secure),
          sameSite: (String(attributes.samesite ?? 'lax').toLowerCase() as 'lax' | 'strict' | 'none'),
        })
      }
    }
  }

  const [membership] = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    return tx
      .select({ id: lawFirmMemberships.id })
      .from(lawFirmMemberships)
      .where(eq(lawFirmMemberships.userId, userId))
      .limit(1)
  })
  if (membership) {
    return { message: 'Esta conta pertence a um escritório. O portal do cliente destina-se apenas a clientes.' }
  }

  let failure = ''
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
      await tx.execute(sql`select set_config('app.tenant_id', ${invite.tenantId}, true)`)
      await tx.execute(sql`select set_config('app.portal_invite_token', ${token}, true)`)
      await tx.execute(sql`select set_config('app.accept_portal_invite', 'on', true)`)
      await tx.insert(lawFirmClientPortalAccess)
        .values({ tenantId: invite.tenantId, clientId: invite.clientId, userId, createdBy: userId })
        .onConflictDoUpdate({
          target: [lawFirmClientPortalAccess.tenantId, lawFirmClientPortalAccess.clientId, lawFirmClientPortalAccess.userId],
          set: { status: 'active' },
        })
      const [accepted] = await tx
        .update(lawFirmClientPortalInvites)
        .set({ status: 'accepted', acceptedBy: userId, acceptedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(lawFirmClientPortalInvites.id, invite.id), eq(lawFirmClientPortalInvites.status, 'pending')))
        .returning({ id: lawFirmClientPortalInvites.id })
      if (!accepted) throw new Error('invite-already-used')
      // A posse do link enviado ao e-mail do cliente comprova o endereço;
      // a conta criada (ou autenticada) fica verificada para efeitos do portal.
      await tx.update(userTable).set({ emailVerified: true }).where(eq(userTable.id, userId))
      await tx.insert(lawFirmAuditLogs).values({
        tenantId: invite.tenantId,
        actorUserId: userId,
        action: 'client.portal.invite.accepted',
        entityType: 'client',
        entityId: invite.clientId,
        details: { accountUserId: userId },
      })
    })
  } catch {
    failure = 'Não foi possível concluir o acesso. Tente novamente ou peça um novo link ao escritório.'
  }
  if (failure) return { message: failure }

  revalidatePath('/portal')
  revalidatePath('/workspace/portal')
  redirect('/portal')
}