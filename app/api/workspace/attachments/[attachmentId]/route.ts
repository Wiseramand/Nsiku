import { get } from '@vercel/blob'
import { and, eq } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { lawFirmTaskAttachments } from '@/lib/db/schema'
import { getTaskForUser, setTenantContext, type TaskContext } from '@/lib/tasks'
import { getWorkspaceContext } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest, { params }: { params: Promise<{ attachmentId: string }> }) {
  const { attachmentId } = await params
  if (!uuidPattern.test(attachmentId)) return NextResponse.json({ error: 'Documento não encontrado.' }, { status: 404 })

  const workspace = await getWorkspaceContext()
  if (!workspace.session?.user || !workspace.workspace?.firm || workspace.workspace.memberStatus !== 'active' || workspace.workspace.firm.status !== 'active') {
    return NextResponse.json({ error: 'Sessão não autorizada.' }, { status: 401 })
  }
  if (!workspace.permissions.includes('tasks.read')) {
    return NextResponse.json({ error: 'Acesso não autorizado.' }, { status: 403 })
  }

  const userId = workspace.session.user.id
  const tenantId = workspace.workspace.tenantId
  const taskContext: TaskContext = { session: { user: { id: userId } }, workspace: { tenantId }, permissions: workspace.permissions }
  const attachment = await db.transaction(async (tx) => {
    await setTenantContext(tx, userId, tenantId)
    const [record] = await tx
      .select()
      .from(lawFirmTaskAttachments)
      .where(and(eq(lawFirmTaskAttachments.id, attachmentId), eq(lawFirmTaskAttachments.tenantId, tenantId)))
      .limit(1)
    if (!record || !(await getTaskForUser(tx, taskContext, record.taskId))) return null
    return record
  })
  if (!attachment) return NextResponse.json({ error: 'Documento não encontrado.' }, { status: 404 })

  try {
    const result = await get(attachment.blobPath, {
      access: 'private',
      ifNoneMatch: request.headers.get('if-none-match') ?? undefined,
    })
    if (!result) return NextResponse.json({ error: 'Documento não encontrado.' }, { status: 404 })
    if (result.statusCode === 304) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: result.blob.etag, 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' },
      })
    }

    return new NextResponse(result.stream, {
      headers: {
        'Content-Type': attachment.contentType,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
        'Content-Length': String(attachment.sizeBytes),
        ETag: result.blob.etag,
        'Cache-Control': 'private, no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Não foi possível abrir este documento.' }, { status: 500 })
  }
}
