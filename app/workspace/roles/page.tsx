import { asc, count, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ManagementHeading, RolesPanel } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmMemberships, lawFirmRoles } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Papéis profissionais | NSIKU' }

type SearchParams = Promise<{ result?: string }>

export default async function RolesPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireWorkspacePermission('roles.read')
  const { result } = await searchParams
  const roles = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    const roleRows = await tx
      .select({ id: lawFirmRoles.id, code: lawFirmRoles.code, name: lawFirmRoles.name, description: lawFirmRoles.description, isSystem: lawFirmRoles.isSystem })
      .from(lawFirmRoles)
      .where(eq(lawFirmRoles.tenantId, context.workspace.tenantId))
      .orderBy(asc(lawFirmRoles.name))
    const counts = await tx
      .select({ role: lawFirmMemberships.role, total: count() })
      .from(lawFirmMemberships)
      .where(eq(lawFirmMemberships.tenantId, context.workspace.tenantId))
      .groupBy(lawFirmMemberships.role)
    const membersPerRole = new Map(counts.map(({ role, total }) => [role, total]))
    return roleRows.map((role) => ({ ...role, memberCount: membersPerRole.get(role.code) ?? 0 }))
  })

  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <ManagementHeading eyebrow="PAPÉIS PROFISSIONAIS" title="Acesso com responsabilidade." description="Use modelos de função ou crie papéis personalizados alinhados à organização do escritório." icon="roles" />
    <RolesPanel roles={roles} result={result} canManage={context.permissions.includes('roles.manage')} />
  </WorkspaceShell>
}
