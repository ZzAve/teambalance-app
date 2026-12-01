const CHUNK_RELOAD_SENTINEL = 'tb-chunk-reload'

export function shouldReloadForChunkError(sentinelPresent: boolean): 'reload' | 'fallback' {
  return sentinelPresent ? 'fallback' : 'reload'
}

export function markAppLoaded(): void {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_SENTINEL)
  } catch {
    // sessionStorage unavailable — the sentinel was never persisted either.
  }
}

function sentinelPresent(): boolean {
  try {
    return sessionStorage.getItem(CHUNK_RELOAD_SENTINEL) !== null
  } catch {
    // sessionStorage unavailable (private mode / disabled) — treat as not-yet-reloaded.
    return false
  }
}

export function installChunkErrorHandler(): void {
  window.addEventListener('vite:preloadError', (event) => {
    // We own the recovery — suppress Vite's default (which rethrows the rejection).
    event.preventDefault()
    if (shouldReloadForChunkError(sentinelPresent()) === 'reload') {
      try {
        sessionStorage.setItem(CHUNK_RELOAD_SENTINEL, '1')
      } catch {
        // Can't persist the sentinel — a single reload attempt is still worth it.
      }
      window.location.reload()
    } else {
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_SENTINEL)
      } catch {
        // Nothing to clear — the fallback still renders.
      }
    }
  })
}
