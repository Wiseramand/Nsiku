'use server'

import { randomUUID } from 'crypto'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  lawFirmInvitations,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  lawFirmRolePermissions,
  lawFirmRoles,
  lawFirms,
  nsikuFirmSubscriptions,
  nsikuPlans,
  nsikuServiceContracts,
  user as users,
} from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'
import { getWorkspaceContext } from '@/lib/workspace-context'

export type InvitationState = { message: string; invites?: { email: string; url: string }[] }

export type FirmSetupState = { message: string }

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const blockedInviteRoles = new Set(['firm_admin', 'client'])

class ActionError extends Error {}

function addMonth(start: Date) {
  const end = new Date(start)
  const day = end.getDate()
  end.setMonth(end.getMonth() + 1)
  if (end.getDate() !== day) end.setDate(0)
  return end
}

async function appOrigin() {
  const headerStore = await headers()
  const configured = process.env.BETTER_AUTH_URL?.replace(/\/$/, '')
  if (configured) return configured
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host')
  const proto = headerStore.get('x-forwarded-proto') ?? 'http'
  return host ? `${proto}://${host}` : 'http://localhost:3000'
}

export async function createLawFirm(
  _previousState: FirmSetupState,
  formData: FormData,
): Promise<FirmSetupState> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')

  const name = String(formData.get('name') ?? '').trim().replace(/\s+/g, ' ')
  const slug = String(formData.get('slug') ?? '').trim().toLowerCase()
  if (name.length < 2 || name.length > 120) return { message: 'Indique um nome de escritório entre 2 e 120 caracteres.' }
  if (!/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(slug)) return { message: 'Use um identificador único: letras minúsculas, números e hífen.' }

  const email = session.user.email.trim().toLowerCase()
  let failure = ''

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
      await tx.execute(sql`select set_config('app.user_email', ${email}, true)`)
      await tx.execute(sql`select set_config('app.onboarding', 'on', true)`)

      const [existingMembership] = await tx
        .select({ id: lawFirmMemberships.id })
        .from(lawFirmMemberships)
        .where(eq(lawFirmMemberships.userId, session.user.id))
        .limit(1)
      if (existingMembership) throw new ActionError('Esta conta já está associada a um escritório.')

      const [contract] = await tx
        .select({ id: nsikuServiceContracts.id, planId: nsikuServiceContracts.planId })
        .from(nsikuServiceContracts)
        .where(and(
          sql`lower(${nsikuServiceContracts.email}) = ${email}`,
          eq(nsikuServiceContracts.status, 'active'),
          isNull(nsikuServiceContracts.firmId),
        ))
        .limit(1)
      if (!contract) throw new ActionError('Esta conta não tem um contrato activo da NSIKU por utilizar.')

      const [plan] = await tx
        .select({
          id: nsikuPlans.id,
          monthlyPriceKz: nsikuPlans.monthlyPriceKz,
        })
        .from(nsikuPlans)
        .where(eq(nsikuPlans.id, contract.planId))
        .limit(1)
      if (!plan) throw new ActionError('O plano deste contrato já não está disponível. Contacte a NSIKU.')

      const [firm] = await tx
        .insert(lawFirms)
        .values({ name, slug, plan: plan.id, createdBy: session.user.id })
        .returning({ id: lawFirms.id })
      await tx.execute(sql`select set_config('app.tenant_id', ${firm.id}, true)`)
      await tx.insert(lawFirmMemberships).values({
        tenantId: firm.id,
        userId: session.user.id,
        role: 'firm_admin',
      })
      const roles = await tx
        .insert(lawFirmRoles)
        .values(defaultRoles.map(({ code, name: roleName, description }) => ({ tenantId: firm.id, code, name: roleName, description, isSystem: true })))
        .returning({ id: lawFirmRoles.id, code: lawFirmRoles.code })
      const roleIds = new Map(roles.map(({ id, code }) => [code, id]))
      const roleGrants = defaultRoles.flatMap(({ code, permissionKeys }) =>
        permissionKeys.map((permissionKey) => ({ tenantId: firm.id, roleId: roleIds.get(code)!, permissionKey, granted: true })),
      )
      await tx.insert(lawFirmRolePermissions).values(roleGrants)
      await tx.insert(lawFirmMemberProfiles).values({ tenantId: firm.id, userId: session.user.id })

      const [consumed] = await tx
        .update(nsikuServiceContracts)
        .set({ status: 'consumed', firmId: firm.id, consumedAt: new Date(), updatedAt: new Date() })
        .where(and(
          eq(nsikuServiceContracts.id, contract.id),
          eq(nsikuServiceContracts.status, 'active'),
          isNull(nsikuServiceContracts.firmId),
        ))
        .returning({ id: nsikuServiceContracts.id })
      if (!consumed) throw new ActionError('Este contrato já foi utilizado.')

      const periodStart = new Date()
      await tx.insert(nsikuFirmSubscriptions).values({
        firmId: firm.id,
        planId: plan.id,
        billingInterval: 'monthly',
        status: 'pending',
        priceKz: plan.monthlyPriceKz ?? 0,
        currency: 'AOA',
        currentPeriodStart: periodStart,
        currentPeriodEnd: addMonth(periodStart),
        createdBy: session.user.id,
      })
    })
  } catch (error) {
    if (error instanceof ActionError) failure = error.message
    else failure = 'Não foi possível criar o espaço. Confirme se o identificador está disponível e tente novamente.'
  }

  if (failure) return { message: failure }
  redirect('/workspace')
}

