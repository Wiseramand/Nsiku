import { desc } from 'drizzle-orm'
import { db } from '@/lib/db'
import { nsikuPlans } from '@/lib/db/schema'
import { requirePlatformAdmin } from '@/lib/platform-admin'
import { AdminLayout } from '@/components/platform-admin/admin-layout'
import { PlansConsole } from '@/components/platform-admin/plans-console'

export const metadata = { title: 'Planos | NSIKU Admin' }

const notices: Record<string, string> = {
  'plan-invalid':    'Revise os campos do plano. Os valores devem ser inteiros não negativos.',
  'plan-save-error': 'Não foi possível guardar o plano. Verifique se o identificador já existe.',
  'plan-saved':      'Plano guardado com sucesso.',
}

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const admin = await requirePlatformAdmin()
  const { result } = await searchParams

  const plans = await db.select().from(nsikuPlans).orderBy(nsikuPlans.monthlyPriceKz, nsikuPlans.name)

  return (
    <AdminLayout admin={admin}>
      <div className="workspace-content">
        <div className="workspace-heading">
          <div>
            <span className="eyebrow"><span className="eyebrow-line" />GESTÃO DE PLANOS</span>
            <h1>Planos de subscrição.</h1>
            <p>Configure preços em kwanzas e os módulos incluídos em cada nível.</p>
          </div>
        </div>

        {result && notices[result] && (
          <div className="rounded px-4 py-3 mb-6" style={{
            background: result === 'plan-saved' ? 'rgba(95,118,94,0.08)' : 'rgba(154,63,54,0.08)',
            border: `1px solid ${result === 'plan-saved' ? 'rgba(95,118,94,0.25)' : 'rgba(154,63,54,0.25)'}`,
            color: result === 'plan-saved' ? '#3d5c3c' : '#9a3f36',
            fontSize: 12,
          }}>
            {notices[result]}
          </div>
        )}

        <PlansConsole plans={plans} />
      </div>
    </AdminLayout>
  )
}
