import { expect, test, type Page } from '@playwright/test'

// The app's service worker would let requests bypass page.route.
test.use({ serviceWorkers: 'block', timezoneId: 'Europe/Paris' })

// A fixed day, so that the demo readings and the anecdotes are always the same.
const NOW = new Date('2026-11-20T12:00:00+01:00')

/** No network: every Open-Meteo request gets an empty answer (the gauge still speaks). */
async function quietOpenMeteo(page: Page) {
  await page.route('https://*.open-meteo.com/**', (route) =>
    route.fulfill({
      json: { daily: { time: [], precipitation_sum: [] } },
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  )
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW)
  await quietOpenMeteo(page)
})

test('the mascot tells an anecdote, and another one when tapped', async ({ page }) => {
  await page.goto('/?demo#/')
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Démo' })).toBeVisible()
  const bubble = page.getByTestId('anecdote')
  await expect(bubble).toBeVisible()
  const first = (await bubble.textContent())?.trim() ?? ''
  expect(first.length).toBeGreaterThan(10)
  await expect(bubble.locator('strong').first()).toBeVisible()

  // The same anecdote all day.
  await page.reload()
  await expect(bubble).toHaveText(first)

  await page.getByTestId('mascot').click()
  await expect(bubble).not.toHaveText(first)
})

test('the settings switch hides the anecdote', async ({ page }) => {
  await page.goto('/?demo#/')
  await expect(page.getByTestId('anecdote')).toBeVisible()

  await page.goto('/?demo#/settings')
  const toggle = page.getByRole('switch', { name: 'Anecdotes de la goutte' })
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(toggle).toContainText('Non')

  await page.goto('/?demo#/')
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Démo' })).toBeVisible()
  await expect(page.getByTestId('anecdote')).toHaveCount(0)
})
