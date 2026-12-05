import { expect, test } from '@playwright/test'
import { openApp } from './helpers.ts'

const monthTitle = (date: Date) => {
  const name = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(date)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

test('without readings, the history invites to record one', async ({ page }) => {
  await openApp(page, '/#/history')
  await expect(page.getByText('Aucun relevé pour l’instant')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mois suivant' })).toBeDisabled()
})

test.describe('with demo data', () => {
  // A fixed day, so that the tests do not depend on the 1st of a month or January.
  const NOW = new Date(2026, 10, 20, 12, 0)

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW)
    await page.goto('/?demo#/history')
    await expect(page.getByText('Mode démonstration')).toBeVisible()
  })

  test('the current month shows the total compared with last year at the same date', async ({
    page,
  }) => {
    await expect(page.getByRole('heading', { level: 1, name: monthTitle(NOW) })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mois suivant' })).toBeDisabled()
    await expect(page.getByTestId('month-total')).toHaveText(/\d+(,\d)?\s*mm/)
    await expect(page.getByText(/novembre 2025 à la même date/)).toBeVisible()
    await expect(
      page.locator('caption', { hasText: 'Pluie par jour, novembre 2026' }),
    ).toBeAttached()
    await expect(page.getByText('Jours de pluie')).toBeVisible()
    await expect(page.getByText('Plus forte journée')).toBeVisible()
  })

  test('the page ends right after its content (no empty scroll)', async ({ page }) => {
    for (const path of ['/?demo#/history/month', '/?demo#/history/year']) {
      await page.goto(path)
      await expect(page.getByText('Jours de pluie')).toBeVisible()
      const gap = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('main .tiles')].at(-1)!
        const bottom = tiles.getBoundingClientRect().bottom + window.scrollY
        return document.documentElement.scrollHeight - bottom
      })
      // Below the last tiles: the page padding and the tab bar, nothing more.
      expect(gap).toBeLessThan(250)
    }
  })

  test('a past month is compared as a whole; a holiday shows as one reading', async ({ page }) => {
    await page.goto('/?demo#/history/month/2026-08')
    await expect(page.getByRole('heading', { level: 1, name: 'Août 2026' })).toBeVisible()
    await expect(page.getByTestId('comparison')).toHaveText(/août 2025$/)
    await expect(page.getByRole('heading', { name: 'Relevés sur plusieurs jours' })).toBeVisible()
    await expect(page.getByText('Relevé sur plusieurs jours', { exact: true })).toBeVisible()
  })

  test('the year view compares with last year at the same date', async ({ page }) => {
    await page.locator('label', { hasText: 'Année' }).click()
    await expect(page.getByTestId('year-total')).toHaveText(/\d+(,\d)?\s*mm/)
    await expect(page.getByText(/2025 à la même date/)).toBeVisible()
    await expect(page.getByText('Mois le plus arrosé')).toBeVisible()

    await page.getByRole('link', { name: 'Année précédente' }).click()
    await expect(page.getByRole('heading', { level: 1, name: '2025' })).toBeVisible()
    await expect(page).toHaveURL(/#\/history\/year\/2025$/)
    await expect(page.getByRole('button', { name: 'Année précédente' })).toBeDisabled()
  })

  test('switching to the year view keeps the year looked at', async ({ page }) => {
    await page.goto('/?demo#/history/month/2025-03')
    await page.locator('label', { hasText: 'Année' }).click()
    await expect(page).toHaveURL(/#\/history\/year\/2025$/)
  })

  test('a lower rainy-day threshold counts more rainy days', async ({ page }) => {
    const rainyDays = async () => {
      await expect(page.getByTestId('year-total')).toBeVisible()
      const tile = page.getByText('Jours de pluie').locator('..')
      return Number((await tile.innerText()).match(/\d+/)![0])
    }
    await page.goto('/?demo#/history/year/2025')
    const before = await rainyDays()

    await page.goto('/?demo#/settings')
    await page
      .locator('label')
      .filter({ has: page.getByRole('radio', { name: '0,2 mm', exact: true }) })
      .click()
    await expect(page.getByRole('radio', { name: '0,2 mm', exact: true })).toBeChecked()
    await page.goto('/?demo#/history/year/2025')
    await expect.poll(rainyDays).toBeGreaterThan(before)
  })
})

test('demo data never mixes with real data', async ({ page }) => {
  await openApp(page)
  await page.goto('/?demo#/readings')
  await expect(page.getByRole('link', { name: /mm/ }).first()).toBeVisible()
  await page.goto('/#/readings')
  await expect(page.getByText('Aucun relevé pour l’instant')).toBeVisible()
})
