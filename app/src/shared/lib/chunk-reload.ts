/**
 * One-shot recovery for a failed dynamic import of a route chunk (caching plan Phase 1).
 *
 * A client running a stale shell can navigate to a route whose hashed chunk was pruned by the last
 * deploy → the dynamic `import()` 404s → a blank screen. The fix is a single reload: fetching the
 * fresh (no-cache) `index.html` yields a shell that references chunk hashes that still exist.
 *
 * A `sessionStorage` sentinel keeps it one-shot: if the *fresh* shell also fails to load a chunk the
 * sentinel is already set, so it's a real outage (not a stale-chunk race) — we stop reloading and
 * fall through to the router's error fallback instead of looping forever.
 */

const CHUNK_RELOAD_SENTINEL = 'tb-chunk-reload'

export function shouldReloadForChunkError(sentinelPresent: boolean): 'reload' | 'fallback' {
  return sentinelPresent ? 'fallback' : 'reload'
}

/**
 * The shell has loaded a route, so the reload (if any) did its job. Clearing the sentinel lets a
 * stale chunk after a later deploy reload once again — an installed app's tab can stay open across
 * many deploys, and without this every chunk error after the first would land on the fallback.
 */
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
      // The fresh shell failed too → a real outage. Clear the sentinel so a later genuine
      // stale-chunk race can reload again, and let the router error fallback take over.
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_SENTINEL)
      } catch {
        // Nothing to clear — the fallback still renders.
      }
    }
  })
}
