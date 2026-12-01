import { test, expect } from '@playwright/test'
import { STORAGE_STATE_LOGOUT } from './helpers'

test.describe('cold unauthenticated visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('is redirected to login before events render', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveURL('/login')
    await expect(page.getByRole('heading', { name: 'TeamBalance' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Events' })).toHaveCount(0)
  })
})

test.describe('logout', () => {
  test.use({ storageState: STORAGE_STATE_LOGOUT })

  test('returns to login and blocks protected routes', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Events' })).toBeVisible()

    await page.getByRole('link', { name: 'Profile' }).click()
    await expect(page).toHaveURL('/account')
    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page).toHaveURL('/login')
    await expect(page.getByRole('heading', { name: 'TeamBalance' })).toBeVisible()

    await page.goto('/')
    await expect(page).toHaveURL('/login')
    await expect(page.getByRole('heading', { name: 'Events' })).toHaveCount(0)
  })
})
