#!/usr/bin/env node
// Records the landing-page clips in www/clips/ (attend, substitute, pot-topup; Dutch and English) from
// the running app, with Playwright from app/node_modules. Run by hand after a visible app change and
// commit the files, like www/make-og.mjs. Needs the stack of app/scripts/capture-pwa-screenshots.mjs:
//   ./gradlew :api:bootRun --args='--spring.profiles.active=dev,e2e'   # demo team + token endpoint
//   cd app && VITE_API_URL= npx vite build && npx vite preview --port 5173 --strictPort
//   node www/record-clips.mjs [attend|substitute|pot-topup ...]
// The team's data is renamed per language before each language's takes, so run it on a throwaway DB.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { chromium, request: playwrightRequest } = createRequire(join(here, '../app/package.json'))('@playwright/test')
const APP_URL = process.env.APP_URL ?? 'http://localhost:5173'
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'
const TEAM = 'setpoint-vt'
const ADMIN = 'jan@example.com'
// 360x779 CSS px at 1.5x is the 540x1168 the landing page's <video> boxes are sized for.
const VIEWPORT = { width: 360, height: 779 }
const SCALE = 1.5
const SIZE = { width: 540, height: 1168 }

const ui = Object.fromEntries(
  ['en', 'nl'].map((lang) => [lang, JSON.parse(readFileSync(join(here, `../app/src/shared/i18n/locales/${lang}.json`), 'utf8'))]),
)

// The team's own data, in the page's language.
const DATA = {
  en: {
    positions: ['Libero', 'Middle blocker', 'Outside hitter', 'Setter'],
    types: { Training: 'Training', Match: 'Match' },
    away: 'Away at VC De Zwaluwen',
  },
  nl: {
    positions: ['Libero', 'Midden', 'Passer-loper', 'Spelverdeler'],
    types: { Training: 'Training', Match: 'Wedstrijd' },
    away: 'Uit bij VC De Zwaluwen',
  },
}
// Index into DATA.positions per demo member; Noor and Bram are substitutes.
const MEMBERS = {
  'lisa@example.com': 0,
  'daan@example.com': 1,
  'sophie@example.com': 1,
  'emma@example.com': 2,
  'tom@example.com': 2,
  'jan@example.com': 3,
}
const SUBSTITUTES = [
  ['Noor', 0],
  ['Bram', 1],
]

const inDays = (days, hour, minute = 0) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  date.setHours(hour, minute, 0, 0)
  return date
}

const ok = async (response, what) => {
  if (!response.ok()) throw new Error(`${what} failed: ${response.status()} ${await response.text()}`)
  return response.status() === 204 ? null : response.json().catch(() => null)
}

async function signedIn(email) {
  const request = await playwrightRequest.newContext({ baseURL: APP_URL })
  await ok(await request.post('/api/auth/magic-link/request', { data: { email } }), `magic link for ${email}`)
  const { token } = await ok(await request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, { params: { email } }), `token for ${email}`)
  await ok(await request.post('/api/auth/magic-link/verify', { data: { token } }), `verify ${email}`)
  const xsrf = async () => ({ 'X-XSRF-TOKEN': (await request.storageState()).cookies.find((c) => c.name === 'XSRF-TOKEN')?.value ?? '' })
  const call = async (method, url, data) => ok(await request.fetch(url, { method, data, headers: await xsrf() }), `${method} ${url}`)
  const me = await call('GET', '/api/auth/me')
  return { request, call, memberId: me.memberId }
}

