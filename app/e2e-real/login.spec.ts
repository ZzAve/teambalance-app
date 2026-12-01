import { test, expect } from '@playwright/test'

const TEST_EMAIL = 'e2e@example.com'
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'

test.use({ storageState: { cookies: [], origins: [] } })

test('magic-link login: request → verify → lands on events', async ({ page, request }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'TeamBalance' })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.getByLabel('Email').fill(TEST_EMAIL)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  const tokenResponse = await request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, {
    params: { email: TEST_EMAIL },
  })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()

  await page.goto(`/auth/verify?token=${token}`)

  await expect(page.getByRole('heading', { name: 'Events' })).toBeVisible({ timeout: 10_000 })

  await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(5)
})
