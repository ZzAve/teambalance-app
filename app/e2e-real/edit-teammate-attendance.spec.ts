import { test, expect } from '@playwright/test'
import { csrfHeader } from './helpers'

const EVENT_ID = 'e2e00000-0000-0000-0000-000000000004'
const TEAMMATE_ID = 'e2e00000-0000-0000-0000-000000000006'

test("a member changes a teammate's attendance from the detail page, and it persists", async ({ page }) => {
  const seeded = await page.request.put(`/api/events/${EVENT_ID}/attendances/${TEAMMATE_ID}`, {
    data: { state: 'ATTENDING' },
    headers: await csrfHeader(page.context()),
  })
  expect(seeded.ok()).toBeTruthy()

  await page.goto('/')
  await page.getByText('E2E Training').first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'E2E Training' })).toBeVisible()
  await page.getByRole('button', { name: /^E2E Teammate — / }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText('E2E Teammate')).toBeVisible()
  await expect(sheet.getByText(/you are answering for them/)).toBeVisible()

  await sheet.getByRole('button', { name: "Can't", exact: true }).click()

  await page.reload()
  await expect(page.getByText('E2E Teammate', { exact: true })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('set by E2E Tester')).toBeVisible()
})
