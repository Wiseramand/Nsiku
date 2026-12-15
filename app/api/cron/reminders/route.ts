import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirms } from '@/lib/db/schema'
import { runDeadlineReminders } from '@/lib/reminders'

export const dynamic = 'force-dynamic'

/**
 * Alertas de prazos e audiências: notifica os responsáveis pelos processos e
 * eventos da agenda que vencem nas próximas 48 horas (ou já venceram).
 * Pensado para um cron diário (ex.: Vercel Cron). Protegido por CRON_SECRET.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: 'cron-not-configured' }, { status: 503 })
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const firms = await db.select({ id: lawFirms.id }).from(lawFirms).where(eq(lawFirms.status, 'active'))
  let notified = 0
  for (const firm of firms) {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${firm.id}, true)`)
      await tx.execute(sql`select set_config('app.user_id', 'system-cron', true)`)
      notified += await runDeadlineReminders(tx, firm.id)
    })
  }
  return Response.json({ ok: true, notified })
}