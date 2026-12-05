import { expect, test } from '@playwright/test'

test('shows the placeholder home page in French', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Pluviomètre' })).toBeVisible()
  await expect(page.getByTestId('display-mode')).toHaveText('Ouverte dans le navigateur')
})

test('links a web app manifest with the app icons', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const manifest = await (await request.get(href!)).json()
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.length).toBeGreaterThan(0)
})

test('keeps working offline once loaded', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // now controlled by the service worker
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Pluviomètre' })).toBeVisible()
  await expect(page.getByTestId('network')).toHaveText('Hors connexion')
})
