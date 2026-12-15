import { and, asc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ManagementHeading, PermissionsPanel } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmRolePermissions, lawFirmRoles } from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Permissões | NSIKU' }

type SearchParams = Promise<{ role?: string; result?: string }>

export default async function PermissionsPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireWorkspacePermission('permissions.read')
  const { role: roleId, result } = await searchParams
  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    const roles = await tx
      .select({ id: lawFirmRoles.id, code: lawFirmRoles.code, name: lawFirmRoles.name, description: lawFirmRoles.description, isSystem: lawFirmRoles.isSystem })
      .from(lawFirmRoles)
      .where(eq(lawFirmRoles.tenantId, context.workspace.tenantId))
      .orderBy(asc(lawFirmRoles.name))
    const selectedRole = roles.find((candidate) => candidate.id === roleId) ?? roles.find((candidate) => candidate.code === 'managing_partner') ?? roles[0] ?? null
    const rolePermissions = selectedRole
      ? await tx
          .select({ key: lawFirmRolePermissions.permissionKey, granted: lawFirmRolePermissions.granted })
          .from(lawFirmRolePermissions)
          .where(and(eq(lawFirmRolePermissions.tenantId, context.workspace.tenantId), eq(lawFirmRolePermissions.roleId, selectedRole.id)))
      : []
    const documentPermissionRows = rolePermissions.filter(({ key }) => key.startsWith('documents.'))
    const defaultDocumentPermissions = documentPermissionRows.length
      ? []
      : defaultRoles.find(({ code }) => code === selectedRole?.code)?.permissionKeys.filter((key) => key.startsWith('documents.')) ?? []
    const grants = [
      ...rolePermissions.filter(({ granted }) => granted).map(({ key }) => key),
      ...defaultDocumentPermissions,
    ]
    return { roles, selectedRole, grants }
  })

  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <ManagementHeading eyebrow="ACESSO E SEGURANÇA" title="Permissões claras. Dados protegidos." description="Atribua acessos específicos por papel, sempre dentro do perímetro do escritório." icon="permissions" />
    <PermissionsPanel roles={data.roles} selectedRole={data.selectedRole} granted={data.grants} result={result} canManage={context.permissions.includes('permissions.manage')} />
  </WorkspaceShell>
}
