'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, count, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmCaseMembers,
  lawFirmCases,
  lawFirmClients,
  lawFirmDocumentTemplates,
  lawFirmDocumentVersions,
  lawFirmDocuments,
  type LegalDocumentContent,
} from '@/lib/db/schema'
import { applyTemplatePlaceholders, buildOfficeReference, builtInDocumentTemplates } from '@/lib/document-templates'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const nodeTypes = new Set(['doc', 'paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'horizontalRule', 'table', 'tableRow', 'tableHeader', 'tableCell', 'hardBreak', 'text'])
const markTypes = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'link', 'highlight', 'textStyle'])
const safeFonts = new Set(['Arial', 'Calibri', 'Georgia', 'Times New Roman', 'Verdana'])
const starterContent: LegalDocumentContent = { type: 'doc', content: [{ type: 'paragraph' }] }

type Context = Awaited<ReturnType<typeof requireWorkspacePermission>>
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

function field(formData: FormData, key: string, max = 300) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

async function audit(tx: Tx, context: Context, action: string, documentId: string, details: Record<string, unknown>) {
  await tx.insert(lawFirmAuditLogs).values({
    tenantId: context.workspace.tenantId,
    actorUserId: context.session.user.id,
    action,
    entityType: 'document',
    entityId: documentId,
    details,
  })
}

async function canAccessCase(tx: Tx, context: Context, caseId: string) {
  const { tenantId } = context.workspace
  const userId = context.session.user.id
  const [legalCase] = await tx.select({ id: lawFirmCases.id, assignedLawyerId: lawFirmCases.assignedLawyerId })
    .from(lawFirmCases).where(and(eq(lawFirmCases.id, caseId), eq(lawFirmCases.tenantId, tenantId))).limit(1)
  if (!legalCase) return false
  if (context.permissions.includes('cases.manage') || legalCase.assignedLawyerId === userId) return true
  const [membership] = await tx.select({ id: lawFirmCaseMembers.id }).from(lawFirmCaseMembers).where(and(
    eq(lawFirmCaseMembers.tenantId, tenantId),
    eq(lawFirmCaseMembers.caseId, caseId),
    eq(lawFirmCaseMembers.userId, userId),
  )).limit(1)
  return Boolean(membership)
}

async function getDocument(tx: Tx, context: Context, documentId: string) {
  const tenantId = context.workspace.tenantId
  const userId = context.session.user.id
  const [document] = await tx.select().from(lawFirmDocuments).where(and(
    eq(lawFirmDocuments.id, documentId),
    eq(lawFirmDocuments.tenantId, tenantId),
    sql`${lawFirmDocuments.archivedAt} IS NULL`,
  )).limit(1).for('update')
  if (!document) return null
  if (document.isPrivate && document.ownerUserId !== userId && !context.permissions.includes('documents.manage')) return null
  if (document.caseId && !(await canAccessCase(tx, context, document.caseId))) return null
  return document
}

function validateContent(input: unknown): input is LegalDocumentContent {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const serialized = JSON.stringify(input)
  if (!serialized || serialized.length > 700_000) return false
  let totalNodes = 0
  const visit = (node: unknown, depth: number): boolean => {
    if (!node || typeof node !== 'object' || Array.isArray(node) || depth > 40 || ++totalNodes > 6_000) return false
    const item = node as Record<string, unknown>
    if (typeof item.type !== 'string' || !nodeTypes.has(item.type)) return false
    if (item.type === 'text' && typeof item.text !== 'string') return false
    if (item.marks !== undefined) {
      if (!Array.isArray(item.marks) || item.marks.some((mark) => {
        if (!mark || typeof mark !== 'object' || Array.isArray(mark)) return true
        const current = mark as Record<string, unknown>
        if (typeof current.type !== 'string' || !markTypes.has(current.type)) return true
        const attrs = current.attrs
        if (attrs !== undefined && (!attrs || typeof attrs !== 'object' || Array.isArray(attrs))) return true
        const values = (attrs ?? {}) as Record<string, unknown>
        if (current.type === 'link') {
          if (typeof values.href !== 'string' || values.href.length > 2_048) return true
          if (!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(values.href)) return true
        }
        if (current.type === 'highlight' && values.color !== undefined && (typeof values.color !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(values.color))) return true
        if (current.type === 'textStyle') {
          if (values.color !== undefined && (typeof values.color !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(values.color))) return true
          if (values.fontFamily !== undefined && (typeof values.fontFamily !== 'string' || !safeFonts.has(values.fontFamily))) return true
          if (values.fontSize !== undefined && (typeof values.fontSize !== 'string' || !/^\d{1,2}px$/.test(values.fontSize))) return true
        }
        return false
      })) return false
    }
    if (item.content !== undefined && (!Array.isArray(item.content) || item.content.some((child) => !visit(child, depth + 1)))) return false
    return true
  }
  const root = input as Record<string, unknown>
  return root.type === 'doc' && Array.isArray(root.content) && root.content.every((node) => visit(node, 0))
}

