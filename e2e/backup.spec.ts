import { expect, test, type Page } from '@playwright/test'
import { loadScript } from '../apps-script/fake-google.ts'
import { openApp, recordFirstReading } from './helpers.ts'

// The app's service worker would let requests bypass page.route.
test.use({ serviceWorkers: 'block' })

const SCRIPT_URL = 'https://script.google.com/macros/s/AKfy-e2e-test/exec'

/**
 * The real Apps Script (apps-script/Code.gs) on fake Google services, served
 * to the page in place of script.google.com. `offline` makes requests fail.
 */
async function fakeBackup(page: Page) {
  const script = loadScript()
  script.setup()
  const secret = script.properties.get('SECRET')!
  const logs: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logs.push(`[page ${m.type()}] ${m.text()}`)
  })
  page.on('requestfailed', (r) =>
    logs.push(`[request failed] ${r.url()} ${r.failure()?.errorText}`),
  )
  const server = {
    logs,
    script,
    secret,
    offline: false,
    requests: 0,
    code: (s = secret) =>
      'RAIN1-' + Buffer.from(JSON.stringify({ url: SCRIPT_URL, secret: s })).toString('base64url'),
    readings: () => script.post({ secret, action: 'export' }).readings as { id: string }[],
  }
  await page.route('https://script.google.com/**', async (route) => {
    server.requests++
    if (server.offline) return route.abort('internetdisconnected')
    const body = script.post(JSON.parse(route.request().postData() ?? '{}'))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(body),
    })
  })
  return server
}

const iso = (hoursAgo: number) =>
  new Date(Date.now() - hoursAgo * 3_600_000).toISOString().replace(/\.\d+Z$/, 'Z')

function backedUpReading(id: string, fromHoursAgo: number, toHoursAgo: number, amountMm: number) {
  return {
    id,
    start: iso(fromHoursAgo),
    end: iso(toHoursAgo),
    amountMm,
    kind: 'measured',
    snow: false,
    createdAt: iso(toHoursAgo),
    updatedAt: iso(toHoursAgo),
    deleted: false,
  }
}

/** Goes through the welcome screen with a code; with `server`, expects it to succeed. */
async function welcomeWithCode(page: Page, code: string, server?: { logs: string[] }) {
  await page.goto('/#/welcome')
  await page.getByLabel('Votre prénom').fill('Camille')
  await page.getByLabel(/Code de configuration/).fill(code)
  await page.getByRole('button', { name: 'Commencer' }).click()
  // Fails fast with the app's own message when the backup cannot be reached.
  const outcome = page
    .getByRole('heading', { level: 1, name: /^Bon(jour|soir)/ })
    .or(page.getByRole('alert'))
  await expect(outcome.first()).toBeVisible()
  if (server && (await page.getByRole('alert').isVisible())) {
    const text = await page.getByRole('alert').innerText()
    throw new Error(`Welcome refused the code: ${text}\n${server.logs.join('\n')}`)
  }
}

const status = (page: Page) => page.getByTestId('backup-status').first()

test('a new phone gets its readings back with the setup code', async ({ page }) => {
  const server = await fakeBackup(page)
  server.script.post({
    secret: server.secret,
    action: 'upsert',
    readings: [backedUpReading('a', 72, 48, 4.5), backedUpReading('b', 48, 24, 1.5)],
  })

  await welcomeWithCode(page, server.code(), server)
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Camille$/ }),
  ).toBeVisible()
  await expect(page.getByText('2 relevés récupérés depuis la sauvegarde')).toBeVisible()
  await expect(page.getByTestId('last-amount')).toHaveText(/1,5/)
  await expect(status(page)).toHaveText(/Sauvegardé en ligne/)
})

test('every new reading is sent to the backup', async ({ page }) => {
  const server = await fakeBackup(page)
  await welcomeWithCode(page, server.code(), server)
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Camille$/ }),
  ).toBeVisible()

  await recordFirstReading(page, 3)
  await expect.poll(() => server.readings().length).toBe(1)
  await expect(status(page)).toHaveText(/Sauvegardé en ligne/)
  // The first name and settings are backed up too.
  expect(server.script.post({ secret: server.secret, action: 'export' }).settings).toMatchObject({
    firstName: 'Camille',
  })
})