async function seed(lang, admin, members) {
  const data = DATA[lang]
  const { positions: existing } = await admin.call('GET', '/api/positions')
  const positions = []
  for (const [i, label] of data.positions.entries()) {
    positions.push(existing[i] ? await admin.call('PUT', `/api/positions/${existing[i].id}`, { label }) : await admin.call('POST', '/api/positions', { label }))
  }

  const { members: roster } = await admin.call('GET', '/api/members')
  for (const member of roster) {
    const index = MEMBERS[`${member.displayName.split(' ')[0].toLowerCase()}@example.com`]
    if (index === undefined) continue
    await admin.call('PUT', `/api/members/${member.userId}`, { displayName: member.displayName, role: member.role, positionId: positions[index].id, shirtNumber: member.shirtNumber ?? null })
  }

  const { substitutes } = await admin.call('GET', '/api/substitutes')
  for (const [name, index] of SUBSTITUTES) {
    const found = substitutes.find((s) => s.name === name)
    if (found) await admin.call('PUT', `/api/substitutes/${found.id}`, { name, positionId: positions[index].id })
    else await admin.call('POST', '/api/substitutes', { name, positionId: positions[index].id })
  }

  const { eventTypes } = await admin.call('GET', '/api/event-types')
  const type = async (key, rosterDefault) => {
    const found = eventTypes.find((t) => Object.values(DATA).some((d) => d.types[key] === t.name))
    const body = { name: data.types[key], color: found?.color ?? null, rosterDefault }
    return found ? admin.call('PUT', `/api/event-types/${found.id}`, body) : admin.call('POST', '/api/event-types', body)
  }
  const training = await type('Training', { trackRoster: true, totalTarget: 5, positionTargets: [] })
  const match = await type('Match', {
    trackRoster: true,
    totalTarget: null,
    positionTargets: positions.map((p, i) => ({ positionId: p.id, count: i === 0 || i === 3 ? 1 : 2 })),
  })

  const { events } = await admin.call('GET', '/api/events?include-past=false')
  for (const event of events) await admin.call('DELETE', `/api/events/${event.id}`)
  const create = (typeId, title, start, location) =>
    admin.call('POST', '/api/events', { eventTypeId: typeId, title, startTime: start.toISOString(), endTime: new Date(start.getTime() + 2 * 3_600_000).toISOString(), location })
  const next = await create(training.id, data.types.Training, inDays(6, 20, 30), 'Sporthal Galgenwaard')
  const away = await create(match.id, data.away, inDays(7 + ((6 - inDays(7, 0).getDay() + 7) % 7), 14), 'Sporthal De Zwaluw, Utrecht')
  await create(training.id, data.types.Training, inDays(13, 20, 30), 'Sporthal Galgenwaard')

  // Next training: four going, Sophie can't, Jan (the viewer) has not answered. Away match: everyone but Lisa, so no libero.
  const answers = {
    [next.id]: { lisa: 'ATTENDING', daan: 'ATTENDING', emma: 'ATTENDING', tom: 'ATTENDING', sophie: 'ABSENT' },
    [away.id]: { lisa: 'ABSENT', daan: 'ATTENDING', sophie: 'ATTENDING', emma: 'ATTENDING', tom: 'ATTENDING', jan: 'ATTENDING' },
  }
  for (const [eventId, byName] of Object.entries(answers)) {
    for (const [name, state] of Object.entries(byName)) {
      const member = members[`${name}@example.com`]
      await member.call('PUT', `/api/events/${eventId}/attendances/${member.memberId}`, { state })
    }
  }
  return { next, away }
}

async function connectBunq(admin) {
  const status = await admin.call('GET', '/api/team/money-pool/connection')
  if (!status.accountPicked) {
    const { url } = await admin.call('POST', '/api/team/money-pool/connection')
    const browser = await chromium.launch()
    const context = await browser.newContext({ storageState: await admin.request.storageState() })
    const page = await context.newPage()
    await page.goto(url)
    await page.getByRole('button', { name: 'Approve' }).click()
    await page.waitForURL(/bunq=connected/, { timeout: 20_000 }).catch(() => {})
    await browser.close()
    const { accounts } = await admin.call('GET', '/api/team/money-pool/connection/account')
    await admin.call('PUT', '/api/team/money-pool/connection/account', { accountId: accounts.find((a) => a.name === 'Teamkas').id })
  }
  await admin.call('PUT', '/api/team/money-pool/settings', { enabled: true, beerPrice: 270, bunqMeLink: 'https://bunq.me/setpointvt' })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Scrolls `locator` to `top` px below the viewport top, smoothly, so the clip shows the move.
async function scrollTo(page, locator, top) {
  await locator.evaluate((el, top) => window.scrollBy({ top: el.getBoundingClientRect().top - top, behavior: 'smooth' }), top)
  await sleep(700)
}

const TAKES = {
  async attend(page, t) {
    await page.goto(`${APP_URL}/t/${TEAM}`)
    const hero = page.locator('section, article').filter({ has: page.getByRole('button', { name: t.attendance.word.ATTENDING }) }).first()
    await hero.waitFor()
    return async () => {
      await sleep(1200)
      await hero.getByRole('button', { name: t.attendance.word.ATTENDING }).click()
      await sleep(1300)
      await hero.getByRole('button', { name: new RegExp(t.roster.lineup, 'i') }).first().click()
      await sleep(600)
      await scrollTo(page, hero, 56)
      await sleep(2200)
    }
  },
  async substitute(page, t, { away }) {
    await page.goto(`${APP_URL}/t/${TEAM}`)
    const card = page.locator('.card-enter').filter({ has: page.locator(`a[href$="/events/${away.id}"]`) })
    await card.waitFor()
    await card.getByRole('button', { name: new RegExp(t.roster.lineup, 'i') }).first().click()
    await sleep(400)
    await card.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 64 }))
    await sleep(800)
    return async () => {
      await sleep(1000)
      await card.getByRole('button', { name: t.lineup.callIn }).click()
      const sheet = page.getByRole('dialog')
      const noor = sheet.getByRole('group').filter({ hasText: 'Noor' }).or(sheet.locator('li').filter({ hasText: 'Noor' })).first()
      await noor.getByRole('button', { name: t.attendance.word.ATTENDING }).or(noor.getByRole('radio', { name: t.attendance.word.ATTENDING })).first().click({ delay: 120 })
      await sleep(1200)
      await sheet.getByRole('button', { name: t.substitutes.done, exact: true }).click()
      await sheet.waitFor({ state: 'hidden' })
      await sleep(2400)
    }
  },
  async 'pot-topup'(page, t) {
    // Paying leaves for the team's bunq.me page; leaving the link request unanswered keeps the clip on Opening….
    await page.route('**/api/team/money-pool/top-up-link**', () => {})
    await page.goto(`${APP_URL}/t/${TEAM}/money`)
    const topUp = page.getByRole('button', { name: t.topUp.button, exact: true })
    await topUp.waitFor()
    await page.waitForLoadState('networkidle')
    return async () => {
      await sleep(1500)
      await topUp.click()
      const sheet = page.getByRole('dialog')
      await sleep(900)
      // A preset starts the payment by itself; Pay then reads Opening….
      await sheet.getByRole('button', { name: '€20' }).click()
      await sleep(2200)
    }
  },
}

