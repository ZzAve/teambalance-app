import { act, initialState, noise, showOldWay, shown, statusText } from './landing-state.mjs'

const copy = JSON.parse(document.getElementById('copy').textContent)
const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k])

const scene = $('#scene')
const msgs = $$('.msg', scene)
const kinds = msgs.map((m) => m.dataset.k)
const perKind = {}
// --i staggers the collapse: one message after the other within its kind
msgs.forEach((m) => m.style.setProperty('--i', (perKind[m.dataset.k] = (perKind[m.dataset.k] ?? -1) + 1)))
const unread = $('#unread')
const noiseCount = $('#noise')
const title = $('#sheetTitle')
let state = initialState()
unread.n = shown(state, kinds)
noiseCount.n = noise(state, kinds)

// Counts el.n towards `to` one step at a time, so the numbers run down while the chat collapses.
const countTo = (el, to, text) => {
  clearInterval(el.timer)
  const show = () => (el.textContent = text(el.n))
  if (reduced.matches) {
    el.n = to
    return show()
  }
  el.timer = setInterval(() => {
    el.n += Math.sign(to - el.n)
    show()
    if (el.n === to) clearInterval(el.timer)
  }, 40)
}

const render = () => {
  const done = state.attend && state.pay
  for (const [k, label] of [['attend', 'actAttend'], ['pay', 'actPay']]) {
    scene.classList.toggle(`${k}-done`, state[k])
    $(`[data-pin="${k}"]`, scene).hidden = !state[k]
    const button = $(`[data-act="${k}"]`, scene)
    button.setAttribute('aria-pressed', String(state[k]))
    $('span', button).textContent = copy[state[k] ? `${label}Done` : label]
  }
  scene.classList.toggle('all-done', done)
  const left = shown(state, kinds)
  countTo(unread, left, (n) => fill(done && n === left ? copy.unreadDone : copy.unreadN, { n }))
  if (done) title.replaceChildren(copy.titleDone)
  else {
    title.replaceChildren(noiseCount, ` ${copy.sheetNoise}`)
    countTo(noiseCount, noise(state, kinds), (n) => fill(copy.countOf, { n, total: kinds.length }))
  }
  $('#sceneFoot').hidden = !done
  $('#status').textContent = statusText(state, copy)
}

$$('[data-act]', scene).forEach((btn) =>
  btn.addEventListener('click', () => {
    state = act(state, btn.dataset.act)
    render()
  }),
)
$('#bringBack').addEventListener('click', () => {
  state = showOldWay()
  render()
  $('#status').focus() // the button hides itself, so focus would otherwise fall back to the page
})

for (const fig of $$('[data-clip]')) {
  const video = $('video', fig)
  const toggle = $('.clip-toggle', fig)
  let paused = reduced.matches
  let visible = false
  fig.classList.add('pre') // CSS tilts the phone until .in; without this script it stays upright
  const sync = () => {
    if (visible && !paused) {
      // Blocked autoplay (e.g. iOS Low Power Mode): show Play, so one tap starts it.
      video.play().catch(() => {
        paused = true
        sync()
      })
    } else video.pause()
    toggle.textContent = paused ? copy.clipPlay : copy.clipPause
  }
  // A quarter of the clip is enough, so it also plays in a short landscape window.
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) fig.classList.add('in')
    sync()
  }, { threshold: 0.25 }).observe(video)
  toggle.addEventListener('click', () => {
    paused = !paused
    sync()
  })
  reduced.addEventListener('change', () => {
    if (reduced.matches) paused = true
    sync()
  })
  toggle.hidden = false
  sync()
}

const apiBase = document.querySelector('meta[name="api-base"]')?.content ?? 'https://api.teambalance.nl'
const language = document.documentElement.lang === 'en' ? 'EN' : 'NL'

$$('[data-request]').forEach((form) => {
  const input = $('input[type="email"]', form)
  const msg = $('.form-msg', form)
  const button = $('button[type="submit"]', form)
  const say = (kind, text) => {
    msg.className = `form-msg ${kind}`
    msg.textContent = text
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const email = input.value.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      say('err', email ? copy.formInvalid : copy.formEmpty)
      input.setAttribute('aria-invalid', 'true')
      input.focus()
      return
    }
    input.removeAttribute('aria-invalid')
    button.disabled = true
    say('', copy.formSending)
    try {
      const res = await fetch(`${apiBase}/api/auth/magic-link/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, language }),
        signal: AbortSignal.timeout(30000),
      })
      if (res.ok) say('ok', copy.formSent)
      else say('err', res.status === 429 ? copy.formRateLimited : copy.formFailed)
    } catch {
      say('err', copy.formUnsure)
    } finally {
      button.disabled = false
    }
  })
})
