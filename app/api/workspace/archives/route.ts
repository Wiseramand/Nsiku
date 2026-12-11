import { put } from '@vercel/blob'
import { and, eq } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { lawFirmArchives, lawFirmAuditLogs, lawFirmCases, lawFirmClients } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { getWorkspaceContext } from '@/lib/workspace-context'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const allowedTypes: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function sanitizeFileName(fileName: string) {
  return fileName
    .normalize('NFKC')
    .replace(/[\\/\u0000-\u001f\u007f]/g, '-')
    .replace(/[^\p{L}\p{N} ._()\-]/gu, '')
    .trim()
    .slice(0, 120) || 'documento'
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403 })
  }

  const workspace = await getWorkspaceContext()
  if (!workspace.session?.user || !workspace.workspace?.firm || workspace.workspace.memberStatus !== 'active' || workspace.workspace.firm.status !== 'active') {
    return NextResponse.json({ error: 'Sessão não autorizada.' }, { status: 401 })
  }
  if (!workspace.permissions.includes('documents.create')) {
    return NextResponse.json({ error: 'Sem permissão para carregar arquivos.' }, { status: 403 })
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }

  const file = formData.get('file')
  if (!(file instanceof File) || !file.size) {
    return NextResponse.json({ error: 'Selecione um ficheiro válido.' }, { status: 400 })
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'O ficheiro excede o limite de 15 MB.' }, { status: 413 })
  }

  const fileName = sanitizeFileName(file.name)
  const extension = fileName.split('.').pop()?.toLowerCase() ?? ''
  const contentType = allowedTypes[extension]
  if (!contentType) {
    return NextResponse.json({ error: 'Formato não suportado. Use PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV ou imagem.' }, { status: 415 })
  }

  const title = String(formData.get('title') ?? '').trim().slice(0, 180) || fileName
  const category = String(formData.get('category') ?? '').trim().slice(0, 60) || 'Geral'
  const clientId = String(formData.get('clientId') ?? '').trim().slice(0, 36)
  const caseId = String(formData.get('caseId') ?? '').trim().slice(0, 36)
  const notes = String(formData.get('notes') ?? '').trim().slice(0, 1000)

  if ((clientId && !uuidPattern.test(clientId)) || (caseId && !uuidPattern.test(caseId))) {
    return NextResponse.json({ error: 'Cliente ou processo inválido.' }, { status: 400 })
  }

  const tenantId = workspace.workspace.tenantId
  const userId = workspace.session.user.id

  let storageUrl: string | null = null
  let fileDataBase64: string | null = null

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const blob = await put(`${tenantId}/archives/${Date.now()}-${fileName}`, file, {
        access: 'private',
        addRandomSuffix: true,
        contentType,
      })
      storageUrl = blob.url
    } catch {
      // Fallback to database storage if Blob fails
    }
  }

  if (!storageUrl) {
    const buffer = Buffer.from(await file.arrayBuffer())
    fileDataBase64 = buffer.toString('base64')
  }

  try {
    const inserted = await db.transaction(async (tx) => {
      await setTenantContext(tx, userId, tenantId)

      let resolvedClientId = clientId || null
      if (caseId) {
        const [c] = await tx.select({ id: lawFirmCases.id, clientId: lawFirmCases.clientId })
          .from(lawFirmCases)
          .where(and(eq(lawFirmCases.id, caseId), eq(lawFirmCases.tenantId, tenantId)))
          .limit(1)
        if (!c) throw new Error('invalid-case')
        if (!resolvedClientId) resolvedClientId = c.clientId
      }
      if (resolvedClientId) {
        const [cl] = await tx.select({ id: lawFirmClients.id })
          .from(lawFirmClients)
          .where(and(eq(lawFirmClients.id, resolvedClientId), eq(lawFirmClients.tenantId, tenantId)))
          .limit(1)
        if (!cl) throw new Error('invalid-client')
      }

      const [row] = await tx.insert(lawFirmArchives).values({
        tenantId,
        clientId: resolvedClientId,
        caseId: caseId || null,
        title,
        category,
        fileName,
        mimeType: contentType,
        fileSize: file.size,
        storageUrl,
        fileDataBase64,
        notes,
        uploadedBy: userId,
      }).returning({ id: lawFirmArchives.id })

      await tx.insert(lawFirmAuditLogs).values({
        tenantId,
        actorUserId: userId,
        action: 'archive.uploaded',
        entityType: 'archive',
        entityId: row.id,
        details: { fileName, category, clientId: resolvedClientId },
      })
      return row
    })

    return NextResponse.json({ ok: true, id: inserted.id }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Não foi possível guardar o arquivo.' }, { status: 500 })
  }
}