export async function createDocument(formData: FormData) {
  const context = await requireWorkspacePermission('documents.create')
  const title = field(formData, 'title', 180).replace(/\s+/g, ' ')
  const folderName = field(formData, 'folderName', 80) || 'Geral'
  const clientId = field(formData, 'clientId', 36)
  const caseId = field(formData, 'caseId', 36)
  const templateId = field(formData, 'templateId', 80)
  if (title.length < 2 || (clientId && !uuidPattern.test(clientId)) || (caseId && !uuidPattern.test(caseId))) redirect('/workspace/documents?result=invalid')

  let documentId = ''
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      let clientInfo: { id: string; fullName: string; nif: string | null } | null = null
      if (clientId) {
        const [client] = await tx.select({ id: lawFirmClients.id, fullName: lawFirmClients.fullName, nif: lawFirmClients.nif }).from(lawFirmClients).where(and(
          eq(lawFirmClients.id, clientId), eq(lawFirmClients.tenantId, tenantId),
        )).limit(1)
        if (!client) throw new Error('invalid-client')
        clientInfo = client
      }
      let caseInfo: { clientId: string; caseReference: string; title: string } | null = null
      if (caseId) {
        if (!(await canAccessCase(tx, context, caseId))) throw new Error('case-unavailable')
        const [legalCase] = await tx.select({ clientId: lawFirmCases.clientId, caseReference: lawFirmCases.caseReference, title: lawFirmCases.title }).from(lawFirmCases).where(and(
          eq(lawFirmCases.id, caseId), eq(lawFirmCases.tenantId, tenantId),
        )).limit(1)
        if (clientId && legalCase?.clientId !== clientId) throw new Error('case-client-mismatch')
        caseInfo = legalCase ?? null
      }

      const [{ totalDocs }] = await tx.select({ totalDocs: count() }).from(lawFirmDocuments).where(eq(lawFirmDocuments.tenantId, tenantId))
      const firmSlug = context.workspace.firm?.slug ?? context.workspace.firm?.name ?? 'NSK'
      const year = new Date().getFullYear()
      let officeReference = buildOfficeReference(firmSlug, Number(totalDocs) + 1, year)
      const [existingRef] = await tx.select({ id: lawFirmDocuments.id }).from(lawFirmDocuments).where(and(eq(lawFirmDocuments.tenantId, tenantId), eq(lawFirmDocuments.officeReference, officeReference))).limit(1)
      if (existingRef) {
        officeReference = `${officeReference}-${Date.now().toString().slice(-3)}`
      }

      let initialContent: LegalDocumentContent = starterContent
      if (templateId) {
        const builtIn = builtInDocumentTemplates.find((tpl) => tpl.id === templateId)
        if (builtIn) {
          initialContent = builtIn.content
        } else if (uuidPattern.test(templateId)) {
          const [customTpl] = await tx.select({ content: lawFirmDocumentTemplates.content }).from(lawFirmDocumentTemplates).where(and(eq(lawFirmDocumentTemplates.id, templateId), eq(lawFirmDocumentTemplates.tenantId, tenantId))).limit(1)
          if (customTpl) initialContent = customTpl.content
        }
        initialContent = applyTemplatePlaceholders(initialContent, {
          DOCUMENT_REF: officeReference,
          DOCUMENT_DATE: new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date()),
          CLIENT_NAME: clientInfo?.fullName ?? '[Nome do Cliente]',
          CLIENT_NIF: clientInfo?.nif ?? '[NIF]',
          CASE_NUMBER: caseInfo ? `${caseInfo.caseReference} (${caseInfo.title})` : '[Referência do Processo]',
          FIRM_NAME: context.workspace.firm?.name ?? 'Escritório',
          LAWYER_NAME: context.session.user.name,
        })
      }

      const [document] = await tx.insert(lawFirmDocuments).values({
        tenantId,
        officeReference,
        title,
        content: initialContent,
        ownerUserId: userId,
        clientId: clientId || null,
        caseId: caseId || null,
        folderName,
        isPrivate: formData.get('isPrivate') === 'on',
      }).returning({ id: lawFirmDocuments.id })
      documentId = document.id
      await tx.insert(lawFirmDocumentVersions).values({
        tenantId,
        documentId,
        versionNumber: 1,
        title,
        content: initialContent,
        createdBy: userId,
      })
      await audit(tx, context, 'document.created', document.id, { officeReference, templateId: templateId || null, caseId: caseId || null, clientId: clientId || null })
    })
  } catch {
    redirect('/workspace/documents?result=save-error')
  }
  revalidatePath('/workspace/documents')
  redirect(`/workspace/editor/${documentId}`)
}

