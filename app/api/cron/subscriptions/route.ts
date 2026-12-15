import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmMemberships, nsikuFirmSubscriptions } from '@/lib/db/schema'
import { GRACE_DAYS } from '@/lib/subscription-core'
import { notifyUsers } from '@/lib/tasks'

export const dynamic = 'force-dynamic'

/**
 * Marca como 'expired' as subscrições cujo período terminou há mais de
 * GRACE_DAYS dias e notifica os administradores do escritório. A aplicação
 * calcula a suspensão em tempo real a partir de currentPeriodEnd; este cron
 * mantém o estado persistido correcto para a consola da plataforma.
 * Pensado para um cron diário. Protegido por CRON_SECRET.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: 'cron-not-configured' }, { status: 503 })
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const due = await db.select({ id: nsikuFirmSubscriptions.id, firmId: nsikuFirmSubscriptions.firmId })
    .from(nsikuFirmSubscriptions)
    .where(and(
      inArray(nsikuFirmSubscriptions.status, ['active', 'trial']),
      sql`${nsikuFirmSubscriptions.currentPeriodEnd} + (${GRACE_DAYS} || ' days')::interval < now()`,
    ))

  let expired = 0
  for (const subscription of due) {
    const [transitioned] = await db.update(nsikuFirmSubscriptions)
      .set({ status: 'expired', updatedAt: new Date() })
      .where(and(eq(nsikuFirmSubscriptions.id, subscription.id), inArray(nsikuFirmSubscriptions.status, ['active', 'trial'])))
      .returning({ id: nsikuFirmSubscriptions.id })
    if (!transitioned) continue
    expired += 1
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${subscription.firmId}, true)`)
      await tx.execute(sql`select set_config('app.user_id', 'system-cron', true)`)
      const admins = await tx.select({ userId: lawFirmMemberships.userId })
        .from(lawFirmMemberships)
        .where(and(eq(lawFirmMemberships.tenantId, subscription.firmId), eq(lawFirmMemberships.role, 'firm_admin')))
      await notifyUsers(tx, {
        tenantId: subscription.firmId,
        taskId: null,
        userIds: admins.map(({ userId }) => userId),
        type: 'subscription.expired',
        title: 'Subscrição expirada',
        body: 'O plano expirou e o período de tolerância terminou. Renove em Plano e pagamentos para restaurar o acesso da equipa.',
      })
    })
  }
  return Response.json({ ok: true, expired })
}