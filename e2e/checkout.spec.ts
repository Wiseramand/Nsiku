import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { checkoutEssencial, SMOKE_PASSWORD } from './helpers'

test.describe.configure({ mode: 'serial' })

const runId = `${Date.now()}`
const statePath = 'test-results/.auth/checkout-state.json'
let creds: { email: string; slug: string }

async function restoreSession(page: import('@playwright/test').Page) {
  const state = JSON.parse(readFileSync(statePath, 'utf8')) as { cookies: Parameters<import('@playwright/test').BrowserContext['addCookies']>[0] }
  await page.context().addCookies(state.cookies)
}

test('checkout Essencial cria escritório com acesso de avaliação', async ({ page }) => {
  creds = await checkoutEssencial(page, runId)
  await page.goto('/workspace')
  await expect(page.getByText('Pagamento pendente de confirmação')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'O seu espaço de trabalho.' })).toBeVisible()
  mkdirSync(dirname(statePath), { recursive: true })
  await page.context().storageState({ path: statePath })
})

test('plano Essencial bloqueia módulos fora do plano', async ({ page }) => {
  await restoreSession(page)
  await page.goto('/workspace/billing')
  await expect(page.getByText('Essencial').first()).toBeVisible()

  await page.goto('/workspace/finance')
  await expect(page).toHaveURL(/\/workspace\/upgrade/)
})

test('página de segurança da conta está disponível', async ({ page }) => {
  await restoreSession(page)
  await page.goto('/workspace/security')
  await expect(page.getByText(/dois factores/i).first()).toBeVisible()
})

test('terminar sessão, rejeitar palavra-passe errada e voltar a entrar', async ({ page }) => {
  await restoreSession(page)
  await page.goto('/workspace')
  await page.getByRole('button', { name: 'Terminar sessão' }).click()
  await expect(page).toHaveURL(/\/sign-in/)

  await page.fill('#email', creds.email)
  await page.fill('#password', 'palavra-passe-errada-123')
  await page.locator('button.auth-submit').click()
  await expect(page.locator('p.form-message')).toContainText('Não foi possível validar os dados')

  await page.fill('#password', SMOKE_PASSWORD)
  await page.locator('button.auth-submit').click()
  await expect(page).toHaveURL(/\/workspace/)
  await expect(page.getByRole('heading', { name: 'O seu espaço de trabalho.' })).toBeVisible()
})