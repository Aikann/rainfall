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
  test.beforeEach(async ({ page }) => {
    await page.goto('/?demo#/history')
    await expect(page.getByText('Mode démonstration')).toBeVisible()
  })

  test('the month view shows the total, the daily chart and the key figures', async ({ page }) => {
    // The current month may have just started: look at the previous one.
    await page.getByRole('link', { name: 'Mois précédent' }).click()
    const previous = new Date()
    previous.setDate(1)
    previous.setMonth(previous.getMonth() - 1)
    await expect(page.getByRole('heading', { level: 1, name: monthTitle(previous) })).toBeVisible()
    await expect(page.getByTestId('month-total')).toHaveText(/\d+(,\d)?\s*mm/)
    await expect(page.getByText(/par rapport à|Autant qu’en|Pas de relevé en/)).toBeVisible()
    await expect(page.locator('caption', { hasText: 'Pluie par jour' })).toBeAttached()
    await expect(page.getByText('Jours de pluie')).toBeVisible()
    await expect(page.getByText('Plus forte journée')).toBeVisible()
  })

  test('the current month cannot go further than today', async ({ page }) => {
    await expect(
      page.getByRole('heading', { level: 1, name: monthTitle(new Date()) }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mois suivant' })).toBeDisabled()
  })

  test('the year view compares with last year at the same date', async ({ page }) => {
    await page.locator('label', { hasText: 'Année' }).click()
    await expect(page.getByTestId('year-total')).toHaveText(/\d+(,\d)?\s*mm/)
    await expect(page.getByText(/à la même date/)).toBeVisible()
    await expect(page.getByText('Mois le plus arrosé')).toBeVisible()

    await page.getByRole('link', { name: 'Année précédente' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: String(new Date().getFullYear() - 1) }),
    ).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`#/history/year/${new Date().getFullYear() - 1}$`))
  })

  test('a lower rainy-day threshold counts more rainy days', async ({ page }) => {
    await page.locator('label', { hasText: 'Année' }).click()
    const tile = page.getByText('Jours de pluie').locator('..')
    const before = Number((await tile.innerText()).match(/\d+/)![0])

    await page.goto('/?demo#/settings')
    await page
      .locator('label')
      .filter({ has: page.getByRole('radio', { name: '0,2 mm', exact: true }) })
      .click()
    await page.goto('/?demo#/history/year')
    await expect
      .poll(async () => Number((await tile.innerText()).match(/\d+/)![0]))
      .toBeGreaterThan(before)
  })
})

test('demo data never mixes with real data', async ({ page }) => {
  await openApp(page)
  await page.goto('/?demo#/readings')
  await expect(page.getByRole('link', { name: /mm/ }).first()).toBeVisible()
  await page.goto('/#/readings')
  await expect(page.getByText('Aucun relevé pour l’instant')).toBeVisible()
})
