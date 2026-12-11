'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { sql } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { lawFirmMemberships, lawFirmMemberProfiles, lawFirmRolePermissions, lawFirmRoles, lawFirms } from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'

export type FirmSetupState = { message: string }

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

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${session.user.id}, true)`)
      await tx.execute(sql`select set_config('app.onboarding', 'on', true)`)
      const [firm] = await tx
        .insert(lawFirms)
        .values({ name, slug, createdBy: session.user.id })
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
    })
  } catch {
    return { message: 'Não foi possível criar o espaço. Confirme se o identificador está disponível e tente novamente.' }
  }

  redirect('/workspace')
}
