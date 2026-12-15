import 'server-only'

import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirmTaskAttachments, nsikuAiUsage } from '@/lib/db/schema'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export function currentMonthKey(now = new Date()) {
  return now.toISOString().slice(0, 7)
}

export async function getStorageUsedBytes(tx: Tx, tenantId: string): Promise<number> {
  const [row] = await tx.select({ total: sql<string>`coalesce(sum(${lawFirmTaskAttachments.sizeBytes}), 0)` })
    .from(lawFirmTaskAttachments)
    .where(eq(lawFirmTaskAttachments.tenantId, tenantId))
  return Number(row?.total ?? 0)
}

export async function getAiCallsThisMonth(firmId: string): Promise<number> {
  const [row] = await db.select({ calls: nsikuAiUsage.calls })
    .from(nsikuAiUsage)
    .where(and(eq(nsikuAiUsage.firmId, firmId), eq(nsikuAiUsage.month, currentMonthKey())))
    .limit(1)
  return row?.calls ?? 0
}

/**
 * Incremento atómico do contador mensal: insere ou soma 1 apenas enquanto
 * calls < limit. Devolve false quando a quota do mês está esgotada.
 * limit null = ilimitado (enterprise).
 */
export async function consumeAiCall(tx: Tx, firmId: string, limit: number | null): Promise<boolean> {
  if (limit !== null && limit <= 0) return false
  const month = currentMonthKey()
  if (limit === null) {
    await tx.insert(nsikuAiUsage).values({ firmId, month, calls: 1 })
      .onConflictDoUpdate({
        target: [nsikuAiUsage.firmId, nsikuAiUsage.month],
        set: { calls: sql`${nsikuAiUsage.calls} + 1`, updatedAt: new Date() },
      })
    return true
  }
  const rows = await tx.insert(nsikuAiUsage).values({ firmId, month, calls: 1 })
    .onConflictDoUpdate({
      target: [nsikuAiUsage.firmId, nsikuAiUsage.month],
      set: { calls: sql`${nsikuAiUsage.calls} + 1`, updatedAt: new Date() },
      where: sql`${nsikuAiUsage.calls} < ${limit}`,
    })
    .returning({ calls: nsikuAiUsage.calls })
  return rows.length > 0
}