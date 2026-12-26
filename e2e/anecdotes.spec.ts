import { expect, test, type Browser, type Page } from '@playwright/test'

// The app's service worker would let requests bypass page.route.
test.use({ serviceWorkers: 'block', timezoneId: 'Europe/Paris' })

// A fixed day, so that the demo readings and the anecdotes are always the same.
const NOW = new Date('2026-11-20T12:00:00+01:00')

/**
 * No network: every Open-Meteo request gets an empty answer (the gauge still
 * speaks), at once or when `answered` resolves.
 */
async function quietOpenMeteo(page: Page, answered?: Promise<void>) {
  await page.route('https://*.open-meteo.com/**', async (route) => {
    await answered
    await route.fulfill({
      json: { daily: { time: [], precipitation_sum: [] } },
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
}

/** The anecdote of the day when the weather answers at once, in a fresh browser. */
async function anecdoteOfTheDay(browser: Browser): Promise<string> {
  const context = await browser.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Paris' })
  const page = await context.newPage()
  await page.clock.setFixedTime(NOW)
  await quietOpenMeteo(page)
  await page.goto('/?demo#/')
  const bubble = page.getByTestId('anecdote')
  await expect(bubble).toBeVisible()
  const text = (await bubble.textContent())?.trim() ?? ''
  await context.close()
  return text
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW)
})

test('the mascot tells an anecdote, and another one when tapped', async ({ page }) => {
  await quietOpenMeteo(page)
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
  await quietOpenMeteo(page)
  await page.goto('/?demo#/')
  await expect(page.getByTestId('anecdote')).toBeVisible()

  await page.goto('/?demo#/settings')
  const toggle = page.getByRole('switch', { name: 'Anecdotes de la mascotte' })
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(toggle).toContainText('Non')

  await page.goto('/?demo#/')
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Démo' })).toBeVisible()
  await expect(page.getByTestId('anecdote')).toHaveCount(0)
})

test('a slow weather service does not keep the mascot silent', async ({ page, browser }) => {
  const expected = await anecdoteOfTheDay(browser)
  let answer = () => {}
  await quietOpenMeteo(page, new Promise((resolve) => (answer = resolve)))

  await page.goto('/?demo#/')
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Démo' })).toBeVisible()
  const bubble = page.getByTestId('anecdote')
  // After 5 seconds, a provisional anecdote from the gauge, the weather still loading.
  await expect(bubble).toBeVisible({ timeout: 10_000 })

  // Once the weather has answered, the anecdote of the day takes its place…
  answer()
  await expect(bubble).toHaveText(expected)
  // …and is the one kept for the day.
  await page.reload()
  await expect(bubble).toHaveText(expected)
})
