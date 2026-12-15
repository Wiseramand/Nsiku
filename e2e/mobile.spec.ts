import { test, expect } from '@playwright/test'
import { checkoutEssencial } from './helpers'

test('percurso completo em telemóvel: checkout, navegação e sem overflow horizontal', async ({ page }, testInfo) => {
  test.setTimeout(240_000)

  await checkoutEssencial(page, `${Date.now()}m`)

  await page.goto('/workspace')
  await expect(page.getByText('Pagamento pendente de confirmação')).toBeVisible()

  // Navegação móvel: abrir o menu e confirmar que os links ficam acessíveis
  await page.getByRole('button', { name: 'Abrir navegação' }).click()
  await expect(page.getByRole('link', { name: 'Clientes' }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Clientes' }).first().click()
  await expect(page).toHaveURL(/\/workspace\/clients/)

  const pages = [
    '/',
    '/sign-in',
    '/termos',
    '/contratar/essencial',
    '/workspace',
    '/workspace/clients',
    '/workspace/cases',
    '/workspace/documents',
    '/workspace/calendar',
    '/workspace/tasks',
    '/workspace/billing',
    '/workspace/security',
  ]

  const violations: { path: string; overflowPx: number }[] = []
  for (const path of pages) {
    await page.goto(path)
    await page.waitForLoadState('load')
    const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflowPx > 1) violations.push({ path, overflowPx })
  }

  await page.goto('/workspace')
  await testInfo.attach('workspace-mobile', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
  await page.goto('/')
  await testInfo.attach('home-mobile', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })

  expect(violations, `Overflow horizontal: ${JSON.stringify(violations)}`).toEqual([])
})