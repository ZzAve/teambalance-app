import { test, expect } from '@playwright/test'

const TEAM_SLUG = 'e2e-test-team'

test('admin configures an event type roster default and it persists', async ({ page }) => {
  await page.goto(`/t/${TEAM_SLUG}/team/settings/event-types`)
  await expect(page.getByRole('heading', { name: 'Event types' })).toBeVisible()

  await page.getByRole('button', { name: 'Actions for Training' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()

  const trackSwitch = page.getByRole('switch', { name: 'Track roster' })
  if ((await trackSwitch.getAttribute('aria-checked')) !== 'true') {
    await trackSwitch.click()
  }
  await expect(trackSwitch).toHaveAttribute('aria-checked', 'true')

  await page.getByLabel(/People needed in total/).fill('99')
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  await expect(page.getByText('99 total')).toBeVisible({ timeout: 10_000 })

  await page.reload()
  await expect(page.getByText('99 total')).toBeVisible({ timeout: 10_000 })

  await page.getByRole('button', { name: 'Actions for Training' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await page.getByRole('switch', { name: 'Track roster' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('No roster').first()).toBeVisible({ timeout: 10_000 })
})
