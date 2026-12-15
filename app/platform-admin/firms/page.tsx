import { desc, eq, count, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { lawFirms, lawFirmMemberships, nsikuFirmSubscriptions, nsikuPlans } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'
import { AdminLayout } from '@/components/platform-admin/admin-layout'
import { FirmsConsole } from '@/components/platform-admin/firms-console'

export const metadata = { title: 'Escritórios | NSIKU Admin' }

export default async function FirmsPage() {
  const admin = await requirePlatformAdmin()

  const firms = await db
    .select({
      id: lawFirms.id,
      name: lawFirms.name,
      slug: lawFirms.slug,
      status: lawFirms.status,
      email: lawFirms.email,
      createdAt: lawFirms.createdAt,
      planName: nsikuPlans.name,
      subscriptionStatus: nsikuFirmSubscriptions.status,
      currentPeriodEnd: nsikuFirmSubscriptions.currentPeriodEnd,
    })
    .from(lawFirms)
    .leftJoin(nsikuFirmSubscriptions, eq(nsikuFirmSubscriptions.firmId, lawFirms.id))
    .leftJoin(nsikuPlans, eq(nsikuPlans.id, nsikuFirmSubscriptions.planId))
    .orderBy(desc(lawFirms.createdAt))
    .limit(100)

  const memberCounts = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.platform_admin', 'on', true)`)
    return tx
      .select({ firmId: lawFirmMemberships.tenantId, total: count() })
      .from(lawFirmMemberships)
      .groupBy(lawFirmMemberships.tenantId)
  })

  const memberMap = new Map(memberCounts.map(({ firmId, total }) => [firmId, total]))

  const firmsWithMembers = firms.map((f) => {
    let daysRemaining: number | null = null
    if (f.currentPeriodEnd) {
      const now = new Date()
      const remaining = Math.ceil((f.currentPeriodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      daysRemaining = Math.max(0, remaining)
    }
    return {
      ...f,
      memberCount: memberMap.get(f.id) ?? 0,
      daysRemaining,
    }
  })

  return (
    <AdminLayout admin={admin}>
      <div className="workspace-content">
        <div className="workspace-heading">
          <div>
            <span className="eyebrow"><span className="eyebrow-line" />ESCRITÓRIOS REGISTADOS</span>
            <h1>Escritórios e clientes.</h1>
            <p>Todos os escritórios registados na plataforma NSIKU com informação de subscrição e dias restantes.</p>
          </div>
          <div className="date-chip">{firmsWithMembers.length} escritórios</div>
        </div>

        <FirmsConsole firms={firmsWithMembers} />
      </div>
    </AdminLayout>
  )
}
