import { del } from '@vercel/blob'
import { and, eq } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { lawFirmArchives, lawFirmAuditLogs } from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { getWorkspaceContext } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest, { params }: { params: Promise<{ archiveId: string }> }) {
  const { archiveId } = await params
  if (!uuidPattern.test(archiveId)) {
    return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 })
  }

  const workspace = await getWorkspaceContext()
  if (!workspace.session?.user || !workspace.workspace?.firm || workspace.workspace.memberStatus !== 'active' || workspace.workspace.firm.status !== 'active') {
    return NextResponse.json({ error: 'Sessão não autorizada.' }, { status: 401 })
  }
  if (!workspace.permissions.includes('documents.read')) {
    return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  }

  const tenantId = workspace.workspace.tenantId
  const [item] = await db.transaction(async (tx) => {
    await setTenantContext(tx, workspace.session!.user.id, tenantId)
    return tx.select().from(lawFirmArchives).where(and(eq(lawFirmArchives.id, archiveId), eq(lawFirmArchives.tenantId, tenantId))).limit(1)
  })

  if (!item) {
    return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 })
  }

  const inline = request.nextUrl.searchParams.get('inline') === '1'
  const disposition = inline ? 'inline' : 'attachment'

  if (item.fileDataBase64) {
    const buffer = Buffer.from(item.fileDataBase64, 'base64')
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': item.mimeType,
        'Content-Disposition': `${disposition}; filename="${encodeURIComponent(item.fileName)}"`,
        'Content-Length': String(buffer.length),
      },
    })
  }

  if (item.storageUrl) {
    const upstream = await fetch(item.storageUrl, {
      headers: process.env.BLOB_READ_WRITE_TOKEN ? { Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}` } : undefined,
    })
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Não foi possível transferir o ficheiro.' }, { status: 502 })
    }
    const bytes = await upstream.arrayBuffer()
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': item.mimeType,
        'Content-Disposition': `${disposition}; filename="${encodeURIComponent(item.fileName)}"`,
      },
    })
  }

  return NextResponse.json({ error: 'Conteúdo do arquivo indisponível.' }, { status: 404 })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ archiveId: string }> }) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403 })
  }

  const { archiveId } = await params
  if (!uuidPattern.test(archiveId)) {
    return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 })
  }

  const workspace = await getWorkspaceContext()
  if (!workspace.session?.user || !workspace.workspace?.firm || workspace.workspace.memberStatus !== 'active' || workspace.workspace.firm.status !== 'active') {
    return NextResponse.json({ error: 'Sessão não autorizada.' }, { status: 401 })
  }
  if (!workspace.permissions.includes('documents.manage')) {
    return NextResponse.json({ error: 'Sem permissão para excluir arquivos.' }, { status: 403 })
  }

  const tenantId = workspace.workspace.tenantId
  const userId = workspace.session.user.id

  const deleted = await db.transaction(async (tx) => {
    await setTenantContext(tx, userId, tenantId)
    const [existing] = await tx.select({ id: lawFirmArchives.id, storageUrl: lawFirmArchives.storageUrl, fileName: lawFirmArchives.fileName })
      .from(lawFirmArchives)
      .where(and(eq(lawFirmArchives.id, archiveId), eq(lawFirmArchives.tenantId, tenantId)))
      .limit(1)
    if (!existing) return null

    await tx.delete(lawFirmArchives).where(and(eq(lawFirmArchives.id, archiveId), eq(lawFirmArchives.tenantId, tenantId)))
    await tx.insert(lawFirmAuditLogs).values({
      tenantId,
      actorUserId: userId,
      action: 'archive.deleted',
      entityType: 'archive',
      entityId: archiveId,
      details: { fileName: existing.fileName },
    })
    return existing
  })

  if (!deleted) return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 })

  if (deleted.storageUrl && process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      await del(deleted.storageUrl)
    } catch {
      // ignore blob cleanup errors
    }
  }

  return NextResponse.json({ ok: true })
}
