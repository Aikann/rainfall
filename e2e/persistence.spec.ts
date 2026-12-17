import { expect, test } from '@playwright/test'
import { openApp } from './helpers.ts'

test('the text size survives a reload', async ({ page }) => {
  await openApp(page, '/#/settings')
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: 'Très grand', exact: true }) })
    .click()
  await expect(page.getByRole('radio', { name: 'Très grand', exact: true })).toBeChecked()

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Très grand', exact: true })).toBeChecked()
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('24px')
})

test('the first name survives a reload', async ({ page }) => {
  await page.goto('/#/welcome')
  await page.getByLabel('Votre prénom').fill('Camille')
  await page.getByRole('button', { name: 'Commencer' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Camille$/ }),
  ).toBeVisible()

  await page.reload()
  await expect(
    page.getByRole('heading', { level: 1, name: /^Bon(jour|soir) Camille$/ }),
  ).toBeVisible()
})
