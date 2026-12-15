import { asc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { LegislationSearch } from '@/components/workspace/legislation-search'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmLegislationItems } from '@/lib/db/schema'
import { builtInLegislationCatalog } from '@/lib/legislation-catalog'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Pesquisa de Legislação | NSIKU' }

export default async function LegislationPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('documents.read')
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId

  const customItems = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
    return tx.select({
      id: lawFirmLegislationItems.id,
      diplomaCode: lawFirmLegislationItems.diplomaCode,
      title: lawFirmLegislationItems.title,
      areaOfLaw: lawFirmLegislationItems.areaOfLaw,
      summary: lawFirmLegislationItems.summary,
      articlesText: lawFirmLegislationItems.articlesText,
      sourceUrl: lawFirmLegislationItems.sourceUrl,
    }).from(lawFirmLegislationItems)
      .where(eq(lawFirmLegislationItems.tenantId, tenantId))
      .orderBy(asc(lawFirmLegislationItems.areaOfLaw), asc(lawFirmLegislationItems.title))
      .limit(200)
  })

  if (!context.workspace.firm) notFound()

  const allItems = [
    ...customItems.map((item) => ({ ...item, isCustom: true })),
    ...builtInLegislationCatalog,
  ]

  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <LegislationSearch
        items={allItems}
        canCreate={context.permissions.includes('documents.create')}
        canManage={context.permissions.includes('documents.manage')}
        result={result}
      />
    </WorkspaceShell>
  )
}
