import { expect, test } from '@playwright/test'
import { openApp } from './helpers.ts'

test('shows the home screen in French', async ({ page }) => {
  await openApp(page)
  await expect(page.getByRole('heading', { level: 1, name: /^Bon(jour|soir)$/ })).toBeVisible()
  const today = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())
  await expect(page.getByTestId('today')).toHaveText(today, { ignoreCase: true })
  await expect(page.getByText('Aucun relevé pour l’instant')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Nouveau relevé' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pas de pluie' })).toBeVisible()
})

test('links a web app manifest with the app icons', async ({ page, request }) => {
  await openApp(page)
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const manifest = await (await request.get(href!)).json()
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.length).toBeGreaterThan(0)
})

test('keeps working offline once loaded', async ({ page, context }) => {
  await openApp(page, '/#/settings')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // now controlled by the service worker
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeVisible()
  await expect(page.getByText('Hors connexion')).toBeVisible()
  await expect(page.getByText('Navigateur')).toBeVisible()
})

test('says good evening from 18:00', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T17:59:00'))
  await openApp(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Camille' })).toBeVisible()

  await page.clock.setFixedTime(new Date('2026-12-17T18:00:00'))
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Bonsoir Camille' })).toBeVisible()
})
