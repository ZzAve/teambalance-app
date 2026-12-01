import { test, expect, request as playwrightRequest } from '@playwright/test'
import { STORAGE_STATE, postAsSharedAdmin } from './helpers'

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'
const BASE_URL = 'http://localhost:5173'
const RUN_ID = Date.now()
const NEWBIE_EMAIL = `newbie-${RUN_ID}@example.com`
const NEWBIE_NAME = `Newbie ${RUN_ID}`

test.use({ storageState: { cookies: [], origins: [] } })

test('an invited user is routed through /get-started and lands on events once onboarded', async ({ page }) => {
  const admin = await playwrightRequest.newContext({ baseURL: BASE_URL, storageState: STORAGE_STATE })
  const positionRes = await postAsSharedAdmin(admin, '/api/positions', { data: { label: 'Setter' } })
  expect([201, 409]).toContain(positionRes.status())
  const inviteRes = await postAsSharedAdmin(admin, '/api/invitations')
  expect(inviteRes.status()).toBe(201)
  const { token: inviteToken } = await inviteRes.json()
  await admin.dispose()

  await page.goto(`/invite/${inviteToken}`)
  await page.getByLabel('Email').fill(NEWBIE_EMAIL)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  const tokenResponse = await page.request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, {
    params: { email: NEWBIE_EMAIL },
  })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()

  await page.goto(`/auth/verify?token=${token}`)
  await expect(page.getByRole('heading', { name: 'Welcome to TeamBalance' })).toBeVisible({ timeout: 10_000 })

  await page.getByLabel('Display name').fill(NEWBIE_NAME)
  await page.getByRole('combobox', { name: 'Position' }).click()
  await page.getByRole('option', { name: 'Setter' }).click()
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByRole('heading', { name: 'Events' })).toBeVisible({ timeout: 10_000 })

  const me = await page.request.get('/api/members/me')
  expect(me.ok()).toBeTruthy()
  const member = await me.json()
  expect(member.onboarded).toBe(true)
  expect(member.displayName).toBe(NEWBIE_NAME)
})
