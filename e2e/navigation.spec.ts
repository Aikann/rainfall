import { expect, test, type Page } from '@playwright/test'
import { openApp } from './helpers.ts'

const tabBar = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' })
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })

test('navigates between the tabs', async ({ page }) => {
  await openApp(page)
  const tabs = tabBar(page)
  await expect(tabs.getByRole('link', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page')

  await tabs.getByRole('link', { name: 'Historique' }).click()
  await expect(page).toHaveURL(/#\/history\/month$/)
  const month = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(),
  )
  await expect(heading(page, new RegExp(`^${month}$`, 'i'))).toBeVisible()
  await expect(tabs.getByRole('link', { name: 'Historique' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(tabs.getByRole('link', { name: 'Accueil' })).not.toHaveAttribute('aria-current')

  await tabs.getByRole('link', { name: 'Relevés' }).click()
  await expect(page).toHaveURL(/#\/readings$/)
  await expect(heading(page, 'Relevés')).toBeVisible()
  await expect(page.getByText('Aucun relevé pour l’instant')).toBeVisible()

  await tabs.getByRole('link', { name: 'Accueil' }).click()
  await expect(page).toHaveURL(/#\/$/)
  await expect(heading(page, /^Bon(jour|soir)/)).toBeVisible()
})

test('switches the history between month and year', async ({ page }) => {
  await openApp(page, '/#/history')
  const month = page.getByRole('radio', { name: 'Mois' })
  const year = page.getByRole('radio', { name: 'Année' })
  await expect(month).toBeChecked()

  await page.locator('label', { hasText: 'Année' }).click()
  await expect(page).toHaveURL(/#\/history\/year$/)
  await expect(year).toBeChecked()
  await expect(heading(page, String(new Date().getFullYear()))).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(/#\/history$/)
  await expect(month).toBeChecked()
})

test('opens the settings from the home screen and comes back', async ({ page }) => {
  await openApp(page)
  await page.getByRole('link', { name: 'Réglages' }).click()
  await expect(page).toHaveURL(/#\/settings$/)
  await expect(heading(page, 'Réglages')).toBeVisible()
  await expect(tabBar(page)).toHaveCount(0)

  await page.getByRole('link', { name: 'Retour' }).click()
  await expect(heading(page, /^Bon(jour|soir)/)).toBeVisible()
})

test('opens a new reading and cancels it', async ({ page }) => {
  await openApp(page)
  await page.getByRole('link', { name: 'Nouveau relevé' }).click()
  await expect(page).toHaveURL(/#\/new$/)
  await expect(heading(page, 'Nouveau relevé')).toBeVisible()
  await expect(tabBar(page)).toHaveCount(0)

  await page.getByRole('link', { name: 'Annuler' }).click()
  await expect(heading(page, /^Bon(jour|soir)/)).toBeVisible()
})

test('sends unknown addresses to the home screen', async ({ page }) => {
  await openApp(page, '/#/nowhere')
  await expect(heading(page, /^Bon(jour|soir)/)).toBeVisible()
})

test('greets the user by the first name entered at first launch', async ({ page }) => {
  await page.goto('/#/welcome')
  await expect(heading(page, 'Bienvenue')).toBeVisible()
  await page.getByRole('textbox', { name: 'Votre prénom' }).fill('Camille')
  await page.getByRole('button', { name: 'Commencer' }).click()
  await expect(heading(page, /^Bon(jour|soir) Camille$/)).toBeVisible()
})

test('the mascot greets again when tapped', async ({ page }) => {
  await openApp(page)
  const mascot = page.getByTestId('mascot')
  const drawing = await mascot.locator('svg').elementHandle()
  await mascot.click()
  // A new drawing replaces the old one, which restarts the animation.
  await expect.poll(async () => drawing?.evaluate((svg) => svg.isConnected)).toBe(false)
  await expect(mascot.locator('svg')).toHaveCount(1)
})

test('the frog can replace the drop on the home screen', async ({ page }) => {
  await openApp(page)
  const mascot = page.getByTestId('mascot')
  await expect(mascot).toHaveAttribute('data-kind', 'drop')

  await page.goto('/#/settings')
  const choice = page.getByRole('group', { name: 'Mascotte' })
  await expect(choice.getByRole('radio', { name: 'Perle' })).toBeChecked()
  await choice.getByText('Rainette').click()
  await expect(choice.getByRole('radio', { name: 'Rainette' })).toBeChecked()

  await page.goto('/#/')
  await expect(mascot).toHaveAttribute('data-kind', 'frog')
  // Kept after a restart.
  await page.reload()
  await expect(mascot).toHaveAttribute('data-kind', 'frog')
})
