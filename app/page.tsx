import { db } from '@/lib/db'
import { nsikuPlans } from '@/lib/db/schema'
import { asc, eq } from 'drizzle-orm'
import { InstitutionalSite } from '@/components/site/institutional-site'

export default async function HomePage() {
  const plans = await db
    .select({
      id: nsikuPlans.id,
      name: nsikuPlans.name,
      monthlyPriceKz: nsikuPlans.monthlyPriceKz,
      annualPriceKz: nsikuPlans.annualPriceKz,
      userLimit: nsikuPlans.userLimit,
      description: nsikuPlans.description,
      includedModules: nsikuPlans.includedModules,
      isActive: nsikuPlans.isActive,
    })
    .from(nsikuPlans)
    .where(eq(nsikuPlans.isActive, true))
    .orderBy(asc(nsikuPlans.monthlyPriceKz))

  return <InstitutionalSite plans={plans} />
}
