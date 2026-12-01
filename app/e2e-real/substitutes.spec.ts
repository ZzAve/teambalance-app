import { test, expect } from '@playwright/test'
import { csrfHeader } from './helpers'

const name = `Sub ${Date.now()}`

test.afterEach(async ({ page }) => {
  const res = await page.request.get('/api/substitutes')
  const { substitutes } = (await res.json()) as { substitutes: { id: string; name: string }[] }
  const created = substitutes.find((s) => s.name === name)
  if (created) expect((await page.request.delete(`/api/substitutes/${created.id}`, { headers: await csrfHeader(page.context()) })).status()).toBe(204)
})

test('a member calls in a new substitute, confirms them, and takes them off again', async ({ page }) => {

  await page.goto('/')
  await page.getByText('E2E Training').first().click()
  const block = page.getByRole('region', { name: 'Substitutes' })

  await block.getByRole('button', { name: 'Call in substitutes' }).click()
  const picker = page.getByRole('dialog', { name: 'Call in substitutes' })
  await picker.getByRole('button', { name: /New substitute/ }).click()
  await picker.getByLabel('Name', { exact: true }).fill(name)
  await picker.getByRole('button', { name: 'Add as Maybe' }).click()
  await expect(picker.getByRole('group', { name }).getByRole('button', { name: 'Maybe' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await picker.getByRole('button', { name: 'Done' }).click()

  await block.getByRole('group', { name }).getByRole('button', { name: 'Going' }).click()

  await page.reload()
  await expect(page.getByRole('button', { name: new RegExp(`^${name}, substitute — Going`) })).toBeVisible({
    timeout: 10_000,
  })
  await expect(block.getByRole('group', { name }).getByText('Unassigned · set by E2E Tester')).toBeVisible()

  await block.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await page.getByRole('dialog', { name }).getByRole('button', { name: 'Take off this event' }).click()
  await page.reload()
  await expect(block).toBeVisible({ timeout: 10_000 })
  await expect(block.getByRole('group', { name })).toHaveCount(0)
})
