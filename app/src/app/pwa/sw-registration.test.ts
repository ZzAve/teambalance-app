import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { holdOpenForm } from '@shared/lib/open-forms'

// The two places a waiting worker is applied without a click: onNeedRefresh (hidden tab or fresh
// load) and the deferred apply on tab-hidden. Both must leave an open form alone.
const updateSW = vi.fn(() => Promise.resolve())
let options: { onNeedRefresh: () => void; onRegisteredSW: (url: string, reg: unknown) => void }
vi.mock('virtual:pwa-register', () => ({
  registerSW: (opts: typeof options) => {
    options = opts
    return updateSW
  },
}))

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

let onUpdatePrompt: typeof import('./sw-registration').onUpdatePrompt
let applyDeferredUpdate: typeof import('./sw-registration').applyDeferredUpdate

beforeAll(async () => {
  Object.defineProperty(navigator, 'serviceWorker', { value: { controller: {} }, configurable: true })
  const module = await import('./sw-registration')
  onUpdatePrompt = module.onUpdatePrompt
  applyDeferredUpdate = module.applyDeferredUpdate
  module.registerAppServiceWorker()
  options.onRegisteredSW('/sw.js', { update: () => Promise.resolve() })
})

afterEach(() => {
  updateSW.mockClear()
  applyDeferredUpdate() // drain anything left deferred
  updateSW.mockClear()
})

it('prompts instead of auto-applying in a hidden tab while a form is open', () => {
  const prompt = vi.fn()
  onUpdatePrompt(prompt)
  const release = holdOpenForm()
  setVisibility('hidden')

  options.onNeedRefresh()

  expect(updateSW).not.toHaveBeenCalled()
  expect(prompt).toHaveBeenCalledWith(true)
  release()
})

it('auto-applies in a hidden tab once no form is open', () => {
  setVisibility('hidden')
  options.onNeedRefresh()
  expect(updateSW).toHaveBeenCalledWith(true)
})

it('keeps a deferred update waiting while a form is open, and applies it at the next seam', () => {
  setVisibility('visible')
  window.dispatchEvent(new Event('pointerdown')) // interacted: a clean, focused tab defers
  options.onNeedRefresh()
  updateSW.mockClear()

  const release = holdOpenForm()
  setVisibility('hidden')
  expect(updateSW).not.toHaveBeenCalled()

  release()
  setVisibility('visible')
  setVisibility('hidden')
  expect(updateSW).toHaveBeenCalledWith(true)
})
