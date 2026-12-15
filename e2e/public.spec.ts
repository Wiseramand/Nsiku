import { test, expect } from '@playwright/test'

test('site institucional mostra planos e links legais', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Mais clareza na gestão')
  for (const plan of ['Essencial', 'Profissional', 'Corporativo']) {
    await expect(page.getByRole('heading', { name: plan, exact: true })).toBeVisible()
  }
  await page.getByRole('link', { name: 'Termos de Utilização' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Termos de Utilização')
})

test('páginas legais e de autenticação renderizam', async ({ page }) => {
  await page.goto('/privacidade')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Política de Privacidade')
  await expect(page.getByText('Lei n.º 22/11').first()).toBeVisible()

  await page.goto('/sign-in')
  await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible()

  await page.goto('/sign-up')
  await expect(page.getByRole('heading', { name: 'Criar a sua conta' })).toBeVisible()

  await page.goto('/portal/entrar')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bem-vindo de volta')

  await page.goto('/contratar/essencial')
  await expect(page.getByText('PASSO 1 DE 3')).toBeVisible()
})

test('rotas cron exigem o segredo correto', async ({ request }) => {
  const routes = ['/api/cron/subscriptions', '/api/cron/internships', '/api/cron/reminders', '/api/cron/client-reports']
  for (const path of routes) {
    expect((await request.get(path)).status(), `${path} sem header`).toBe(401)
    expect((await request.get(path, { headers: { Authorization: 'Bearer segredo-errado' } })).status(), `${path} com segredo errado`).toBe(401)
  }
})