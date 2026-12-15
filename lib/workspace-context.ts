import 'server-only'

import { cache } from 'react'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { and, eq, sql } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { defaultRoles } from '@/lib/permissions'
import { getFirmBilling } from '@/lib/subscription'
import {
  lawFirmMemberships,
  lawFirmMemberProfiles,
  lawFirmRolePermissions,
  lawFirmRoles,
  lawFirms,
} from '@/lib/db/schema'

export const getWorkspaceContext = cache(async function getWorkspaceContext() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { session, workspace: null, permissions: [] as string[] }

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.user_id', ${session.user.id}, true)`,

    )

    const [membership] = await tx
      .select({ tenantId: lawFirmMemberships.tenantId, role: lawFirmMemberships.role })
      .from(lawFirmMemberships)
      .where(eq(lawFirmMemberships.userId, session.user.id))
      .limit(1)

    if (!membership) return null

    await tx.execute(
      sql`select set_config('app.tenant_id', ${membership.tenantId}, true)`,

    )

    const [firm] = await tx
      .select({ id: lawFirms.id, name: lawFirms.name, slug: lawFirms.slug, status: lawFirms.status })
      .from(lawFirms)
      .where(eq(lawFirms.id, membership.tenantId))
      .limit(1)

    const [profile] = await tx
      .select({ status: lawFirmMemberProfiles.status })
      .from(lawFirmMemberProfiles)
      .where(
        and(
          eq(lawFirmMemberProfiles.tenantId, membership.tenantId),
          eq(lawFirmMemberProfiles.userId, session.user.id),
        ),
      )
      .limit(1)

    const [role] = await tx
      .select({ id: lawFirmRoles.id })
      .from(lawFirmRoles)
      .where(and(eq(lawFirmRoles.tenantId, membership.tenantId), eq(lawFirmRoles.code, membership.role)))
      .limit(1)

    const rolePermissions = role
      ? await tx
          .select({ key: lawFirmRolePermissions.permissionKey, granted: lawFirmRolePermissions.granted })
          .from(lawFirmRolePermissions)
          .where(and(
            eq(lawFirmRolePermissions.tenantId, membership.tenantId),
            eq(lawFirmRolePermissions.roleId, role.id),
          ))
      : []
    const documentPermissionRows = rolePermissions.filter(({ key }) => key.startsWith('documents.'))
    const defaultDocumentPermissions = documentPermissionRows.length
      ? []
      : defaultRoles.find(({ code }) => code === membership.role)?.permissionKeys.filter((key) => key.startsWith('documents.')) ?? []
    const financePermissionRows = rolePermissions.filter(({ key }) => key.startsWith('finance.'))
    const defaultFinancePermissions = financePermissionRows.length
      ? []
      : defaultRoles.find(({ code }) => code === membership.role)?.permissionKeys.filter((key) => key.startsWith('finance.')) ?? []
    const defaultChatPermissions = rolePermissions.some(({ key }) => key === 'chat.read')
      ? []
      : defaultRoles.find(({ code }) => code === membership.role)?.permissionKeys.filter((key) => key === 'chat.read') ?? []

    const [mentored] = await tx
      .select({ id: lawFirmMemberProfiles.id })
      .from(lawFirmMemberProfiles)
      .where(and(
        eq(lawFirmMemberProfiles.tenantId, membership.tenantId),
        eq(lawFirmMemberProfiles.patronoUserId, session.user.id),
      ))
      .limit(1)

    return {
      firm: firm ? { ...firm, role: membership.role } : null,
      tenantId: membership.tenantId,
      roleCode: membership.role,
      memberStatus: profile?.status ?? 'active',
      permissions: [...new Set([
        ...rolePermissions.filter(({ granted }) => granted).map(({ key }) => key),
        ...defaultDocumentPermissions,
        ...defaultFinancePermissions,
        ...defaultChatPermissions,
        ...(mentored ? ['interns.mentor'] : []),
      ])],
    }
  })

  return { session, workspace: result, permissions: result?.permissions ?? [] }
})

export async function requireWorkspacePermission(
  permission: string,
  opts: { allowWhenSuspended?: boolean; module?: string } = {},
) {
  const context = await getWorkspaceContext()
  if (!context.session?.user) redirect('/sign-in')
  // Utilizador sem workspace: redireciona para /workspace onde verá a mensagem adequada
  if (!context.workspace) redirect('/workspace')
  // Firma inactiva ou membro suspenso: 404 — não revelamos se a firma existe
  if (context.workspace.memberStatus !== 'active' || context.workspace.firm?.status !== 'active') notFound()
  if (!context.workspace.firm) notFound()
  // Permissão em falta: 404 — não revelamos que a rota existe
  if (!context.permissions.includes(permission)) notFound()
  // Protecção de receita: subscrição suspensa → paywall amigável (billing/suporte continuam acessíveis)
  const billing = await getFirmBilling(context.workspace.tenantId)
  if (billing.suspended && !opts.allowWhenSuspended) redirect('/workspace/suspended')
  // Módulos do plano efectivo: finance.* implica módulo finance; restantes via opts.module
  const requiredModule = opts.module ?? (permission.startsWith('finance.') ? 'finance' : null)
  if (requiredModule && !billing.modules.includes(requiredModule)) redirect(`/workspace/upgrade?module=${requiredModule}`)
  return { ...context, session: context.session, workspace: context.workspace, billing }
}
