import { test, expect } from '@playwright/test'

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'
const RUN = Date.now()
const TEAMLESS_EMAIL = `logout-teamless-${RUN}@example.com`

test.use({ storageState: { cookies: [], origins: [] } })

test('log out from a teamless session returns to login and ends the session', async ({ page, request }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(TEAMLESS_EMAIL)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  const tokenResponse = await request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, {
    params: { email: TEAMLESS_EMAIL },
  })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()

  await page.goto(`/auth/verify?token=${token}`)
  await expect(page.getByRole('heading', { name: /Welcome to TeamBalance/ })).toBeVisible({ timeout: 10_000 })

  await page.getByRole('link', { name: 'Profile' }).click()
  await expect(page).toHaveURL('/account')

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('heading', { name: 'TeamBalance' })).toBeVisible()

  const me = await page.request.get('/api/auth/me')
  expect(me.status()).toBe(401)
})