test('changes made without network are sent later', async ({ page }) => {
  const server = await fakeBackup(page)
  await welcomeWithCode(page, server.code(), server)
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Camille$/ }),
  ).toBeVisible()

  server.offline = true
  await recordFirstReading(page, 2)
  await expect(status(page)).toHaveText(/Sauvegarde en attente/)
  expect(server.readings()).toHaveLength(0)

  server.offline = false
  await page.goto('/#/backup')
  await page.getByRole('button', { name: 'Sauvegarder maintenant' }).click()
  await expect.poll(() => server.readings().length).toBe(1)
  await expect(status(page)).toHaveText(/Sauvegardé en ligne/)
})

test('readings missing on the phone are detected and brought back', async ({ page }) => {
  const server = await fakeBackup(page)
  await welcomeWithCode(page, server.code(), server)
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Camille$/ }),
  ).toBeVisible()
  await recordFirstReading(page, 2)
  await expect.poll(() => server.readings().length).toBe(1)

  // A reading the phone lost (or never had), older than the local one.
  server.script.post({
    secret: server.secret,
    action: 'upsert',
    readings: [backedUpReading('lost', 30, 20, 6)],
  })
  await page.reload()
  await expect(page.getByText('Des relevés manquent sur ce téléphone')).toBeVisible()
  await page.getByRole('link', { name: 'Récupérer les relevés' }).click()
  await page.getByRole('button', { name: 'Récupérer depuis la sauvegarde' }).click()
  await page.getByRole('button', { name: 'Confirmer la récupération' }).click()
  await expect(page.getByText('1 relevé récupéré')).toBeVisible()

  await page.goto('/#/readings')
  await expect(page.getByRole('link', { name: /6 mm/ })).toBeVisible()
  await page.goto('/')
  await expect(page.getByText('Des relevés manquent sur ce téléphone')).toHaveCount(0)
})

test('a wrong code is refused with an explanation', async ({ page }) => {
  const server = await fakeBackup(page)
  await welcomeWithCode(page, 'RAIN1-nimportequoi')
  await expect(page.getByText('Ce code n’est pas valide')).toBeVisible()

  await page.getByLabel(/Code de configuration/).fill(server.code('wrong-secret'))
  await page.getByRole('button', { name: 'Commencer' }).click()
  await expect(page.getByText(/n’est plus accepté/)).toBeVisible()

  // Without a code, the app works on its own.
  await page.getByLabel(/Code de configuration/).fill('')
  await page.getByRole('button', { name: 'Commencer' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Camille$/ }),
  ).toBeVisible()
})

test('the maintainer page builds a setup code the phone accepts', async ({ page }) => {
  const server = await fakeBackup(page)
  await page.goto('/#/setup-code')
  await page.getByLabel(/Adresse de l’application Web/).fill(SCRIPT_URL)
  await page.getByLabel(/Secret/).fill(server.secret)
  await expect(page.getByTestId('setup-code')).toHaveText(server.code())
})

test('readings recorded before the code is entered are sent to the backup', async ({ page }) => {
  const server = await fakeBackup(page)
  await openApp(page)
  await recordFirstReading(page, 2)

  await page.goto('/#/backup')
  await page.getByLabel(/Code de configuration/).fill(server.code())
  await page.getByRole('button', { name: 'Enregistrer le code' }).click()
  await expect(page.getByText('Sauvegarde configurée')).toBeVisible()
  await expect.poll(() => server.readings().length).toBe(1)
})

test('a code entered without network is kept and used later', async ({ page }) => {
  const server = await fakeBackup(page)
  server.offline = true
  await page.goto('/#/welcome')
  await page.getByLabel('Votre prénom').fill('Camille')
  await page.getByLabel(/Code de configuration/).fill(server.code())
  await page.getByRole('button', { name: 'Commencer' }).click()
  await expect(page.getByText(/la sauvegarde commencera dès que/)).toBeVisible()
  await recordFirstReading(page, 1)
  expect(server.readings()).toHaveLength(0)

  server.offline = false
  await page.reload()
  await expect.poll(() => server.readings().length).toBe(1)
})

test('the demo mode never talks to the backup', async ({ page }) => {
  const server = await fakeBackup(page)
  await welcomeWithCode(page, server.code(), server)
  await expect(status(page)).toHaveText(/Sauvegardé en ligne/)
  const before = server.requests

  await page.goto('/?demo#/backup')
  await expect(status(page)).toHaveText(/Pas de sauvegarde/)
  await expect(page.getByLabel(/Code de configuration/)).toHaveCount(0)
  await page.goto('/?demo#/')
  await page.getByRole('button', { name: 'Pas de pluie' }).click()
  await page.waitForTimeout(1000)
  expect(server.requests).toBe(before)
})
