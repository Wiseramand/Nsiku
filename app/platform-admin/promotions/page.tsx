import { countDistinct, desc, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuFirmSubscriptions, nsikuPromotions } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'
import { AdminLayout } from '@/components/platform-admin/admin-layout'
import { PromotionsConsole } from '@/components/platform-admin/promotions-console'

export const metadata = { title: 'Promoções | NSIKU Admin' }

const notices: Record<string, string> = {
  'promotion-invalid':        'Revise o código, desconto, período e limite de escritórios da oferta.',
  'promotion-save-error':     'Não foi possível guardar a oferta. O código pode já estar em uso.',
  'promotion-saved':          'Oferta criada como rascunho. Aprove-a ao ativá-la.',
  'promotion-status-error':   'Não foi possível alterar o estado da oferta.',
  'promotion-status-updated': 'Estado da oferta atualizado.',
}

export default async function PromotionsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const admin = await requirePlatformAdmin()
  const { result } = await searchParams

  const promotions = await db.select().from(nsikuPromotions).orderBy(desc(nsikuPromotions.createdAt))

  const usageRows = promotions.length
    ? await db
        .select({ promotionId: nsikuFirmSubscriptions.promotionId, total: countDistinct(nsikuFirmSubscriptions.firmId) })
        .from(nsikuFirmSubscriptions)
        .where(inArray(nsikuFirmSubscriptions.promotionId, promotions.map(({ id }) => id)))
        .groupBy(nsikuFirmSubscriptions.promotionId)
    : []
  const usageMap = new Map(usageRows.map(({ promotionId, total }) => [promotionId, total]))

  const promotionsWithUsage = promotions.map((p) => ({ ...p, usedCount: usageMap.get(p.id) ?? 0 }))

  return (
    <AdminLayout admin={admin}>
      <div className="workspace-content">
        <div className="workspace-heading">
          <div>
            <span className="eyebrow"><span className="eyebrow-line" />PROMOÇÕES E OFERTAS</span>
            <h1>Ofertas de lançamento.</h1>
            <p>Crie rascunhos e ative-os após aprovação das condições.</p>
          </div>
        </div>

        {result && notices[result] && (
          <div className="rounded px-4 py-3 mb-6" style={{
            background: result.includes('saved') || result.includes('updated') ? 'rgba(95,118,94,0.08)' : 'rgba(154,63,54,0.08)',
            border: `1px solid ${result.includes('saved') || result.includes('updated') ? 'rgba(95,118,94,0.25)' : 'rgba(154,63,54,0.25)'}`,
            color: result.includes('saved') || result.includes('updated') ? '#3d5c3c' : '#9a3f36',
            fontSize: 12,
          }}>
            {notices[result]}
          </div>
        )}

        <PromotionsConsole promotions={promotionsWithUsage} />
      </div>
    </AdminLayout>
  )
}
