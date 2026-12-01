import { registerSW } from 'virtual:pwa-register'
import { decideUpdateAction } from '@shared/lib/update-decision'

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

let hasInteracted = false
let isDirty = false
let deferred = false
let registered = false
let updateSW: (reloadPage?: boolean) => Promise<void> = () => Promise.resolve()
let promptListener: ((show: boolean) => void) | null = null

if (typeof window !== 'undefined') {
  const mark = () => {
    hasInteracted = true
  }
  window.addEventListener('pointerdown', mark, { once: true })
  window.addEventListener('keydown', mark, { once: true })
}

export function applyUpdate(): void {
  void updateSW(true)
}

export function setDirty(dirty: boolean): void {
  isDirty = dirty
}

export function applyDeferredUpdate(): void {
  if (!deferred) return
  deferred = false
  void updateSW(true)
}

export function onUpdatePrompt(listener: (show: boolean) => void): () => void {
  promptListener = listener
  return () => {
    if (promptListener === listener) promptListener = null
  }
}

export function registerAppServiceWorker(): void {
  if (registered) return
  registered = true
  updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update()
        else applyDeferredUpdate()
      })
      window.setInterval(() => void registration.update(), UPDATE_CHECK_INTERVAL_MS)
    },
    onNeedRefresh() {
      const action = decideUpdateAction({
        hasController: Boolean(navigator.serviceWorker?.controller),
        hasInteracted,
        visibility: document.visibilityState,
        isDirty,
      })
      if (action === 'activate' || action === 'auto') {
        void updateSW(true)
      } else if (action === 'defer') {
        deferred = true
      } else {
        promptListener?.(true)
      }
    },
  })
}
