import { test, expect } from '@playwright/test'

test.use({ storageState: { cookies: [], origins: [] } })

test('demo guest login: /demo -> Sanne -> answer Going -> the answer persists', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByRole('button', { name: 'Play as Sanne (player)' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Profile' })).toHaveCount(0)
  await page.goto('/demo-top-up')
  await expect(page.getByRole('link', { name: 'Profile' })).toHaveCount(0)
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Play as Sanne (player)' }).click()

  await expect(page).toHaveURL(/\/t\/de-smashers/, { timeout: 10_000 })
  await expect(page.getByRole('heading', { name: 'Events' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()

  await page.getByRole('link', { name: 'Training' }).first().click()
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

  await page.goto('/t/de-smashers/money')
  await expect(page.getByText('87.00')).toBeVisible()

  await expect(page.getByRole('complementary', { name: 'Demo' })).toContainText('data is wiped every hour')
  await page.getByRole('button', { name: 'Switch role' }).click()
  await expect(page).toHaveURL(/\/demo$/, { timeout: 10_000 })
  await expect(page.getByRole('button', { name: 'Play as Kees (coach)' })).toBeVisible()
  await page.goto('/t/de-smashers/events')
  await expect(page).toHaveURL(/\/demo$/, { timeout: 10_000 })
  await page.goto('/login')
  await expect(page).toHaveURL(/\/demo$/, { timeout: 10_000 })
})

test('demo reset: after an hour the next guest login finds the answer gone', async ({ page, request }) => {
  const backend = process.env.BACKEND_URL ?? 'http://localhost:8080'
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Play as Sanne (player)' }).click()
  await expect(page).toHaveURL(/\/t\/de-smashers/, { timeout: 10_000 })
  await page.getByRole('link', { name: 'Training' }).first().click()
  const response = page.getByRole('group', { name: 'Your response' })
  const going = response.getByRole('button', { name: 'Going', exact: true })
  await going.click()
  await expect(going).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Switch role' }).click()
  await expect(page).toHaveURL(/\/demo$/, { timeout: 10_000 })

  try {
    expect((await request.get(`${backend}/internal/e2e/clock/advance?hours=2`)).status()).toBe(204)
    await page.getByRole('button', { name: 'Play as Sanne (player)' }).click()
    await expect(page).toHaveURL(/\/t\/de-smashers/, { timeout: 15_000 })
    await page.getByRole('link', { name: 'Training' }).first().click()
    await expect(going).toBeVisible()
    await expect(going).toHaveAttribute('aria-pressed', 'false')
    await expect(response.getByRole('button', { name: 'Maybe', exact: true })).toHaveAttribute('aria-pressed', 'false')
  } finally {
    await request.get(`${backend}/internal/e2e/clock/back`)
  }
})
