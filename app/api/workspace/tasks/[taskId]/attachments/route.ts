import { del, put } from '@vercel/blob'
import { and, eq } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { withTenantContextSafe, BadRequestError, ForbiddenError } from '@/lib/db/tenant-context'
import { lawFirmTaskAttachments } from '@/lib/db/schema'
import { getFirmBilling } from '@/lib/subscription'
import { auditTaskAction, canUpdateTask, getTaskForUser, getTaskParticipants, notifyUsers, type TaskContext } from '@/lib/tasks'
import { getStorageUsedBytes } from '@/lib/usage'
import { getWorkspaceContext } from '@/lib/workspace-context'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const allowedTypes: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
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

export async function POST(request: NextRequest, { params }: { params: Promise<{ taskId: string }> }) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403 })
  }

  const { taskId } = await params
  if (!uuidPattern.test(taskId)) return NextResponse.json({ error: 'Tarefa não encontrada.' }, { status: 404 })

  const workspace = await getWorkspaceContext()
  if (!workspace.session?.user || !workspace.workspace?.firm || workspace.workspace.memberStatus !== 'active' || workspace.workspace.firm.status !== 'active') {
    return NextResponse.json({ error: 'Sessão não autorizada.' }, { status: 401 })
  }
  if (!workspace.permissions.includes('tasks.update')) {
    return NextResponse.json({ error: 'Não tem permissão para anexar documentos.' }, { status: 403 })
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Pedido de ficheiro inválido.' }, { status: 400 })
  }
  const file = formData.get('file')
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: 'Escolha um ficheiro válido.' }, { status: 400 })
  if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: 'O ficheiro excede o limite de 15 MB.' }, { status: 413 })

  const fileName = sanitizeFileName(file.name)
  const extension = fileName.split('.').pop()?.toLowerCase() ?? ''
  const contentType = allowedTypes[extension]
  if (!contentType) return NextResponse.json({ error: 'Formato não suportado. Use PDF, DOCX, XLSX, PPTX, TXT ou imagem.' }, { status: 415 })

  const userId = workspace.session.user.id
  const tenantId = workspace.workspace.tenantId
  const taskContext: TaskContext = { session: { user: { id: userId } }, workspace: { tenantId }, permissions: workspace.permissions }
  const ipAddress = request.headers.get('x-forwarded-for') ?? 'unknown'
  const userAgent = request.headers.get('user-agent') ?? 'unknown'

  let taskAvailable = false
  try {
    taskAvailable = await withTenantContextSafe(
      tenantId,
      userId,
      { ipAddress, userAgent },
      async (tx) => {
        const task = await getTaskForUser(tx, taskContext, taskId)
        return Boolean(task && (await canUpdateTask(tx, taskContext, task)))
      },
    )
  } catch (err) {
    if (err instanceof ForbiddenError) return NextResponse.json({ error: err.message }, { status: 403 })
    if (err instanceof BadRequestError) return NextResponse.json({ error: err.message }, { status: 400 })
    return NextResponse.json({ error: 'Não foi possível validar o acesso à tarefa.' }, { status: 500 })
  }
  if (!taskAvailable) return NextResponse.json({ error: 'Tarefa não encontrada ou sem acesso.' }, { status: 404 })

  const billing = await getFirmBilling(tenantId)
  if (billing.suspended) {
    return NextResponse.json({ error: 'A subscrição do escritório está suspensa. Renove o plano para anexar ficheiros.' }, { status: 403 })
  }
  const storageLimitMb = billing.plan?.storageLimitMb ?? null
  if (storageLimitMb !== null) {
    const usedBytes = await withTenantContextSafe(tenantId, userId, { ipAddress, userAgent }, (tx) => getStorageUsedBytes(tx, tenantId))
    if (usedBytes + file.size > storageLimitMb * 1024 * 1024) {
      return NextResponse.json({ error: `Limite de armazenamento do plano atingido (${storageLimitMb} MB). Remova anexos antigos ou melhore o plano.` }, { status: 413 })
    }
  }

  let uploadedBlob: Awaited<ReturnType<typeof put>>
  try {
    uploadedBlob = await put(`${tenantId}/tasks/${taskId}/${fileName}`, file, {
      access: 'private',
      addRandomSuffix: true,
      contentType,
    })
  } catch {
    return NextResponse.json({ error: 'O armazenamento privado não aceitou este ficheiro.' }, { status: 503 })
  }

  try {
    await withTenantContextSafe(
      tenantId,
      userId,
      { ipAddress, userAgent },
      async (tx) => {
        const task = await getTaskForUser(tx, taskContext, taskId)
        if (!task || !(await canUpdateTask(tx, taskContext, task))) throw new Error('task-unavailable')
        await tx.insert(lawFirmTaskAttachments).values({
          tenantId,
          taskId,
          uploadedBy: userId,
          fileName,
          blobPath: uploadedBlob.pathname,
          contentType,
          sizeBytes: file.size,
        })
        await notifyUsers(tx, {
          tenantId,
          taskId,
          userIds: await getTaskParticipants(tx, tenantId, task),
          type: 'task.attachment',
          title: 'Novo anexo numa tarefa',
          body: fileName,
          excludeUserId: userId,
        })
        await auditTaskAction(tx, taskContext, 'task.attachment.uploaded', 'task', taskId, { fileName, sizeBytes: file.size, contentType })
      },
    )
    return NextResponse.json({ success: true })
  } catch {
    await del(uploadedBlob.url).catch(() => undefined)
    return NextResponse.json({ error: 'Não foi possível guardar o anexo desta tarefa.' }, { status: 500 })
  }
}
