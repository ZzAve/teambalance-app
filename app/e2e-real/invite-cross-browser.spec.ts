import { test, expect, request as playwrightRequest } from '@playwright/test'
import { STORAGE_STATE, postAsSharedAdmin } from './helpers'

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'
const BASE_URL = 'http://localhost:5173'
const RUN = Date.now()
const JOINER_EMAIL = `cross-browser-joiner-${RUN}@example.com`

test.use({ storageState: { cookies: [], origins: [] } })

test('an invite survives the emailed link being opened in a different browser', async ({ page, request, browser }) => {
  const admin = await playwrightRequest.newContext({ baseURL: BASE_URL, storageState: STORAGE_STATE })
  const inviteRes = await postAsSharedAdmin(admin, '/api/invitations')
  expect(inviteRes.status()).toBe(201)
  const { token: inviteToken } = await inviteRes.json()
  await admin.dispose()

  await page.goto(`/invite/${inviteToken}`)
  await expect(page.getByRole('heading', { name: "You're invited" })).toBeVisible()
  await page.getByLabel('Email').fill(JOINER_EMAIL)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  const tokenResponse = await request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, {
    params: { email: JOINER_EMAIL },
  })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()

  const mailApp = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const mailPage = await mailApp.newPage()

  await mailPage.goto('/login')
  const carried = await mailPage.evaluate(() => localStorage.getItem('tb-pending-invite-token'))
  expect(carried).toBeNull()

  await mailPage.goto(`/auth/verify?token=${token}`)

  await expect(mailPage).toHaveURL(/\/get-started\/?$/, { timeout: 10_000 })
  await expect(mailPage).not.toHaveURL(/\/onboarding/)

  await mailApp.close()
})
