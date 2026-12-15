import { eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { FirmProfileForm } from '@/components/workspace/firm-profile-form'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirms } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Perfil da Empresa | NSIKU' }

export default async function FirmProfilePage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('organization.read')
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId

  const [firm] = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
    return tx.select({
      id: lawFirms.id,
      name: lawFirms.name,
      slug: lawFirms.slug,
      nif: lawFirms.nif,
      email: lawFirms.email,
      phone: lawFirms.phone,
      address: lawFirms.address,
      website: lawFirms.website,
      logoDataUrl: lawFirms.logoDataUrl,
      headerText: lawFirms.headerText,
      footerText: lawFirms.footerText,
    }).from(lawFirms).where(eq(lawFirms.id, tenantId)).limit(1)
  })

  if (!context.workspace.firm || !firm) notFound()
  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <FirmProfileForm firm={firm} canEdit={context.permissions.includes('members.manage')} result={result} />
    </WorkspaceShell>
  )
}
