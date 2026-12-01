import { test, expect, request as playwrightRequest, type Page } from '@playwright/test'
import { STORAGE_STATE, csrfHeader } from './helpers'

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'
const RUN = Date.now()
const PLATFORM_EMAIL = 'platform@example.com'
const OPERATOR_NAME = 'E2E Platform Operator'
const TEAM = { name: 'E2E Test Team', slug: 'e2e-test-team' }
const POSITION = `Platform Curated ${RUN}`

test.use({ storageState: { cookies: [], origins: [] } })

async function signIn(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('tb.pref.passkey-prompt-dismissed', 'true'))
  const requested = await page.request.post('/api/auth/magic-link/request', { data: { email } })
  expect(requested.status()).toBe(202)
  const tokenResponse = await page.request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, { params: { email } })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()
  await page.goto(`/auth/verify?token=${token}`)
}

test('a Platform Admin enters a team, writes in it, and leaves without ever joining it', async ({ page }) => {
  await signIn(page, PLATFORM_EMAIL)
  await expect(page).toHaveURL(/\/admin\/teams/, { timeout: 15_000 })
  await expect(page.getByRole('heading', { name: 'Teams' })).toBeVisible()

  const teamRow = page.getByRole('listitem').filter({ hasText: TEAM.name })
  await expect(teamRow).toBeVisible()
  await teamRow.getByRole('button', { name: 'Enter' }).click()

  await expect(page).toHaveURL(new RegExp(`/t/${TEAM.slug}`), { timeout: 15_000 })
  await expect(page.getByRole('status', { name: 'Acting as the platform' })).toContainText(TEAM.name)

  await page.goto(`/t/${TEAM.slug}/team/settings/positions`)
  await page.getByLabel('New position label').fill(POSITION)
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText(POSITION, { exact: true })).toBeVisible({ timeout: 15_000 })

  await page.goto(`/t/${TEAM.slug}/team`)
  await expect(page.getByRole('link', { name: 'E2E Tester' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('link', { name: OPERATOR_NAME })).toHaveCount(0)

  await page.goto(`/t/${TEAM.slug}/team/settings/access`)
  await expect(page.getByRole('heading', { name: 'Platform access' })).toBeVisible({ timeout: 15_000 })
  const platformAccess = page.locator('section').filter({ hasText: 'When the people who run TeamBalance worked' })
  await expect(platformAccess).toBeVisible({ timeout: 15_000 })
  const platformRecords = platformAccess.locator('details').filter({ hasText: /The TeamBalance owner worked here/ }).first()
  await expect(platformRecords).not.toHaveAttribute('open')
  await platformAccess.getByText(/The TeamBalance owner worked here/).click()
  await expect(platformRecords).toHaveAttribute('open')
  await expect(platformAccess.getByText('The TeamBalance owner worked in your team').first()).toBeVisible()
  await expect(platformAccess.getByText(OPERATOR_NAME)).toHaveCount(0)

  await page.getByRole('button', { name: 'Exit' }).click()
  await expect(page).toHaveURL(/\/admin\/teams/, { timeout: 15_000 })
  await expect(page.getByRole('status', { name: 'Acting as the platform' })).toHaveCount(0)

  const teamAdmin = await playwrightRequest.newContext({ baseURL: 'http://localhost:5173', storageState: STORAGE_STATE })
  const positions = await teamAdmin.get('/api/positions')
  expect(positions.ok()).toBeTruthy()
  const curated: { id: string; label: string }[] = (await positions.json()).positions
  expect(curated.map((p) => p.label)).toContain(POSITION)

  const members = await teamAdmin.get('/api/members')
  expect(members.ok()).toBeTruthy()
  const names = (await members.json()).members.map((m: { displayName: string }) => m.displayName)
  expect(names).not.toContain(OPERATOR_NAME)

  const created = curated.find((p) => p.label === POSITION)!
  expect((await teamAdmin.delete(`/api/positions/${created.id}`, { headers: await csrfHeader(teamAdmin) })).status()).toBe(204)
  await teamAdmin.dispose()
})
