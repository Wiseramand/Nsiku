import { and, desc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { LegalDocumentEditor } from '@/components/workspace/legal-document-editor'
import type { LegalEditorJson } from '@/components/workspace/legal-document-editor'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmDocumentVersions, lawFirmDocuments, lawFirmClients, lawFirms, user as userTable } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Editor jurídico | NSIKU' }

export default async function LegalDocumentPage({ params, searchParams }: { params: Promise<{ documentId: string }>; searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('documents.read')
  const [{ documentId }, { result }] = await Promise.all([params, searchParams])
  const tenantId = context.workspace.tenantId
  const userId = context.session.user.id
  const canManage = context.permissions.includes('documents.manage')

  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)
    const [document] = await tx.select({
      id: lawFirmDocuments.id,
      officeReference: lawFirmDocuments.officeReference,
      title: lawFirmDocuments.title,
      content: lawFirmDocuments.content,
      folderName: lawFirmDocuments.folderName,
      status: lawFirmDocuments.status,
      ownerUserId: lawFirmDocuments.ownerUserId,
      isPrivate: lawFirmDocuments.isPrivate,
      caseId: lawFirmDocuments.caseId,
      clientName: lawFirmClients.fullName,
      caseReference: lawFirmCases.caseReference,
      caseTitle: lawFirmCases.title,
    }).from(lawFirmDocuments)
      .leftJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmDocuments.clientId), eq(lawFirmClients.tenantId, tenantId)))
      .leftJoin(lawFirmCases, and(eq(lawFirmCases.id, lawFirmDocuments.caseId), eq(lawFirmCases.tenantId, tenantId)))
      .where(and(eq(lawFirmDocuments.id, documentId), eq(lawFirmDocuments.tenantId, tenantId), sql`${lawFirmDocuments.archivedAt} IS NULL`))
      .limit(1)
    if (!document) return null
    if (document.isPrivate && document.ownerUserId !== userId && !canManage) return null
    if (document.caseId && !context.permissions.includes('cases.manage')) {
      const [caseAccess] = await tx.select({ id: lawFirmCases.id }).from(lawFirmCases).where(and(
        eq(lawFirmCases.id, document.caseId),
        eq(lawFirmCases.tenantId, tenantId),
        sql`(${lawFirmCases.assignedLawyerId} = ${userId} OR EXISTS (
          SELECT 1 FROM public.law_firm_case_members AS case_member
          WHERE case_member.tenant_id = ${tenantId}::uuid
            AND case_member.case_id = ${lawFirmCases.id}
            AND case_member.user_id = ${userId}
        ))`,
      )).limit(1)
      if (!caseAccess) return null
    }
    const versions = await tx.select({
      id: lawFirmDocumentVersions.id,
      versionNumber: lawFirmDocumentVersions.versionNumber,
      title: lawFirmDocumentVersions.title,
      createdAt: lawFirmDocumentVersions.createdAt,
      authorName: userTable.name,
    }).from(lawFirmDocumentVersions)
      .leftJoin(userTable, eq(userTable.id, lawFirmDocumentVersions.createdBy))
      .where(and(eq(lawFirmDocumentVersions.tenantId, tenantId), eq(lawFirmDocumentVersions.documentId, documentId)))
      .orderBy(desc(lawFirmDocumentVersions.versionNumber)).limit(30)
    const [firmDetails] = await tx.select({
      name: lawFirms.name,
      nif: lawFirms.nif,
      email: lawFirms.email,
      phone: lawFirms.phone,
      address: lawFirms.address,
      website: lawFirms.website,
      logoDataUrl: lawFirms.logoDataUrl,
      headerText: lawFirms.headerText,
      footerText: lawFirms.footerText,
    }).from(lawFirms).where(eq(lawFirms.id, tenantId)).limit(1)

    return {
      document: {
        id: document.id,
        officeReference: document.officeReference,
        title: document.title,
        content: document.content as unknown as LegalEditorJson,
        folderName: document.folderName,
        status: document.status,
        clientName: document.clientName,
        caseLabel: document.caseReference ? `${document.caseReference} · ${document.caseTitle}` : null,
        isPrivate: document.isPrivate,
      },
      versions,
      firmBranding: firmDetails ?? {
        name: context.workspace.firm?.name ?? 'Escritório Jurídico',
        nif: null,
        email: null,
        phone: null,
        address: null,
        website: null,
        logoDataUrl: null,
        headerText: '',
        footerText: '',
      },
      canEdit: context.permissions.includes('documents.update') && (document.ownerUserId === userId || canManage),
    }
  })

  if (!data) notFound()
  return <LegalDocumentEditor document={data.document} versions={data.versions} firmName={data.firmBranding.name} firmBranding={data.firmBranding} canEdit={data.canEdit} result={result} />
}
