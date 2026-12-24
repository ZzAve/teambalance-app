import { test, expect, request as playwrightRequest, type APIRequestContext, type Page } from '@playwright/test'
import { STORAGE_STATE, csrfHeader, postAsSharedAdmin } from './helpers'

// Real e2e: a Member Claim Link hands an Accountless Member, with its history, to an Account (ADR-0051).
//
// Seam uniquely covered: a join path that gives existing team data to an Account, through a page that reads the
// Member without a session, and a magic link opened in another browser context.
//
// Both tests make their own Members and event and remove them again: other specs read the seeded event's lineup.
// Member names and emails are unique per run.

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'
const BASE_URL = 'http://localhost:5173'
const RUN = Date.now()

test.use({ storageState: { cookies: [], origins: [] } })

let admin: APIRequestContext
let cleanUp: string[] = []

test.beforeEach(async () => {
  admin = await playwrightRequest.newContext({ baseURL: BASE_URL, storageState: STORAGE_STATE })
})

test.afterEach(async () => {
  for (const url of cleanUp) {
    const removed = await admin.delete(url, { headers: await csrfHeader(admin) })
    expect(removed.ok()).toBeTruthy()
  }
  cleanUp = []
  await admin.dispose()
})

// Onboarding requires a Position once the Team has any, and other specs add some in parallel. A spec that saves
// onboarding gives its Member a Position of its own, so the form is complete either way.
async function addPosition(label: string) {
  const added = await postAsSharedAdmin(admin, '/api/positions', { data: { label } })
  expect(added.status()).toBe(201)
  return (await added.json()).id as string
}

async function addMemberWithClaimLink(name: string, positionId?: string) {
  const added = await postAsSharedAdmin(admin, '/api/members', { data: { displayName: name, positionId } })
  expect(added.status()).toBe(201)
  const { userId: memberId } = await added.json()
  cleanUp.push(`/api/members/${memberId}`)
  const link = await postAsSharedAdmin(admin, `/api/members/${memberId}/claim-link`)
  expect(link.status()).toBe(201)
  const { token } = await link.json()
  return { memberId: memberId as string, claimToken: token as string }
}

// Signs in through the form already on screen and opens the mailed link in `target`.
async function signInByMail(page: Page, target: Page, request: APIRequestContext, email: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  const response = await request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, { params: { email } })
  expect(response.ok()).toBeTruthy()
  const { token } = await response.json()
  await target.goto(`/auth/verify?token=${token}`)
}

test('claiming a Member hands over its history', async ({ page, request, browser }) => {
  const name = `Claim ${RUN}`
  const positionId = await addPosition(`Claim position ${RUN}`)
  const { memberId, claimToken } = await addMemberWithClaimLink(name, positionId)
  // After the Member that holds it.
  cleanUp.push(`/api/positions/${positionId}`)
  const types = await admin.get('/api/event-types')
  const eventTypeId = (await types.json()).eventTypes[0].id
  const created = await postAsSharedAdmin(admin, '/api/events', {
    data: { eventTypeId, title: name, startTime: '2050-07-01T18:00:00Z', endTime: '2050-07-01T20:00:00Z' },
  })
  expect(created.status()).toBe(201)
  const { id: eventId } = await created.json()
  cleanUp.unshift(`/api/events/${eventId}`)
  const attending = await admin.put(`/api/events/${eventId}/attendances/${memberId}`, {
    data: { state: 'ATTENDING' },
    headers: await csrfHeader(admin),
  })
  expect(attending.ok()).toBeTruthy()

  await page.goto(`/invite/${claimToken}`)
  await expect(page.getByRole('heading', { name: `Join E2E Test Team as ${name}` })).toBeVisible()

  const mailApp = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const mailPage = await mailApp.newPage()
  await signInByMail(page, mailPage, request, `claimer-${RUN}@example.com`)

  // Onboarding starts from the values the Admin set.
  await expect(mailPage).toHaveURL(/\/get-started\/?$/, { timeout: 10_000 })
  await expect(mailPage.getByLabel('Display name')).toHaveValue(name)
  await mailPage.getByRole('button', { name: 'Save' }).click()
  await expect(mailPage.getByRole('heading', { name: 'Events' })).toBeVisible({ timeout: 10_000 })

  // "Your response" is the signed-in person's own answer: the one the Admin set for the Member.
  await mailPage.goto(`/t/e2e-test-team/events/${eventId}`)
  await expect(
    mailPage.getByRole('group', { name: 'Your response' }).getByRole('button', { name: 'Going', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
  await expect(mailPage.getByRole('button', { name: new RegExp(`^${name} \\(you\\) — `) })).toBeVisible()

  await mailPage.goto('/t/e2e-test-team/team')
  await expect(mailPage.getByRole('link', { name, exact: true })).toBeVisible()
  await expect(mailPage.getByRole('link', { name: new RegExp(`${name}, no account`) })).toHaveCount(0)

  await mailApp.close()
})

test('a signed-in Account takes the Member only after confirming', async ({ page, request }) => {
  const name = `Confirm ${RUN}`
  const { claimToken } = await addMemberWithClaimLink(name)

  // An Account without a Team.
  await page.goto('/login')
  await signInByMail(page, page, request, `confirmer-${RUN}@example.com`)
  await expect(page).toHaveURL(/\/onboarding/, { timeout: 10_000 })

  await page.goto(`/invite/${claimToken}`)
  const confirm = page.getByRole('button', { name: `Join as ${name}` })
  await expect(confirm).toBeVisible()
  // Nothing was applied by opening the page: the link is still live after a reload.
  await page.reload()
  await confirm.click()

  await expect(page).toHaveURL(/\/get-started\/?$/, { timeout: 10_000 })
  await expect(page.getByLabel('Display name')).toHaveValue(name)
})
