import { test, expect } from '@playwright/test'

const RUN = Date.now()
const FOUNDER_EMAIL = `founder-${RUN}@example.com`
const TEAM_NAME = `E2E Founders ${RUN}`
const EXPECTED_SLUG = `e2e-founders-${RUN}`
const CREATION_CODE = 'E2E-CREATE-TEAM'
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'

test.use({ storageState: { cookies: [], origins: [] } })

test('create-team: a teamless founder enters code + name + slug and lands in the new team', async ({
  page,
  request,
}) => {
  await page.addInitScript(() => localStorage.setItem('tb.pref.passkey-prompt-dismissed', 'true'))

  await page.goto('/login')
  await page.getByLabel('Email').fill(FOUNDER_EMAIL)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  const tokenResponse = await request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, {
    params: { email: FOUNDER_EMAIL },
  })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()

  await page.goto(`/auth/verify?token=${token}`)
  await expect(page.getByRole('heading', { name: /Welcome to TeamBalance/ })).toBeVisible({ timeout: 10_000 })
  await page.getByRole('link', { name: 'I already have a code' }).click()
  await expect(page.getByRole('heading', { name: 'Create your team' })).toBeVisible()

  await page.getByLabel('Team name').fill(TEAM_NAME)
  await expect(page.getByLabel('Team address')).toHaveValue(EXPECTED_SLUG)
  await page.getByLabel('Creation code').fill(CREATION_CODE)

  await page.getByRole('button', { name: 'Create team' }).click()
  await expect(page).toHaveURL(new RegExp(`/t/${EXPECTED_SLUG}/team/?$`), { timeout: 20_000 })
  await expect(page.getByRole('heading', { name: 'Team' })).toBeVisible()
})