export async function createDocumentTemplate(formData: FormData) {
  const context = await requireWorkspacePermission('documents.create')
  const title = field(formData, 'title', 160).replace(/\s+/g, ' ')
  const category = field(formData, 'category', 60) || 'Geral'
  const description = field(formData, 'description', 400)
  const bodyText = String(formData.get('bodyText') ?? '').trim().slice(0, 30_000)
  if (title.length < 2 || bodyText.length < 5) {
    redirect('/workspace/documents?result=invalid')
  }

  const paragraphs = bodyText.split(/\r?\n/).map((line) =>
    line.trim()
      ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
      : { type: 'paragraph' },
  )
  const content: LegalDocumentContent = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Ref. Escritório: {{DOCUMENT_REF}}' }] },
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: title.toUpperCase() }] },
      ...paragraphs,
    ],
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      const [tpl] = await tx.insert(lawFirmDocumentTemplates).values({
        tenantId,
        title,
        category,
        description,
        content,
        createdBy: context.session.user.id,
      }).returning({ id: lawFirmDocumentTemplates.id })
      await audit(tx, context, 'document.template.created', tpl.id, { title, category })
    })
  } catch {
    redirect('/workspace/documents?result=save-error')
  }

  revalidatePath('/workspace/documents')
  redirect('/workspace/documents?result=template-created')
}

export async function deleteDocumentTemplate(formData: FormData) {
  const context = await requireWorkspacePermission('documents.manage')
  const templateId = field(formData, 'templateId', 36)
  if (!uuidPattern.test(templateId)) redirect('/workspace/documents?result=invalid')

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      await tx.delete(lawFirmDocumentTemplates).where(and(
        eq(lawFirmDocumentTemplates.id, templateId),
        eq(lawFirmDocumentTemplates.tenantId, tenantId),
      ))
      await audit(tx, context, 'document.template.deleted', templateId, {})
    })
  } catch {
    redirect('/workspace/documents?result=save-error')
  }

  revalidatePath('/workspace/documents')
  redirect('/workspace/documents?result=template-deleted')
}

