import { expect, test, type Page } from '@playwright/test'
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

  test('without a home town, a discreet link offers the Open-Meteo comparison', async ({
    page,
  }) => {
    const invite = page.getByRole('link', { name: /Comparer avec Open-Meteo/ })
    await expect(invite).toBeVisible()
    // The search comes back to this history once the town is chosen.
    await expect(invite).toHaveAttribute('href', /^#\/settings\/home\/%23%2Fhistory/)
    await expect(page.locator('[data-series="estimate"]')).toHaveCount(0)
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

test.describe('compared with Open-Meteo', () => {
  // The app's service worker would let requests bypass page.route.
  test.use({ serviceWorkers: 'block' })

  const NOW = new Date(2026, 10, 20, 12, 0)
  const TODAY = '2026-11-20'
  /** Every day of every place gets this estimate. */
  const DAILY_MM = 2
  const DAY_MS = 86_400_000

  const utc = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10))
  const days = (from: string, count: number) =>
    Array.from({ length: count }, (_, i) =>
      new Date(utc(from) + i * DAY_MS).toISOString().slice(0, 10),
    )

  /** Open-Meteo's answer for the days asked (archive or recent days + forecast). */
  function daily(url: URL) {
    const start = url.searchParams.get('start_date')
    const end = url.searchParams.get('end_date')
    const time =
      start && end
        ? days(start, (utc(end) - utc(start)) / DAY_MS + 1)
        : days(
            new Date(utc(TODAY) - Number(url.searchParams.get('past_days')) * DAY_MS)
              .toISOString()
              .slice(0, 10),
            Number(url.searchParams.get('past_days')) +
              Number(url.searchParams.get('forecast_days')),
          )
    return { daily: { time, precipitation_sum: time.map(() => DAILY_MM) } }
  }

  /** Chooses a sample home town in the demo database, then reloads. */
  async function setHomeTown(page: Page) {
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('rainfall-demo')
          open.onerror = () => reject(open.error)
          open.onsuccess = () => {
            const db = open.result
            const tx = db.transaction('settings', 'readwrite')
            const store = tx.objectStore('settings')
            const get = store.get('settings')
            get.onsuccess = () => {
              const location = { name: 'Brest', latitude: 48.39, longitude: -4.49 }
              store.put({ ...(get.result ?? {}), location }, 'settings')
            }
            tx.oncomplete = () => {
              db.close()
              resolve()
            }
            tx.onerror = () => reject(tx.error)
          }
        }),
    )
    await page.reload()
    await expect(page.getByTestId('month-total')).toBeVisible()
  }

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW)
    await page.route(
      (url) => url.hostname.endsWith('open-meteo.com'),
      (route) =>
        route.fulfill({
          json: daily(new URL(route.request().url())),
          headers: { 'Access-Control-Allow-Origin': '*' },
        }),
    )
    await page.goto('/?demo#/history')
    // The demo readings are stored: the database is ready to take the home town.
    await expect(page.getByTestId('month-total')).toBeVisible()
    await setHomeTown(page)
  })

  test('the month shows the estimate next to each day and compares the days read', async ({
    page,
  }) => {
    const card = page.getByTestId('estimate-card')
    await expect(card).toContainText('Open-Meteo (estimation) chez vous')
    // 1 to 19 November: today is not over.
    await expect(card.locator('.figure')).toHaveText(
      new RegExp(`\\b${19 * DAILY_MM} mm\\sà ce jour`),
    )
    const comparison = card.getByText(/^Sur vos \d+ jours relevés : vous [\d,\s]+ mm/)
    await expect(comparison).toBeVisible()
    const read = Number((await comparison.innerText()).match(/Sur vos (\d+) jours/)![1])
    await expect(comparison).toContainText(`Open-Meteo ${read * DAILY_MM} mm`)

    // A grey bar beside each day so far, read or not.
    await expect(page.locator('[data-series="estimate"]')).toHaveCount(19)

    // The grey bars can be hidden; the card stays, and the choice is kept.
    const toggle = page.getByRole('switch', { name: 'Open-Meteo sur le graphique' })
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(page.locator('[data-series="estimate"]')).toHaveCount(0)
    await expect(card).toBeVisible()
    await page.locator('label', { hasText: 'Année' }).click()
    await expect(page.locator('.mark[data-series="estimate"]')).toHaveCount(0)
    await toggle.click()
    await expect(page.locator('.mark[data-series="estimate"]')).toHaveCount(11)
    await expect(
      page.locator('th[scope="col"]', { hasText: 'Open-Meteo (estimation)' }),
    ).toBeAttached()
  })

  test('the year shows the estimate of each month as a mark', async ({ page }) => {
    await page.locator('label', { hasText: 'Année' }).click()
    // 323 days from 1 January to 19 November.
    await expect(page.getByTestId('year-estimate')).toHaveText(
      `Open-Meteo (estimation) : ${323 * DAILY_MM} mm à ce jour`,
    )
    // January to November.
    await expect(page.locator('.mark[data-series="estimate"]')).toHaveCount(11)
  })

  test('offline, a quiet line replaces the estimate', async ({ page }) => {
    await page.unrouteAll()
    await page.route(
      (url) => url.hostname.endsWith('open-meteo.com'),
      (route) => route.abort('internetdisconnected'),
    )
    await page.goto('/?demo#/history/month/2026-10')
    await expect(page.getByTestId('estimate-unavailable')).toHaveText(
      'Estimation Open-Meteo indisponible hors connexion',
    )
    await expect(page.locator('[data-series="estimate"]')).toHaveCount(0)
  })
})

test('demo data never mixes with real data', async ({ page }) => {
  await openApp(page)
  await page.goto('/?demo#/readings')
  await expect(page.getByRole('link', { name: /mm/ }).first()).toBeVisible()
  await page.goto('/#/readings')
  await expect(page.getByText('Aucun relevé pour l’instant')).toBeVisible()
})
