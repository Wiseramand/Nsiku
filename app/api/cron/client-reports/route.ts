import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmCases, lawFirmClientPortalAccess, lawFirmClients, lawFirmDocuments, lawFirms } from '@/lib/db/schema'
import { isEmailEnabled, sendClientReportEmail } from '@/lib/email'

export const dynamic = 'force-dynamic'

/**
 * Relatório periódico por e-mail para clientes com acesso ativo ao portal:
 * resume processos, próximas datas e documentos partilhados recentemente.
 * Pensado para um cron semanal (ex.: Vercel Cron). Protegido por CRON_SECRET.
 * Sem RESEND_API_KEY fica em no-op (não envia, mas responde ok).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: 'cron-not-configured' }, { status: 503 })
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  if (!isEmailEnabled()) return Response.json({ ok: true, sent: 0, skipped: 'email-not-configured' })

  const origin = process.env.BETTER_AUTH_URL?.replace(/\/$/, '') ?? new URL(request.url).origin
  const portalUrl = `${origin}/portal`
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  const firms = await db.select({ id: lawFirms.id, name: lawFirms.name }).from(lawFirms).where(eq(lawFirms.status, 'active'))
  let sent = 0
  for (const firm of firms) {
    const reports = await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${firm.id}, true)`)
      await tx.execute(sql`select set_config('app.user_id', 'system-cron', true)`)
      const accesses = await tx
        .select({ clientId: lawFirmClientPortalAccess.clientId, clientName: lawFirmClients.fullName, email: lawFirmClients.email })
        .from(lawFirmClientPortalAccess)
        .innerJoin(lawFirmClients, and(eq(lawFirmClients.id, lawFirmClientPortalAccess.clientId), eq(lawFirmClients.tenantId, lawFirmClientPortalAccess.tenantId)))
        .where(and(eq(lawFirmClientPortalAccess.tenantId, firm.id), eq(lawFirmClientPortalAccess.status, 'active'), eq(lawFirmClients.status, 'active')))
      const byClient = new Map<string, { name: string; email: string }>()
      for (const a of accesses) if (a.email) byClient.set(a.clientId, { name: a.clientName, email: a.email })
      const out: { to: string; clientName: string; cases: { reference: string; title: string; status: string; nextHearingAt: Date | null; nextDeadlineAt: Date | null }[]; documents: { title: string; updatedAt: Date }[] }[] = []
      for (const [clientId, info] of byClient) {
        const cases = await tx.select({ reference: lawFirmCases.caseReference, title: lawFirmCases.title, status: lawFirmCases.status, nextHearingAt: lawFirmCases.nextHearingAt, nextDeadlineAt: lawFirmCases.nextDeadlineAt })
          .from(lawFirmCases).where(and(eq(lawFirmCases.tenantId, firm.id), eq(lawFirmCases.clientId, clientId))).orderBy(desc(lawFirmCases.updatedAt)).limit(50)
        const documents = await tx.select({ title: lawFirmDocuments.title, updatedAt: lawFirmDocuments.updatedAt })
          .from(lawFirmDocuments).where(and(eq(lawFirmDocuments.tenantId, firm.id), eq(lawFirmDocuments.clientId, clientId), eq(lawFirmDocuments.portalShared, true), eq(lawFirmDocuments.isPrivate, false), isNull(lawFirmDocuments.archivedAt), gte(lawFirmDocuments.updatedAt, monthAgo))).orderBy(desc(lawFirmDocuments.updatedAt)).limit(20)
        out.push({ to: info.email, clientName: info.name, cases, documents })
      }
      return out
    })
    for (const report of reports) {
      const ok = await sendClientReportEmail({ ...report, firmName: firm.name, portalUrl })
      if (ok) sent++
    }
  }
  return Response.json({ ok: true, sent })
}