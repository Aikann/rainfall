import { expect, test, type Page } from '@playwright/test'
import { openApp } from './helpers.ts'

// The app's service worker would let requests bypass page.route.
test.use({ serviceWorkers: 'block', timezoneId: 'Europe/Paris' })

const TODAY = '2026-11-20'
const NOW = new Date('2026-11-20T12:00:00+01:00')

const TOWNS = [
  {
    name: 'Brest',
    latitude: 48.39,
    longitude: -4.49,
    feature_code: 'PPLA2',
    country_code: 'FR',
    admin1: 'Bretagne',
    admin2: 'Finistère',
  },
  {
    name: 'Lyon',
    latitude: 45.76,
    longitude: 4.84,
    feature_code: 'PPLA',
    country_code: 'FR',
    admin1: 'Auvergne-Rhône-Alpes',
    admin2: 'Rhône',
  },
]

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function daysFrom(from: string, to: string): string[] {
  const days: string[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

/**
 * Deterministic rain: 0, 1 or 2 mm by day of the month, doubled in the
 * north (Brest). From 13 to 19 November: 7 mm a week in Lyon, 14 in Brest;
 * the 21st (tomorrow) is dry.
 */
function rainOn(day: string, latitude: number): number {
  return (Number(day.slice(8)) % 3) * (latitude > 47 ? 2 : 1)
}

/** Archive since 1940: 2 mm a day, but 4 in 2023 and 1 in 1953. */
function archiveRainOn(day: string): number {
  const year = day.slice(0, 4)
  return year === '2023' ? 4 : year === '1953' ? 1 : 2
}

/** Serves Open-Meteo (search, forecast, historical forecast, archive) from the data above. */
async function fakeOpenMeteo(page: Page) {
  const server = { offline: false, requests: 0 }
  await page.route('https://*.open-meteo.com/**', async (route) => {
    server.requests++
    if (server.offline) return route.abort('internetdisconnected')
    const url = new URL(route.request().url())
    const headers = { 'Access-Control-Allow-Origin': '*' }
    if (url.hostname.startsWith('geocoding')) {
      const name = (url.searchParams.get('name') ?? '').toLowerCase()
      const results = TOWNS.filter((t) => t.name.toLowerCase().startsWith(name))
      return route.fulfill({ json: { results }, headers })
    }
    const latitude = Number(url.searchParams.get('latitude'))
    const start = url.searchParams.get('start_date')
    const end = url.searchParams.get('end_date')
    const days =
      start && end
        ? daysFrom(start, end)
        : daysFrom(
            addDays(TODAY, -Number(url.searchParams.get('past_days') ?? 0)),
            addDays(TODAY, Number(url.searchParams.get('forecast_days') ?? 7) - 1),
          )
    const rain = url.hostname.startsWith('archive')
      ? days.map(archiveRainOn)
      : days.map((d) => rainOn(d, latitude))
    return route.fulfill({ json: { daily: { time: days, precipitation_sum: rain } }, headers })
  })
  return server
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW)
})

test('the home town is chosen from the settings', async ({ page }) => {
  await fakeOpenMeteo(page)
  await openApp(page, '/#/settings')
  const row = page.getByRole('link', { name: /Commune de la maison/ })
  await expect(row).toContainText('Pas encore choisie')
  await row.click()
  await expect(heading(page, 'Commune de la maison')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toHaveCount(0)

  await page.getByLabel('Nom de la ville').fill('Lyon')
  await page.getByRole('button', { name: /^Lyon/ }).click()
  await expect(heading(page, 'Réglages')).toBeVisible()
  await expect(page.getByText('Commune de la maison : Lyon')).toBeVisible()
  await expect(page.getByRole('link', { name: /Commune de la maison/ })).toContainText(
    'Lyon, Rhône, Auvergne-Rhône-Alpes',
  )

  await page.goto('/#/elsewhere')
  const home = page.getByRole('link', { name: /Chez vous/ })
  await expect(home.getByTestId('week-total')).toHaveText('7 mm')
  await expect(home).toContainText('Hier : 1 mm')
  await expect(home).toContainText('Demain : sec')
})

test('the home town chosen from « Ailleurs » comes back to « Ailleurs »', async ({ page }) => {
  await fakeOpenMeteo(page)
  await openApp(page, '/#/elsewhere')
  await page.getByRole('link', { name: /Choisir la commune/ }).click()
  await expect(heading(page, 'Commune de la maison')).toBeVisible()
  await page.getByLabel('Nom de la ville').fill('Lyon')
  await page.getByRole('button', { name: /^Lyon/ }).click()
  await expect(heading(page, 'Ailleurs')).toBeVisible()
  await expect(page.getByRole('link', { name: /Chez vous/ }).getByTestId('week-total')).toHaveText(
    '7 mm',
  )
})

test('a favourite town is added from the search and shown in « Ailleurs »', async ({ page }) => {
  await fakeOpenMeteo(page)
  await openApp(page, '/#/elsewhere')
  await expect(heading(page, 'Ailleurs')).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', {
      name: 'Ailleurs',
    }),
  ).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText('Aucune ville favorite')).toBeVisible()

  await page.getByRole('link', { name: 'Ajouter', exact: true }).click()
  await expect(heading(page, 'Ajouter une ville')).toBeVisible()
  await page.getByLabel('Nom de la ville').fill('Bre')
  const star = page.getByRole('button', { name: 'Ajouter Brest aux favoris' })
  await star.click()
  await expect(page.getByRole('button', { name: 'Retirer Brest des favoris' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByText('Ville ajoutée aux favoris : Brest')).toBeVisible()

  await page.getByRole('link', { name: 'Retour' }).click()
  await expect(heading(page, 'Ailleurs')).toBeVisible()
  const card = page.getByRole('link', { name: /Brest/ })
  await expect(card.getByRole('heading', { name: 'Brest' })).toBeVisible()
  await expect(card).toContainText('Finistère, Bretagne')
  await expect(card.getByTestId('week-total')).toHaveText('14 mm')
  await expect(page.getByText('Aucune ville favorite')).toHaveCount(0)
})

