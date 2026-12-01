import { test, expect, type BrowserContext, type Page } from '@playwright/test'

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'
const RUN = Date.now()
const PLATFORM_EMAIL = 'platform2@example.com'
const TEAM_NAME = `E2E Handover ${RUN}`
const TEAM_SLUG = `e2e-handover-${RUN}`
const RECIPIENT_EMAIL = `handover-recipient-${RUN}@example.com`
const BASE_URL = 'http://localhost:5173'

test.use({ storageState: { cookies: [], origins: [] } })

async function signIn(page: Page, email: string) {
  const requested = await page.request.post('/api/auth/magic-link/request', { data: { email } })
  expect(requested.status()).toBe(202)
  const tokenResponse = await page.request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, { params: { email } })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()
  await page.goto(`/auth/verify?token=${token}`)
}

async function authViaApi(context: BrowserContext, email: string) {
  const requested = await context.request.post('/api/auth/magic-link/request', { data: { email } })
  expect(requested.status()).toBe(202)
  const tokenResponse = await context.request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, {
    params: { email },
  })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()
  const verified = await context.request.post('/api/auth/magic-link/verify', { data: { token } })
  expect(verified.ok()).toBeTruthy()
}

test('a Platform Admin creates a memberless team, preps it, and hands it over as Admin by link', async ({
  page,
  browser,
}) => {
  await signIn(page, PLATFORM_EMAIL)
  await expect(page).toHaveURL(/\/admin\/teams/, { timeout: 15_000 })

  await page.getByLabel('Team name').fill(TEAM_NAME)
  await page.getByLabel('Team address').fill(TEAM_SLUG)
  await page.getByRole('button', { name: 'Create team' }).click()
  await expect(page.getByRole('status')).toContainText(TEAM_NAME, { timeout: 15_000 })

  const teamRow = page.getByRole('listitem').filter({ hasText: TEAM_NAME })
  await expect(teamRow).toBeVisible({ timeout: 15_000 })
  await teamRow.getByRole('button', { name: 'Enter' }).click()
  await expect(page).toHaveURL(new RegExp(`/t/${TEAM_SLUG}`), { timeout: 15_000 })

  await page.goto(`/t/${TEAM_SLUG}/team`)
  await expect(page.getByText('No members yet.')).toBeVisible({ timeout: 15_000 })

  await page.goto(`/t/${TEAM_SLUG}/team/settings/handover`)
  await page.getByRole('button', { name: 'Create admin handover link' }).click()
  const handoverUrl = await page.getByLabel('Admin handover link').inputValue()
  expect(handoverUrl).toContain('/invite/')

  const recipientContext = await browser.newContext({ baseURL: BASE_URL })
  try {
    await authViaApi(recipientContext, RECIPIENT_EMAIL)
    const recipient = await recipientContext.newPage()
    await recipient.goto(handoverUrl)

    await expect(async () => {
      const me = await recipientContext.request.get('/api/auth/me')
      expect(me.ok()).toBeTruthy()
      const body = await me.json()
      expect(body.role).toBe('ADMIN')
      expect(body.activeTeam?.slug).toBe(TEAM_SLUG)
    }).toPass({ timeout: 15_000 })

    const secondContext = await browser.newContext({ baseURL: BASE_URL })
    try {
      await authViaApi(secondContext, `handover-second-${RUN}@example.com`)
      const second = await secondContext.newPage()
      await second.goto(handoverUrl)
      await expect(second.getByText('Invite link invalid')).toBeVisible({ timeout: 15_000 })
      const me = await secondContext.request.get('/api/auth/me')
      const body = await me.json()
      expect((body.teams ?? []).some((t: { slug: string }) => t.slug === TEAM_SLUG)).toBe(false)
    } finally {
      await secondContext.close()
    }
  } finally {
    await recipientContext.close()
  }
})
