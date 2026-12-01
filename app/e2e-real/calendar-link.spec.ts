import { test, expect } from '@playwright/test'

const LABEL = 'E2E phone'

test('calendar link: generate one, the feed serves it without a session, delete it and it stops', async ({
  page,
  context,
  playwright,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Events' })).toBeVisible()
  await page.getByRole('link', { name: 'Calendar links' }).click()
  await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible()

  const generate = page.getByRole('button', { name: 'Generate link' })
  await expect(generate).toBeVisible()
  const ourLinks = page.getByRole('listitem', { name: LABEL })

  const deleteLink = async () => {
    await ourLinks.first().getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('button', { name: 'Delete link' }).click()
  }

  for (let leftover = await ourLinks.count(); leftover > 0; leftover--) {
    await deleteLink()
    await expect(ourLinks).toHaveCount(leftover - 1)
  }

  await page.getByLabel('Label (optional)').fill(LABEL)
  await generate.click()
  await expect(ourLinks).toHaveCount(1)

  await ourLinks.getByRole('button', { name: 'Copy link' }).click()
  await expect(ourLinks.getByRole('button', { name: 'Copied!' })).toBeVisible()
  const feedUrl = await page.evaluate(() => navigator.clipboard.readText())
  expect(feedUrl).toMatch(/^https?:\/\/.+\/api\/calendar\/.+\.ics$/)

  const anonymous = await playwright.request.newContext()
  try {
    const feed = await anonymous.get(feedUrl)
    expect(feed.status()).toBe(200)
    expect(feed.headers()['content-type']).toContain('text/calendar')
    const body = await feed.text()
    expect(body).toContain('BEGIN:VCALENDAR')
    expect(body).toMatch(/^SUMMARY:.*E2E Training/m)

    await deleteLink()
    await expect(ourLinks).toHaveCount(0)
    expect((await anonymous.get(feedUrl)).status()).toBe(404)
  } finally {
    await anonymous.dispose()
  }
})
