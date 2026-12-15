import { expect, type Page } from '@playwright/test'
import { neon } from '@neondatabase/serverless'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.local' })

export const SMOKE_PASSWORD = 'Smoke-Teste-2026!'

export function ownerSql() {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED
  if (!url) throw new Error('MIGRATION_DATABASE_URL em falta no .env.local')
  return neon(url)
}

/**
 * Percurso completo de contratação do plano Essencial por transferência manual.
 * Cria conta + escritório com slug reservado `smoke-<runId>` (limpo no teardown).
 */
export async function checkoutEssencial(page: Page, runId: string) {
  const email = `smoke.${runId}@nsiku.test`
  const slug = `smoke-${runId}`

  await page.goto('/contratar/essencial')
  await page.fill('#ct-name', 'Smoke Teste')
  await page.fill('#ct-email', email)
  await page.fill('#ct-password', SMOKE_PASSWORD)
  await page.getByRole('button', { name: 'Criar conta e continuar' }).click()

  await expect(page.locator('#ct-firmName')).toBeVisible()
  await page.fill('#ct-firmName', `Smoke ${runId}`)
  await expect(page.locator('#ct-firmSlug')).toHaveValue(slug)
  await page.getByRole('button', { name: 'Continuar para pagamento' }).click()

  const manual = page.getByRole('button', { name: /Transferência bancária/ })
  if (await manual.isVisible().catch(() => false)) await manual.click()

  await expect(page.locator('#ct-payerNote')).toBeVisible()
  await page.fill('#ct-payerNote', 'Transferência de teste automatizado')
  await page.locator('input[name="transferMade"]').check()
  await page.getByRole('button', { name: 'Confirmar transferência' }).click()
  await expect(page.getByText('Transferência submetida')).toBeVisible()

  return { email, slug }
}