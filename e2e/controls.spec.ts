import { expect, test, type Page } from '@playwright/test'
import { openApp, recordFirstReading } from './helpers.ts'

test.describe('amount stepper', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page, '/#/new')
  })

  const amount = (page: Page) => page.getByRole('textbox', { name: 'Quantité relevée' })
  const minus = (page: Page) => page.getByRole('button', { name: 'Moins 0,5 mm' })
  const plus = (page: Page) => page.getByRole('button', { name: 'Plus 0,5 mm' })

  test('steps by half millimetres and never goes below zero', async ({ page }) => {
    await expect(amount(page)).toHaveValue('0')
    await expect(minus(page)).toBeDisabled()

    await plus(page).click()
    await expect(amount(page)).toHaveValue('0,5')
    await plus(page).click()
    await plus(page).click()
    await expect(amount(page)).toHaveValue('1,5')
    await minus(page).click()
    await expect(amount(page)).toHaveValue('1')
    await minus(page).click()
    await minus(page).click()
    await expect(amount(page)).toHaveValue('0')
    await expect(minus(page)).toBeDisabled()
  })

  test('offers the decimal keypad only on the value itself', async ({ page }) => {
    await expect(amount(page)).toHaveAttribute('inputmode', 'decimal')
    await expect(amount(page)).not.toBeFocused()
    await plus(page).click()
    await expect(amount(page)).not.toBeFocused()
  })

  test('accepts a typed value with a decimal comma', async ({ page }) => {
    await amount(page).click()
    await amount(page).fill('6,5')
    await amount(page).press('Enter')
    await expect(amount(page)).toHaveValue('6,5')
    await plus(page).click()
    await expect(amount(page)).toHaveValue('7')

    await amount(page).fill('2.25')
    await amount(page).press('Enter')
    await expect(amount(page)).toHaveValue('2,3')
  })

  test('restores the previous value after an invalid entry', async ({ page }) => {
    await plus(page).click()
    await amount(page).fill('abc')
    await amount(page).press('Enter')
    await expect(amount(page)).toHaveValue('0,5')
  })
})

test('answers whether the gauge was emptied', async ({ page }) => {
  await openApp(page)
  await recordFirstReading(page, 2)
  await page.goto('/#/new')
  const yes = page.getByRole('radio', { name: 'Oui' })
  const no = page.getByRole('radio', { name: 'Non' })
  await expect(yes).toBeChecked()
  await page.locator('label', { hasText: 'Non' }).click()
  await expect(no).toBeChecked()
  await expect(yes).not.toBeChecked()
})

test('changes the text size of the whole app', async ({ page }) => {
  const rootFontSize = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
  const fontSizeOf = async (name: string | RegExp) =>
    page
      .getByRole('heading', { level: 1, name })
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize))

  await openApp(page, '/#/settings')
  await expect(page.getByRole('radio', { name: 'Grand', exact: true })).toBeChecked()
  expect(await rootFontSize()).toBe('20px')
  const largeTitle = await fontSizeOf('Réglages')

  await page.locator('label', { hasText: 'Très grand' }).click()
  await expect(page.getByRole('radio', { name: 'Très grand' })).toBeChecked()
  await expect.poll(rootFontSize).toBe('24px')
  expect(await fontSizeOf('Réglages')).toBeGreaterThan(largeTitle)

  // The setting applies to every screen.
  await page.getByRole('link', { name: 'Retour' }).click()
  await expect.poll(() => fontSizeOf(/^Bon(jour|soir)$/)).toBeCloseTo(1.8 * 24)

  await page.getByRole('link', { name: 'Réglages' }).click()
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: 'Normal', exact: true }) })
    .click()
  await expect.poll(rootFontSize).toBe('17px')
  expect(await fontSizeOf('Réglages')).toBeLessThan(largeTitle)
})

test('changes the first name from the settings', async ({ page }) => {
  await openApp(page, '/#/settings')
  const field = page.getByRole('textbox', { name: 'Prénom' })
  await expect(field).toHaveValue('Camille')
  const save = page.getByRole('button', { name: 'Enregistrer le prénom' })
  await expect(save).toHaveCount(0)

  await field.fill('')
  await save.click()
  await expect(page.getByRole('alert')).toHaveText('Indiquez un prénom.')

  await field.fill('  Dominique ')
  await save.click()
  await expect(page.getByText('Prénom enregistré')).toBeVisible()
  await expect(save).toHaveCount(0)

  await page.goto('/#/')
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Dominique$/ }),
  ).toBeVisible()
})
