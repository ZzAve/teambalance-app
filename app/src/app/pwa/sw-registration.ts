import { registerSW } from 'virtual:pwa-register'
import { decideUpdateAction } from '@shared/lib/update-decision'
import { hasOpenForms } from '@shared/lib/open-forms'

// The service-worker update lifecycle, owned at module level so it runs at bootstrap — before, and
// independent of, any React render (see index.tsx, which calls registerAppServiceWorker outside the
// router).
//
// Why not keep this inside a component (it used to live in SwUpdateManager, mounted by RootLayout)?
// Because the one moment we most need an update to apply is exactly when the shell fails to render:
// an errored session probe drops us on the router's error fallback, or a bad build crashes the tree
// — RootLayout never mounts, so a component-owned registration never runs, a waiting new worker
// sits unactivated forever, and the client is stranded on the broken build that can no longer
// update itself. A crashed/error-fallback load is always a fresh, pre-interaction one, so the
// decision table below resolves it to `auto`/`activate` and we self-heal.

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

let hasInteracted = false
let isDirty = false
let deferred = false
let registered = false
let updateSW: (reloadPage?: boolean) => Promise<void> = () => Promise.resolve()
let promptListener: ((show: boolean) => void) | null = null

// First real input this session flips hasInteracted — past this point a silent auto-reload would read
// as an interruption, so the decision table stops auto-applying.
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

// Unsaved work: a pending mutation (mirrored in by sw-update.tsx) or an open form.
const hasUnsavedWork = () => isDirty || hasOpenForms()

// With unsaved work the update stays deferred until a later seam finds none.
export function applyDeferredUpdate(): void {
  if (!deferred || hasUnsavedWork()) return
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
        isDirty: hasUnsavedWork(),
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
