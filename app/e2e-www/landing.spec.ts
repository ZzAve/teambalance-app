import { expect, test } from '@playwright/test'

const MAGIC_LINK = '**/api/auth/magic-link/request'

test('nl page: the two buttons collapse the attendance and money messages, keep the rest, and can be undone', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Je groepsapp, zonder ‘wie komt er?’')
  const noHorizontalScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(await noHorizontalScroll()).toBe(true)

  // A collapsed message has an empty box (opacity alone would still count as visible).
  const attend = page.locator('.msg[data-k="attend"]')
  const pay = page.locator('.msg[data-k="pay"]')
  const keep = page.locator('.msg[data-k="keep"]')
  const scene = page.locator('#scene')
  await expect(attend.last()).toBeVisible()
  await expect(scene.locator('#sheetTitle')).toContainText('43 van 47')

  await scene.getByRole('button', { name: 'Ik ben erbij' }).click()
  await expect(attend.last()).toBeHidden()
  await expect(pay.last()).toBeVisible()
  await expect(scene.locator('#sheetTitle')).toContainText('18 van 47')
  await expect(scene.locator('[data-pin="attend"]')).toBeVisible()

  await scene.getByRole('button', { name: '€5 in de pot' }).click()
  await expect(pay.last()).toBeHidden()
  await expect(keep).toHaveCount(4)
  for (const msg of await keep.all()) await expect(msg).toBeVisible()
  await expect(scene.locator('#unread')).toHaveText('4 berichten, alleen het leuke')
  await expect(scene.locator('#sheetTitle')).toHaveText('Wat overblijft is het leuke.')

  await page.getByRole('button', { name: 'Toon de chat weer' }).click()
  await expect(page.locator('#status')).toBeFocused()
  await expect(attend.last()).toBeVisible()
  await expect(scene.locator('#unread')).toHaveText('47 nieuwe berichten')
  expect(await noHorizontalScroll()).toBe(true)
})

test('en page: language, headline, scene words', async ({ page }) => {
  await page.goto('/en/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your group chat, without ‘who’s coming?’')
  await page.locator('#scene').getByRole('button', { name: '€5 in the pot' }).click()
  await expect(page.locator('#sheetTitle')).toContainText('25 of 47')
  await expect(page.locator('#status')).toHaveText('You put in €5. The messages about money are gone.')
  await expect(page.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/en/privacy/')
})

test('sign-in form: empty submit shows an error and sends nothing', async ({ page }) => {
  let requests = 0
  await page.route(MAGIC_LINK, (route) => {
    requests++
    return route.fulfill({ status: 202 })
  })
  await page.goto('/')
  const form = page.locator('form[data-request]').first()
  await form.getByRole('button', { name: 'Stuur me een inloglink' }).click()
  await expect(form.locator('.form-msg')).toContainText('Vul je e-mailadres in')
  await expect(form.locator('input[type="email"]')).toHaveAttribute('aria-invalid', 'true')
  expect(requests).toBe(0)
})

test('sign-in form: a valid email posts the language and shows the confirmation', async ({ page }) => {
  let body: unknown
  await page.route(MAGIC_LINK, (route) => {
    body = route.request().postDataJSON()
    return route.fulfill({ status: 202, headers: { 'access-control-allow-origin': '*' } })
  })
  await page.goto('/')
  const form = page.locator('form[data-request]').first()
  await form.locator('input[type="email"]').fill('speler@example.com')
  await form.getByRole('button', { name: 'Stuur me een inloglink' }).click()
  await expect(form.locator('.form-msg')).toContainText('Check je mail')
  expect(body).toEqual({ email: 'speler@example.com', language: 'NL' })
})

test('sign-in form: a 429 shows the wait-a-minute text', async ({ page }) => {
  await page.route(MAGIC_LINK, (route) =>
    route.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*' } }),
  )
  await page.goto('/')
  const form = page.locator('form[data-request]').first()
  await form.locator('input[type="email"]').fill('speler@example.com')
  await form.getByRole('button', { name: 'Stuur me een inloglink' }).click()
  await expect(form.locator('.form-msg')).toContainText('Te vaak geprobeerd')
})

test('demo link points at the demo team', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Probeer het demoteam' }).first()).toHaveAttribute(
    'href',
    'https://demo.teambalance.nl/',
  )
})
