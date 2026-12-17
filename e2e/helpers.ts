import { expect, type Page } from '@playwright/test'

/**
 * Opens the app as a returning user: goes through the first-launch screen
 * (first name), then to `path`.
 */
export async function openApp(page: Page, path = '/', firstName = 'Camille'): Promise<void> {
  await page.goto('/#/welcome')
  await page.getByLabel('Votre prénom').fill(firstName)
  await page.getByRole('button', { name: 'Commencer' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: new RegExp(`^Bon(jour|soir) ${firstName}$`) }),
  ).toBeVisible()
  if (path !== '/') await page.goto(path)
}

/** `<input type="datetime-local">` value for a local time `hoursAgo` hours before now. */
export function hoursAgo(hours: number): string {
  const d = new Date(Date.now() - hours * 3_600_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * Records the very first reading through the form: from `fromHoursAgo` hours
 * ago until one hour ago (so later readings never start in the same second),
 * with `amountSteps` taps on +. Independent of the time of day.
 * Returns once saved, or once the multi-day question is shown.
 */
export async function recordFirstReading(
  page: Page,
  amountSteps: number,
  fromHoursAgo = 6,
): Promise<void> {
  await page.goto('/#/new')
  await page
    .getByLabel('Depuis quand le pluviomètre recueille-t-il la pluie ?')
    .fill(hoursAgo(fromHoursAgo))
  await page.getByLabel('Relevé le').fill(hoursAgo(1))
  for (let i = 0; i < amountSteps; i++) {
    await page.getByRole('button', { name: 'Plus 0,5 mm' }).click()
  }
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  if (fromHoursAgo - 1 > 36) {
    await expect(
      page.getByText('La pluie est-elle tombée depuis hier à la même heure ?'),
    ).toBeVisible()
  } else {
    await expect(page.getByRole('heading', { level: 1, name: /^Bon(jour|soir)/ })).toBeVisible()
  }
}
