import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmMemberProfiles, lawFirmMemberships, lawFirms } from '@/lib/db/schema'
import { maybePromoteIntern } from '@/lib/internships'

export const dynamic = 'force-dynamic'

/**
 * Promoção automática de estagiários cujo prazo terminou e cuja avaliação do
 * patrono é "apto". Pensado para um cron diário (ex.: Vercel Cron).
 * Protegido por CRON_SECRET (Authorization: Bearer <secret>).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: 'cron-not-configured' }, { status: 503 })
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const firms = await db.select({ id: lawFirms.id }).from(lawFirms).where(eq(lawFirms.status, 'active'))
  let promoted = 0
  for (const firm of firms) {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${firm.id}, true)`)
      await tx.execute(sql`select set_config('app.user_id', 'system-cron', true)`)
      const candidates = await tx
        .select({ userId: lawFirmMemberships.userId })
        .from(lawFirmMemberships)
        .innerJoin(lawFirmMemberProfiles, and(
          eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
          eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
        ))
        .where(and(
          eq(lawFirmMemberships.tenantId, firm.id),
          eq(lawFirmMemberships.role, 'trainee_lawyer'),
          eq(lawFirmMemberProfiles.internshipEvaluationStatus, 'approved'),
          isNotNull(lawFirmMemberProfiles.internshipStartedAt),
        ))
      for (const candidate of candidates) {
        if (await maybePromoteIntern(tx, firm.id, candidate.userId, 'system-cron')) promoted += 1
      }
    })
  }
  return Response.json({ ok: true, promoted })
}