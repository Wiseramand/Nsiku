import { and, asc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { DepartmentPanel, ManagementHeading } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmDepartments, lawFirmJobPositions } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Estrutura do escritório | NSIKU' }

type SearchParams = Promise<{ result?: string }>

export default async function DepartmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireWorkspacePermission('departments.read')
  const { result } = await searchParams
  const canReadPositions = context.permissions.includes('positions.read')
  const [departments, positions] = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    const departmentsQuery = tx
      .select({ id: lawFirmDepartments.id, name: lawFirmDepartments.name, code: lawFirmDepartments.code, description: lawFirmDepartments.description, status: lawFirmDepartments.status, parentId: lawFirmDepartments.parentId })
      .from(lawFirmDepartments)
      .where(eq(lawFirmDepartments.tenantId, context.workspace.tenantId))
      .orderBy(asc(lawFirmDepartments.name))
    const positionsQuery = canReadPositions
      ? tx
          .select({ id: lawFirmJobPositions.id, title: lawFirmJobPositions.title, code: lawFirmJobPositions.code, description: lawFirmJobPositions.description, status: lawFirmJobPositions.status, departmentId: lawFirmJobPositions.departmentId })
          .from(lawFirmJobPositions)
          .where(eq(lawFirmJobPositions.tenantId, context.workspace.tenantId))
          .orderBy(asc(lawFirmJobPositions.title))
      : Promise.resolve([])
    return Promise.all([departmentsQuery, positionsQuery])
  })

  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <ManagementHeading eyebrow="ESTRUTURA DO ESCRITÓRIO" title="Organize a sua equipa." description="Configure departamentos e cargos profissionais para refletir a estrutura real da firma." icon="building" />
    <DepartmentPanel departments={departments} positions={positions} result={result} canManageDepartments={context.permissions.includes('departments.manage')} canReadPositions={canReadPositions} canManagePositions={context.permissions.includes('positions.manage')} />
  </WorkspaceShell>
}