test('a town opens on its forecast and can leave the favourites', async ({ page }) => {
  await fakeOpenMeteo(page)
  await openApp(page, '/#/elsewhere/add')
  await page.getByLabel('Nom de la ville').fill('Brest')
  await page.getByRole('button', { name: 'Ajouter Brest aux favoris' }).click()
  await expect(page.getByText('Ville ajoutée aux favoris : Brest')).toBeVisible()

  await page.goto('/#/elsewhere')
  await page.getByRole('link', { name: /Brest/ }).click()
  await expect(heading(page, 'Brest')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Prévisions' })).toBeVisible()
  await expect(page.getByTestId('week-total')).toHaveText('14 mm')
  await expect(page.getByText('Estimations Open-Meteo, pas des mesures.')).toBeVisible()

  // The wettest and the driest year since 1940, the current one left out.
  const records = page.getByTestId('year-records')
  await expect(records).toContainText(/Année la plus pluvieuse\s*2023\s*·[\s,]*1\s460 mm/)
  await expect(records).toContainText(/Année la moins pluvieuse\s*1953\s*·[\s,]*365 mm/)
  // 2016–2025: 730 mm a year, 732 in leap years, 1 460 in 2023.
  await expect(records).toContainText(/Moyenne par an\s*2016–2025\s*de 2016 à 2025\s*·[\s,]*804 mm/)
  await expect(
    page.getByText('D’après les archives Open-Meteo (depuis 1940), hors année en cours.'),
  ).toBeVisible()

  const star = page.getByRole('button', { name: 'Retirer des favoris' })
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await star.click()
  await expect(page.getByRole('button', { name: 'Ajouter aux favoris' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )

  await page.getByRole('link', { name: 'Retour' }).click()
  await expect(heading(page, 'Ailleurs')).toBeVisible()
  await expect(page.getByText('Aucune ville favorite')).toBeVisible()
})

/** The total once counted up: the figure shown, then the one read by VoiceOver. */
const historyTotal = (mm: number) => new RegExp(`^${mm}\\s*${mm}\\s*mm$`)

test('a town’s history shows any year or month since 1940', async ({ page }) => {
  await fakeOpenMeteo(page)
  await openApp(page, '/#/elsewhere/48.39,-4.49/Brest/Bretagne')
  await expect(heading(page, 'Brest')).toBeVisible()
  const main = page.getByRole('main')
  await main.getByRole('link', { name: 'Historique' }).click()

  // The current year first, month by month.
  await expect(heading(page, 'Brest')).toBeVisible()
  await expect(main.getByText('Historique', { exact: true })).toBeVisible()
  const year = page.getByRole('combobox', { name: 'Année' })
  await expect(year).toHaveValue('2026')
  await expect(page.getByTestId('place-history-total')).toBeVisible()
  await expect(page.getByText('jusqu’à hier')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Année suivante' })).toHaveCount(0)

  // An old year, from the archive: 2 mm a day.
  await year.selectOption('1985')
  await expect(page).toHaveURL(/#\/elsewhere\/history\/year\/1985\/48\.39,-4\.49\/Brest\/Bretagne$/)
  await expect(page.getByTestId('place-history-total')).toHaveText(historyTotal(730))
  await expect(page.getByTestId('archive-note')).toBeVisible()
  await expect(page.getByText('Mois le plus arrosé')).toBeVisible()

  // The month view keeps the year: December 1985, then February.
  await main.getByText('Mois', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Mois' })).toHaveValue('12')
  await expect(page.getByRole('combobox', { name: 'Année' })).toHaveValue('1985')
  await expect(page.getByTestId('place-history-total')).toHaveText(historyTotal(62))
  await page.getByRole('combobox', { name: 'Mois' }).selectOption({ label: 'Février' })
  await expect(page.getByTestId('place-history-total')).toHaveText(historyTotal(56))
  await page.getByRole('link', { name: 'Mois suivant' }).click()
  await expect(page.getByRole('combobox', { name: 'Mois' })).toHaveValue('3')

  // This month, from the precise estimates: 0, 2 or 4 mm a day up to yesterday.
  await page.goto('/#/elsewhere/history/month/48.39,-4.49/Brest/Bretagne')
  await expect(page.getByRole('combobox', { name: 'Mois' })).toHaveValue('11')
  await expect(page.getByTestId('place-history-total')).toHaveText(historyTotal(38))
  await expect(page.getByTestId('archive-note')).toHaveCount(0)

  await page.getByRole('link', { name: 'Retour' }).click()
  await expect(page.getByRole('heading', { name: 'Prévisions' })).toBeVisible()
})

test('says so in plain French when Open-Meteo cannot be reached', async ({ page }) => {
  const server = await fakeOpenMeteo(page)
  server.offline = true
  await openApp(page, '/#/elsewhere/48.39,-4.49/Brest/Finist%C3%A8re')
  await expect(heading(page, 'Brest')).toBeVisible()
  await expect(
    page.getByText('Pas de connexion : les estimations s’afficheront au retour du réseau.'),
  ).toBeVisible()

  await page.goto('/#/elsewhere/add')
  await page.getByLabel('Nom de la ville').fill('Brest')
  await expect(
    page.getByText('Pas de connexion : la recherche reprendra au retour du réseau.'),
  ).toBeVisible()
  expect(server.requests).toBeGreaterThan(0)
})

test('four tabs fit at the largest text size on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 })
  await openApp(page, '/#/settings')
  await page.locator('label', { hasText: 'Très grand' }).click()
  await page.goto('/#/elsewhere')
  const links = page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link')
  await expect(links).toHaveCount(4)
  for (const link of await links.all()) {
    const fits = await link.evaluate((a) => {
      const box = a.getBoundingClientRect()
      return a.scrollWidth <= a.clientWidth + 1 && box.left >= 0 && box.right <= 375
    })
    expect(fits).toBe(true)
  }
})

test.describe('with demo data', () => {
  const lyon = { name: 'Lyon', latitude: 45.76, longitude: 4.84 }
  const brest = { name: 'Brest', region: 'Finistère', latitude: 48.39, longitude: -4.49 }
  const brestPage = '/?demo#/elsewhere/48.39,-4.49/Brest/Finist%C3%A8re'

  /** Opens the demo, stores `patch` in its settings, then reloads. */
  async function openDemo(page: Page, patch: Record<string, unknown>) {
    await fakeOpenMeteo(page)
    await page.goto('/?demo#/history/month/2026-11')
    // The demo readings are stored: the database is ready to take the settings.
    await expect(page.getByTestId('month-total')).toBeVisible()
    await page.evaluate(
      (patch) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('rainfall-demo')
          open.onerror = () => reject(open.error)
          open.onsuccess = () => {
            const db = open.result
            const tx = db.transaction('settings', 'readwrite')
            const store = tx.objectStore('settings')
            const get = store.get('settings')
            get.onsuccess = () => store.put({ ...(get.result ?? {}), ...patch }, 'settings')
            tx.oncomplete = () => {
              db.close()
              resolve()
            }
            tx.onerror = () => reject(tx.error)
          }
        }),
      patch,
    )
    await page.reload()
  }

  test('compares a town with home on the days read only', async ({ page }) => {
    await openDemo(page, { location: lyon })
    await page.goto(brestPage)
    await expect(heading(page, 'Brest')).toBeVisible()
    // The demo has a week without readings: not every day of the year is compared.
    await expect(page.getByTestId('home-comparison')).toHaveText(
      /^Sur vos \d+ jours relevés cette année, il est tombé .+ d’eau à Brest que chez vous \([\d,\s]+ mm relevés\)\.$/,
    )
  })

  test('on 1 January, compares last year and says so', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-01T12:00:00+01:00'))
    await openDemo(page, { location: lyon })
    await page.goto(brestPage)
    await expect(page.getByTestId('home-comparison')).toHaveText(
      /^Sur vos \d+ jours relevés en 2026, /,
    )
  })

  test('a town saved twice in the favourites shows once', async ({ page }) => {
    await openDemo(page, { favoritePlaces: [brest, { ...brest, latitude: 48.3901 }] })
    await page.goto('/?demo#/elsewhere')
    await expect(heading(page, 'Ailleurs')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Brest' })).toHaveCount(1)
  })

  test('the home town can leave the favourites too', async ({ page }) => {
    await openDemo(page, { location: brest, favoritePlaces: [brest] })
    await page.goto(brestPage)
    await expect(heading(page, 'Brest')).toBeVisible()
    await page.getByRole('button', { name: 'Retirer des favoris' }).click()
    // Not a favourite any more: the home town's page has no star.
    await expect(page.getByRole('button', { name: /favoris/ })).toHaveCount(0)
  })
})
