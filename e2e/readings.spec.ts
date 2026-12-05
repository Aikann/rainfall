import { expect, test } from '@playwright/test'
import { hoursAgo, openApp, recordFirstReading } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await openApp(page)
})

test('records the first reading, asking when the gauge started collecting', async ({ page }) => {
  await recordFirstReading(page, 3)
  await expect(page.getByRole('status')).toContainText('Relevé enregistré')
  await expect(page.getByTestId('last-amount')).toHaveText(/1,5\s*mm/)
  await expect(page.getByTestId('month-rainy-days')).toBeVisible()
})

test('"Pas de pluie" without any reading opens the form', async ({ page }) => {
  await page.getByRole('button', { name: 'Pas de pluie' }).click()
  await expect(page.getByRole('heading', { name: 'Nouveau relevé' })).toBeVisible()
})

test('"Pas de pluie" records 0 mm in one tap and can be undone', async ({ page }) => {
  await recordFirstReading(page, 3)
  await expect(page.getByTestId('last-amount')).toHaveText(/1,5/)

  await page.getByRole('button', { name: 'Pas de pluie' }).click()
  await expect(page.getByTestId('last-amount')).toHaveText(/^0\s*mm/)

  await page.getByRole('status').getByRole('button', { name: 'Annuler' }).click()
  await expect(page.getByTestId('last-amount')).toHaveText(/1,5/)
})

test('a new reading continues from the previous one', async ({ page }) => {
  await recordFirstReading(page, 2)
  await page.getByRole('link', { name: 'Nouveau relevé' }).click()
  await expect(page.getByTestId('interval-start')).toContainText(/depuis (aujourd’hui|hier) à/)
  await page.getByRole('button', { name: 'Plus 0,5 mm' }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByTestId('last-amount')).toHaveText(/0,5/)

  await page.getByRole('link', { name: 'Relevés' }).click()
  await expect(page.getByRole('link', { name: /mm/ })).toHaveCount(2)
})

test('gauge not emptied: the new reading replaces the previous one', async ({ page }) => {
  await recordFirstReading(page, 2)
  await page.getByRole('link', { name: 'Nouveau relevé' }).click()
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: 'Non', exact: true }) })
    .click()
  await expect(page.getByTestId('replace-hint')).toContainText('1 mm')
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Plus 0,5 mm' }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByTestId('last-amount')).toHaveText(/3\s*mm/)

  await page.getByRole('link', { name: 'Relevés' }).click()
  await expect(page.getByRole('link', { name: /mm/ })).toHaveCount(1)
})

test('a reading over several days asks whether the rain fell since yesterday', async ({ page }) => {
  await recordFirstReading(page, 4, 4 * 24 + 6)
  await expect(
    page.getByText('La pluie est-elle tombée depuis hier à la même heure ?'),
  ).toBeVisible()
  await page.getByRole('button', { name: /^Oui/ }).click()
  await expect(page.getByTestId('last-amount')).toHaveText(/2\s*mm/)

  await page.getByRole('link', { name: 'Relevés' }).click()
  await expect(page.getByText('Jours secs déclarés')).toBeVisible()
  await expect(page.getByRole('link', { name: /mm/ })).toHaveCount(2)
})

test('"Non, ou je ne sais pas" keeps one reading over several days', async ({ page }) => {
  await recordFirstReading(page, 4, 4 * 24 + 6)
  await page.getByRole('button', { name: 'Non, ou je ne sais pas' }).click()
  await page.getByRole('link', { name: 'Relevés' }).click()
  await expect(page.getByRole('link', { name: /mm/ })).toHaveCount(1)
  await expect(page.getByText(/\d jours/)).toBeVisible()
})

test('a reading can be corrected and deleted from the list', async ({ page }) => {
  await recordFirstReading(page, 2)
  await page.getByRole('link', { name: 'Relevés' }).click()
  await page.getByRole('link', { name: /1 mm/ }).click()
  await expect(page.getByRole('heading', { name: 'Corriger le relevé' })).toBeVisible()

  await page.getByRole('button', { name: 'Plus 0,5 mm' }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('link', { name: /1,5 mm/ })).toBeVisible()

  await page.getByRole('link', { name: /1,5 mm/ }).click()
  await page.getByRole('button', { name: 'Supprimer ce relevé' }).click()
  await page.getByRole('button', { name: 'Confirmer la suppression' }).click()
  await expect(page.getByText('Aucun relevé pour l’instant')).toBeVisible()
})

test('an edit that would overlap another reading is refused with an explanation', async ({
  page,
}) => {
  await recordFirstReading(page, 2)
  await page.getByRole('link', { name: 'Nouveau relevé' }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('status')).toContainText('Relevé enregistré')

  await page.getByRole('link', { name: 'Relevés' }).click()
  // The newest reading is listed first; move its start before the previous one's start.
  await page.getByRole('link', { name: /mm/ }).first().click()
  const start = page.getByLabel('Début')
  const value = await start.inputValue()
  const earlier = new Date(new Date(value).getTime() - 3 * 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  await start.fill(
    `${earlier.getFullYear()}-${pad(earlier.getMonth() + 1)}-${pad(earlier.getDate())}T${pad(earlier.getHours())}:${pad(earlier.getMinutes())}`,
  )
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('alert')).toContainText('chevauche')
})

test('undoing a correction brings the reading back as it was', async ({ page }) => {
  await recordFirstReading(page, 2)
  await page.getByRole('link', { name: 'Relevés' }).click()
  await page.getByRole('link', { name: /1 mm/ }).click()
  await page.getByRole('button', { name: 'Plus 0,5 mm' }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('link', { name: /1,5 mm/ })).toBeVisible()

  await page.getByRole('status').getByRole('button', { name: 'Annuler' }).click()
  await expect(page.getByRole('link', { name: /1 mm/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /1,5 mm/ })).toHaveCount(0)
})

test('"Pas de pluie" right after a reading is not recorded twice', async ({ page }) => {
  await page.goto('/#/new')
  await page.getByLabel('Depuis quand le pluviomètre recueille-t-il la pluie ?').fill(hoursAgo(6))
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('status')).toContainText('Relevé enregistré')
  await page.getByRole('button', { name: 'Pas de pluie' }).click()
  await expect(page.getByRole('status')).toContainText('vient déjà d’être enregistré')
})

test('the first launch requires a first name', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible()
  await page.getByRole('button', { name: 'Commencer' }).click()
  await expect(page.getByRole('alert')).toContainText('Indiquez votre prénom')
})

test('the first launch asks for the first name', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible()
})
