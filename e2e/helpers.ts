import { expect, type Page } from '@playwright/test'

/**
 * Opens the app as a returning user: goes through the first-launch screen
 * (first name, no setup code), then to `path`.
 */
export async function openApp(page: Page, path = '/', firstName = 'Camille'): Promise<void> {
  await page.goto('/#/welcome')
  await page.getByLabel('Votre prénom').fill(firstName)
  await page.getByRole('button', { name: 'Continuer sans code' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `Bonjour ${firstName}` })).toBeVisible()
  if (path !== '/') await page.goto(path)
}

/** Records a reading through the form, starting `daysAgo` days ago at 8:00 when asked. */
export async function recordFirstReading(page: Page, amountSteps: number, daysAgo = 1) {
  await page.goto('/#/new')
  const start = new Date()
  start.setDate(start.getDate() - daysAgo)
  start.setHours(8, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  await page
    .getByLabel('Depuis quand le pluviomètre recueille-t-il la pluie ?')
    .fill(`${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}T08:00`)
  for (let i = 0; i < amountSteps; i++)
    await page.getByRole('button', { name: 'Plus 0,5 mm' }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
}