async function record(browser, admin, lang, name, ctx) {
  const t = ui[lang]
  const dir = mkdtempSync(join(tmpdir(), 'tb-clip-'))
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    isMobile: true,
    hasTouch: true,
    locale: lang === 'nl' ? 'nl-NL' : 'en-GB',
    colorScheme: 'light',
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
    storageState: await admin.request.storageState(),
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  // The add-a-passkey prompt (ADR-0045) is offered to every account without one; not part of the clips.
  await page.addLocatorHandler(page.getByRole('button', { name: t.passkeyPrompt.notNow }), (b) => b.click())
  const run = await TAKES[name](page, t, ctx)
  await page.waitForLoadState('networkidle')
  await sleep(500)

  // Chrome's screencast, not Playwright's recordVideo: that one records CSS pixels, so a 1.5x page comes out blurred.
  const cdp = await context.newCDPSession(page)
  const frames = []
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(5, '0')}.png`)
    writeFileSync(file, Buffer.from(data, 'base64'))
    frames.push({ file, at: metadata.timestamp })
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
  await run()
  const end = Date.now() / 1000
  await cdp.send('Page.stopScreencast')
  await context.close()

  // Chrome sends a frame only when the page changes, so each frame lasts until the next one.
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.at ?? end) - f.at).toFixed(3)}`)
  writeFileSync(join(dir, 'frames.txt'), `${list.join('\n')}\nfile '${frames.at(-1).file}'\n`)
  encode(join(dir, 'frames.txt'), join(here, 'clips', `${name}.${lang}`))
  rmSync(dir, { recursive: true })
}

function encode(list, out) {
  const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${SIZE.width}:${SIZE.height},format=yuv420p`, ...args], { stdio: 'inherit' })
  ff('-r', '25', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '26', '-preset', 'slow', '-movflags', '+faststart', `${out}.mp4`)
  ff('-r', '25', '-c:v', 'libvpx-vp9', '-crf', '38', '-b:v', '0', '-row-mt', '1', `${out}.webm`)
  // The poster is the first frame. Homebrew's ffmpeg has no WebP encoder, so cwebp (brew install webp) writes it.
  ff('-frames:v', '1', `${out}.png`)
  execFileSync('cwebp', ['-quiet', '-q', '80', `${out}.png`, '-o', `${out}.webp`])
  rmSync(`${out}.png`)
  console.log(`wrote ${out}.{mp4,webm,webp}`)
}

const only = process.argv.slice(2)
const names = only.length ? only : Object.keys(TAKES)
const members = Object.fromEntries(await Promise.all(Object.keys(MEMBERS).map(async (email) => [email, await signedIn(email)])))
const admin = members[ADMIN]
await connectBunq(admin)
const browser = await chromium.launch()
try {
  for (const lang of ['en', 'nl']) {
    const ctx = await seed(lang, admin, members)
    for (const name of names) await record(browser, admin, lang, name, ctx)
  }
} finally {
  await browser.close()
  await Promise.all(Object.values(members).map((m) => m.request.dispose()))
}