export async function saveDocument(documentId: string, titleInput: string, contentInput: unknown) {
  const context = await requireWorkspacePermission('documents.update')
  const title = String(titleInput ?? '').trim().replace(/\s+/g, ' ').slice(0, 180)
  if (!uuidPattern.test(documentId) || title.length < 2 || !validateContent(contentInput)) return { ok: false as const, message: 'Verifique o título e o conteúdo antes de guardar.' }

  try {
    const result = await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      const document = await getDocument(tx, context, documentId)
      if (!document || (document.ownerUserId !== userId && !context.permissions.includes('documents.manage'))) return null
      const content = contentInput as LegalDocumentContent
      const changed = document.title !== title || JSON.stringify(document.content) !== JSON.stringify(content)
      if (!changed) return { updatedAt: document.updatedAt, versionNumber: null }
      const [latestVersion] = await tx.select({ versionNumber: lawFirmDocumentVersions.versionNumber })
        .from(lawFirmDocumentVersions)
        .where(and(eq(lawFirmDocumentVersions.tenantId, tenantId), eq(lawFirmDocumentVersions.documentId, documentId)))
        .orderBy(desc(lawFirmDocumentVersions.versionNumber)).limit(1)
      const versionNumber = (latestVersion?.versionNumber ?? 0) + 1
      const [updated] = await tx.update(lawFirmDocuments).set({ title, content, updatedAt: new Date() }).where(and(
        eq(lawFirmDocuments.id, documentId), eq(lawFirmDocuments.tenantId, tenantId),
      )).returning({ updatedAt: lawFirmDocuments.updatedAt })
      await tx.insert(lawFirmDocumentVersions).values({ tenantId, documentId, versionNumber, title, content, createdBy: userId })
      await audit(tx, context, 'document.updated', documentId, { versionNumber })
      return { updatedAt: updated.updatedAt, versionNumber }
    })
    if (!result) return { ok: false as const, message: 'Não tem autorização para editar este documento.' }
    revalidatePath('/workspace/documents')
    revalidatePath(`/workspace/editor/${documentId}`)
    return { ok: true as const, updatedAt: result.updatedAt.toISOString(), versionNumber: result.versionNumber }
  } catch {
    return { ok: false as const, message: 'Não foi possível guardar. Tente novamente.' }
  }
}

export async function restoreDocumentVersion(formData: FormData) {
  const context = await requireWorkspacePermission('documents.update')
  const documentId = field(formData, 'documentId', 36)
  const versionId = field(formData, 'versionId', 36)
  if (!uuidPattern.test(documentId) || !uuidPattern.test(versionId)) redirect('/workspace/documents?result=invalid')
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      const document = await getDocument(tx, context, documentId)
      if (!document || (document.ownerUserId !== userId && !context.permissions.includes('documents.manage'))) throw new Error('document-unavailable')
      const [version] = await tx.select().from(lawFirmDocumentVersions).where(and(
        eq(lawFirmDocumentVersions.id, versionId),
        eq(lawFirmDocumentVersions.documentId, documentId),
        eq(lawFirmDocumentVersions.tenantId, tenantId),
      )).limit(1)
      if (!version) throw new Error('version-unavailable')
      const [latest] = await tx.select({ versionNumber: lawFirmDocumentVersions.versionNumber }).from(lawFirmDocumentVersions)
        .where(and(eq(lawFirmDocumentVersions.tenantId, tenantId), eq(lawFirmDocumentVersions.documentId, documentId)))
        .orderBy(desc(lawFirmDocumentVersions.versionNumber)).limit(1)
      const versionNumber = (latest?.versionNumber ?? 0) + 1
      await tx.update(lawFirmDocuments).set({ title: version.title, content: version.content, updatedAt: new Date() }).where(and(
        eq(lawFirmDocuments.id, documentId), eq(lawFirmDocuments.tenantId, tenantId),
      ))
      await tx.insert(lawFirmDocumentVersions).values({ tenantId, documentId, versionNumber, title: version.title, content: version.content, createdBy: userId })
      await audit(tx, context, 'document.version.restored', documentId, { sourceVersion: version.versionNumber, versionNumber })
    })
  } catch {
    redirect(`/workspace/editor/${documentId}?result=restore-error`)
  }
  revalidatePath('/workspace/documents')
  revalidatePath(`/workspace/editor/${documentId}`)
  redirect(`/workspace/editor/${documentId}?result=version-restored`)
}
