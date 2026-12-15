import { test, expect } from '@playwright/test'
import { checkoutEssencial, ownerSql } from './helpers'

test('subscrição expirada bloqueia o acesso e preserva os dados', async ({ page }) => {
  const { slug } = await checkoutEssencial(page, `${Date.now()}s`)

  const sql = ownerSql()
  await sql`
    UPDATE nsiku_firm_subscriptions SET status = 'expired'
    WHERE firm_id = (SELECT id FROM law_firms WHERE slug = ${slug})
  `

  await page.goto('/workspace/cases')
  await expect(page).toHaveURL(/\/workspace\/suspended/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A subscrição expirou.')
  await expect(page.getByText('Os dados do escritório estão seguros e preservados.')).toBeVisible()

  await page.goto('/workspace/billing')
  await expect(page).toHaveURL(/\/workspace\/billing/)

  await page.goto('/workspace')
  await expect(page).toHaveURL(/\/workspace\/suspended/)
})