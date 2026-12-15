import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { DocumentsLibrary } from '@/components/workspace/documents-library'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmClients, lawFirmDocumentTemplates, lawFirmDocuments, user as userTable } from '@/lib/db/schema'
import { builtInDocumentTemplates } from '@/lib/document-templates'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Documentos jurídicos | NSIKU' }

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('documents.read')
  const { result } = await searchParams
  const tenantId = context.workspace.tenantId
  const userId = context.session.user.id
  const canManage = context.permissions.includes('documents.manage')
  const canSeeAllCases = context.permissions.includes('cases.manage')

  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
    const caseAccess = sql`(
      ${lawFirmDocuments.caseId} IS NULL
      OR ${canSeeAllCases}
      OR EXISTS (
        SELECT 1 FROM public.law_firm_cases AS legal_case
        WHERE legal_case.id = ${lawFirmDocuments.caseId}
          AND legal_case.tenant_id = ${tenantId}::uuid
          AND legal_case.assigned_lawyer_id = ${userId}
      )
      OR EXISTS (
        SELECT 1 FROM public.law_firm_case_members AS case_member
        WHERE case_member.tenant_id = ${tenantId}::uuid
          AND case_member.case_id = ${lawFirmDocuments.caseId}
          AND case_member.user_id = ${userId}
      )
    )`
    const privateAccess = sql`(${lawFirmDocuments.isPrivate} = false OR ${lawFirmDocuments.ownerUserId} = ${userId} OR ${canManage})`
    const rows = await tx.select({
      id: lawFirmDocuments.id,
      officeReference: lawFirmDocuments.officeReference,
      title: lawFirmDocuments.title,
      folderName: lawFirmDocuments.folderName,
      isPrivate: lawFirmDocuments.isPrivate,
      status: lawFirmDocuments.status,
      updatedAt: lawFirmDocuments.updatedAt,
      clientName: lawFirmClients.fullName,
      caseReference: lawFirmCases.caseReference,
      caseTitle: lawFirmCases.title,
    }).from(lawFirmDocuments)
      .leftJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmDocuments.clientId), eq(lawFirmClients.tenantId, tenantId)))
      .leftJoin(lawFirmCases, and(eq(lawFirmCases.id, lawFirmDocuments.caseId), eq(lawFirmCases.tenantId, tenantId)))
      .leftJoin(userTable, eq(userTable.id, lawFirmDocuments.ownerUserId))
      .where(and(eq(lawFirmDocuments.tenantId, tenantId), sql`${lawFirmDocuments.archivedAt} IS NULL`, caseAccess, privateAccess))
      .orderBy(desc(lawFirmDocuments.updatedAt)).limit(250)

    const clients = context.permissions.includes('clients.read')
      ? await tx.select({ id: lawFirmClients.id, label: lawFirmClients.fullName }).from(lawFirmClients)
          .where(and(eq(lawFirmClients.tenantId, tenantId), eq(lawFirmClients.status, 'active')))
          .orderBy(asc(lawFirmClients.fullName)).limit(200)
      : []
    const cases = context.permissions.includes('cases.read')
      ? await tx.select({ id: lawFirmCases.id, reference: lawFirmCases.caseReference, title: lawFirmCases.title, assignedLawyerId: lawFirmCases.assignedLawyerId })
          .from(lawFirmCases)
          .where(and(eq(lawFirmCases.tenantId, tenantId), canSeeAllCases ? undefined : sql`(
            ${lawFirmCases.assignedLawyerId} = ${userId}
            OR EXISTS (SELECT 1 FROM public.law_firm_case_members AS case_member
              WHERE case_member.tenant_id = ${tenantId}::uuid AND case_member.case_id = ${lawFirmCases.id} AND case_member.user_id = ${userId})
          )`))
          .orderBy(asc(lawFirmCases.caseReference)).limit(200)
      : []
    const customTemplates = await tx.select({
      id: lawFirmDocumentTemplates.id,
      title: lawFirmDocumentTemplates.title,
      category: lawFirmDocumentTemplates.category,
      description: lawFirmDocumentTemplates.description,
    }).from(lawFirmDocumentTemplates)
      .where(eq(lawFirmDocumentTemplates.tenantId, tenantId))
      .orderBy(asc(lawFirmDocumentTemplates.category), asc(lawFirmDocumentTemplates.title))
      .limit(100)

    const templates = [
      ...builtInDocumentTemplates.map(({ id, title, category, description }) => ({ id, title, category, description, isBuiltIn: true })),
      ...customTemplates.map((tpl) => ({ ...tpl, isBuiltIn: false })),
    ]

    return { documents: rows, clients, cases: cases.map(({ id, reference, title }) => ({ id, label: `${reference} · ${title}` })), templates }
  })

  if (!context.workspace.firm) notFound()
  return <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
    <DocumentsLibrary documents={data.documents} clients={data.clients} cases={data.cases} templates={data.templates} canCreate={context.permissions.includes('documents.create')} canManage={canManage} result={result} />
  </WorkspaceShell>
}