export async function createInvitation(
  _previousState: InvitationState,
  formData: FormData,
): Promise<InvitationState> {
  const context = await getWorkspaceContext()
  if (!context.session?.user) return { message: 'Sessão expirada. Inicie sessão novamente.' }
  if (!context.workspace?.firm || context.workspace.firm.status !== 'active' || context.workspace.memberStatus !== 'active') {
    return { message: 'Não foi possível identificar um escritório activo.' }
  }
  if (!context.permissions.includes('members.manage')) return { message: 'Não tem permissão para convidar pessoas para a equipa.' }

  const emails = [...new Set(
    String(formData.get('email') ?? '')
      .toLowerCase()
      .split(/[,;\s]+/)
      .map((entry) => entry.trim())
      .filter(Boolean),
  )]
  const role = String(formData.get('role') ?? '').trim()
  if (emails.length === 0) return { message: 'Indique pelo menos um e-mail.' }
  if (emails.length > 20) return { message: 'Convide no máximo 20 pessoas de uma vez.' }
  const invalid = emails.filter((entry) => !emailPattern.test(entry) || entry.length > 254)
  if (invalid.length > 0) return { message: `E-mail inválido: ${invalid.join(', ')}` }
  if (blockedInviteRoles.has(role)) return { message: 'Esse papel não pode ser atribuído por convite.' }

  const isTrainee = role === 'trainee_lawyer'
  const internshipStartedAt = isTrainee ? String(formData.get('internshipStartedAt') ?? '').trim() : ''
  const barCardNumber = isTrainee ? String(formData.get('barCardNumber') ?? '').trim().slice(0, 60) : ''
  const patronoUserId = isTrainee ? String(formData.get('patronoUserId') ?? '').trim() : ''
  const durationRaw = Number.parseInt(String(formData.get('internshipDurationMonths') ?? '24'), 10)
  const internshipDurationMonths = isTrainee ? (Number.isFinite(durationRaw) ? Math.min(60, Math.max(6, durationRaw)) : 24) : null
  if (internshipStartedAt && !/^\d{4}-\d{2}-\d{2}$/.test(internshipStartedAt)) {
    return { message: 'Data de início do estágio inválida.' }
  }

  const tenantId = context.workspace.tenantId
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  const created: { email: string; token: string }[] = []
  const skipped: string[] = []
  let failure = ''

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${context.session!.user.id}, true)`)
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
      await tx.execute(sql`select set_config('app.manage_members', 'on', true)`)

      const [roleRow] = await tx
        .select({ code: lawFirmRoles.code })
        .from(lawFirmRoles)
        .where(and(eq(lawFirmRoles.tenantId, tenantId), eq(lawFirmRoles.code, role)))
        .limit(1)
      if (!roleRow || blockedInviteRoles.has(roleRow.code)) throw new ActionError('Escolha um papel inicial da equipa.')

      if (isTrainee && patronoUserId) {
        const [patrono] = await tx
          .select({ role: lawFirmMemberships.role })
          .from(lawFirmMemberships)
          .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.userId, patronoUserId)))
          .limit(1)
        if (!patrono || patrono.role === 'trainee_lawyer') throw new ActionError('Escolha um patrono que seja advogado do escritório.')
      }

      const [subscription] = await tx
        .select({ userLimit: nsikuPlans.userLimit })
        .from(nsikuFirmSubscriptions)
        .innerJoin(nsikuPlans, eq(nsikuPlans.id, nsikuFirmSubscriptions.planId))
        .where(and(
          eq(nsikuFirmSubscriptions.firmId, tenantId),
          inArray(nsikuFirmSubscriptions.status, ['active', 'trial']),
        ))
        .orderBy(desc(nsikuFirmSubscriptions.createdAt))
        .limit(1)

      let userLimit = subscription?.userLimit ?? null
      if (!subscription) {
        const [firm] = await tx.select({ plan: lawFirms.plan }).from(lawFirms).where(eq(lawFirms.id, tenantId)).limit(1)
        if (firm) {
          const [plan] = await tx.select({ userLimit: nsikuPlans.userLimit }).from(nsikuPlans).where(eq(nsikuPlans.id, firm.plan)).limit(1)
          userLimit = plan?.userLimit ?? null
        }
      }

      let seatsUsed = 0
      if (userLimit !== null) {
        const [memberCount] = await tx
          .select({ total: count() })
          .from(lawFirmMemberships)
          .leftJoin(lawFirmMemberProfiles, and(
            eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
            eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
          ))
          .where(and(
            eq(lawFirmMemberships.tenantId, tenantId),
            sql`coalesce(${lawFirmMemberProfiles.status}, 'active') = 'active'`,
          ))
        const [inviteCount] = await tx
          .select({ total: count() })
          .from(lawFirmInvitations)
          .where(and(
            eq(lawFirmInvitations.tenantId, tenantId),
            eq(lawFirmInvitations.status, 'pending'),
            sql`${lawFirmInvitations.expiresAt} > now()`,
          ))
        seatsUsed = (memberCount?.total ?? 0) + (inviteCount?.total ?? 0)
      }

      for (const email of emails) {
        const [existingUser] = await tx
          .select({ id: users.id })
          .from(users)
          .where(sql`lower(${users.email}) = ${email}`)
          .limit(1)
        if (existingUser) {
          const [alreadyMember] = await tx
            .select({ id: lawFirmMemberships.id })
            .from(lawFirmMemberships)
            .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.userId, existingUser.id)))
            .limit(1)
          if (alreadyMember) {
            skipped.push(`${email} (já pertence ao escritório)`)
            continue
          }
        }

        await tx
          .update(lawFirmInvitations)
          .set({ status: 'expired', updatedAt: new Date() })
          .where(and(
            eq(lawFirmInvitations.tenantId, tenantId),
            sql`lower(${lawFirmInvitations.email}) = ${email}`,
            eq(lawFirmInvitations.status, 'pending'),
            sql`${lawFirmInvitations.expiresAt} <= now()`,
          ))

        const [pending] = await tx
          .select({ id: lawFirmInvitations.id })
          .from(lawFirmInvitations)
          .where(and(
            eq(lawFirmInvitations.tenantId, tenantId),
            sql`lower(${lawFirmInvitations.email}) = ${email}`,
            eq(lawFirmInvitations.status, 'pending'),
            sql`${lawFirmInvitations.expiresAt} > now()`,
          ))
          .limit(1)
        if (pending) {
          skipped.push(`${email} (já tem convite pendente)`)
          continue
        }

        if (userLimit !== null && seatsUsed >= userLimit) {
          skipped.push(`${email} (sem lugares livres no plano)`)
          continue
        }

        const token = randomUUID()
        await tx.insert(lawFirmInvitations).values({
          tenantId,
          email,
          role,
          token,
          invitedBy: context.session!.user.id,
          expiresAt,
          internshipStartedAt: internshipStartedAt || null,
          barCardNumber: barCardNumber || null,
          patronoUserId: patronoUserId || null,
          internshipDurationMonths,
        })
        created.push({ email, token })
        seatsUsed += 1
      }
    })
  } catch (error) {
    failure = error instanceof ActionError
      ? error.message
      : 'Não foi possível criar os convites. Tente novamente.'
  }

  if (failure) return { message: failure }
  if (created.length === 0) {
    return { message: skipped.length > 0 ? `Nenhum convite criado: ${skipped.join('; ')}.` : 'Não foi possível criar os convites.' }
  }
  const origin = await appOrigin()
  const invites = created.map(({ email, token }) => ({ email, url: `${origin}/convite/${token}` }))
  const parts = [
    created.length === 1 ? 'Convite criado.' : `${created.length} convites criados.`,
    'Envie cada link por WhatsApp ou copie-o. Cada link é válido durante 7 dias.',
  ]
  if (skipped.length > 0) parts.push(`Sem convite: ${skipped.join('; ')}.`)
  revalidatePath('/workspace/members')
  return { message: parts.join(' '), invites }
}

export async function revokeInvitation(formData: FormData) {
  const context = await getWorkspaceContext()
  if (!context.session?.user) redirect('/sign-in')
  if (!context.workspace || !context.permissions.includes('members.manage')) redirect('/workspace/members?result=invite-revoke-error')

  const invitationId = String(formData.get('invitationId') ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(invitationId)) redirect('/workspace/members?result=invite-revoke-error')

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${context.session!.user.id}, true)`)
      await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace!.tenantId}, true)`)
      await tx.execute(sql`select set_config('app.manage_members', 'on', true)`)
      const [revoked] = await tx
        .update(lawFirmInvitations)
        .set({ status: 'revoked', updatedAt: new Date() })
        .where(and(
          eq(lawFirmInvitations.id, invitationId),
          eq(lawFirmInvitations.tenantId, context.workspace!.tenantId),
          eq(lawFirmInvitations.status, 'pending'),
        ))
        .returning({ id: lawFirmInvitations.id })
      if (!revoked) throw new ActionError('missing')
    })
  } catch {
    redirect('/workspace/members?result=invite-revoke-error')
  }

  redirect('/workspace/members?result=invite-revoked')
}

export async function acceptInvitation(
  _previousState: InvitationState,
  formData: FormData,
): Promise<InvitationState> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { message: 'Inicie sessão com o e-mail do convite para entrar na equipa.' }

  const token = String(formData.get('invitationToken') ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { message: 'Convite inválido.' }

  const email = session.user.email.trim().toLowerCase()
  let failure = ''

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
      await tx.execute(sql`select set_config('app.user_email', ${email}, true)`)
      await tx.execute(sql`select set_config('app.invitation_token', ${token}, true)`)
      await tx.execute(sql`select set_config('app.accept_invitation', 'on', true)`)

      const [invitation] = await tx
        .select({
          id: lawFirmInvitations.id,
          tenantId: lawFirmInvitations.tenantId,
          email: lawFirmInvitations.email,
          role: lawFirmInvitations.role,
          expiresAt: lawFirmInvitations.expiresAt,
          internshipStartedAt: lawFirmInvitations.internshipStartedAt,
          barCardNumber: lawFirmInvitations.barCardNumber,
          patronoUserId: lawFirmInvitations.patronoUserId,
          internshipDurationMonths: lawFirmInvitations.internshipDurationMonths,
        })
        .from(lawFirmInvitations)
        .where(and(eq(lawFirmInvitations.token, token), eq(lawFirmInvitations.status, 'pending')))
        .limit(1)
      if (!invitation) throw new ActionError('Este convite já não está disponível. Peça um novo ao administrador do escritório.')
      if (invitation.expiresAt.getTime() <= Date.now()) throw new ActionError('Este convite expirou. Peça um novo ao administrador do escritório.')
      if (invitation.email.trim().toLowerCase() !== email) throw new ActionError('Este convite foi emitido para outro e-mail. Inicie sessão com o e-mail convidado.')
      if (blockedInviteRoles.has(invitation.role)) throw new ActionError('Este convite não pode ser aceite.')

      const [firm] = await tx
        .select({ status: lawFirms.status })
        .from(lawFirms)
        .where(eq(lawFirms.id, invitation.tenantId))
        .limit(1)
      if (!firm || firm.status !== 'active') throw new ActionError('Este escritório não está a aceitar acessos.')

      // Ler as memberships ANTES de definir app.tenant_id: com tenant definido,
      // a RLS só mostra o escritório actual e a verificação de outra firma falha.
      const memberships = await tx
        .select({ tenantId: lawFirmMemberships.tenantId })
        .from(lawFirmMemberships)
        .where(eq(lawFirmMemberships.userId, session.user.id))
      const sameFirm = memberships.find((membership) => membership.tenantId === invitation.tenantId)
      const otherFirm = memberships.find((membership) => membership.tenantId !== invitation.tenantId)
      if (otherFirm) throw new ActionError('Esta conta já pertence a um escritório.')

      await tx.execute(sql`select set_config('app.tenant_id', ${invitation.tenantId}, true)`)
      const [roleRow] = await tx
        .select({ code: lawFirmRoles.code })
        .from(lawFirmRoles)
        .where(and(eq(lawFirmRoles.tenantId, invitation.tenantId), eq(lawFirmRoles.code, invitation.role)))
        .limit(1)
      if (!roleRow) throw new ActionError('O papel deste convite já não existe. Peça um novo convite.')

      if (!sameFirm) {
        await tx.insert(lawFirmMemberships).values({
          tenantId: invitation.tenantId,
          userId: session.user.id,
          role: invitation.role,
        })
        await tx.insert(lawFirmMemberProfiles).values({
          tenantId: invitation.tenantId,
          userId: session.user.id,
          internshipStartedAt: invitation.internshipStartedAt ?? null,
          barCardNumber: invitation.barCardNumber ?? null,
          patronoUserId: invitation.patronoUserId ?? null,
          internshipDurationMonths: invitation.internshipDurationMonths ?? 24,
        })
      }

      await tx
        .update(lawFirmInvitations)
        .set({ status: 'accepted', acceptedBy: session.user.id, acceptedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(lawFirmInvitations.id, invitation.id), eq(lawFirmInvitations.status, 'pending')))

      // A posse do link enviado ao e-mail convidado comprova o endereço;
      // a conta fica verificada para efeitos de acesso à equipa.
      await tx.update(users).set({ emailVerified: true }).where(eq(users.id, session.user.id))
    })
  } catch (error) {
    failure = error instanceof ActionError
      ? error.message
      : 'Não foi possível aceitar o convite. Tente novamente.'
  }

  if (failure) return { message: failure }
  redirect('/workspace')
}
