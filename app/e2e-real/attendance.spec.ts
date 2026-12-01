import { test, expect } from '@playwright/test'

test('change attendance: toggle a response and it persists across a reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Events' })).toBeVisible()

  await page.getByText('E2E Training').first().click()
  const response = page.getByRole('group', { name: 'Your response' })
  const going = response.getByRole('button', { name: 'Going', exact: true })
  const maybe = response.getByRole('button', { name: 'Maybe', exact: true })
  await expect(going).toBeVisible()

  const goingIsActive = (await going.getAttribute('aria-pressed')) === 'true'
  const target = goingIsActive ? maybe : going
  const targetName = goingIsActive ? 'Maybe' : 'Going'
  await target.click()
  await expect(target).toHaveAttribute('aria-pressed', 'true')

  await page.reload()
  await expect(
    page.getByRole('group', { name: 'Your response' }).getByRole('button', { name: targetName, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
})
