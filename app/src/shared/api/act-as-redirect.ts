/** Backend `code` (GlobalExceptionHandler) for a request whose act-as grant had run out. */
export const ACT_AS_EXPIRED_CODE = 'ACT_AS_EXPIRED'

const PLATFORM_CONSOLE_PATH = '/admin/teams'

const ACT_AS_EXPIRED_FLAG = 'actAsExpired'

export function isActAsExpired(params: { status: number; code: string | undefined }): boolean {
  return params.status === 403 && params.code === ACT_AS_EXPIRED_CODE
}

export function goToConsole() {
  if (window.location.pathname === PLATFORM_CONSOLE_PATH) return
  window.location.assign(PLATFORM_CONSOLE_PATH)
}

let returning = false

/** The lapse path into [goToConsole], leaving behind the reason. Loop-guarded. */
export function returnToConsole() {
  if (returning || window.location.pathname === PLATFORM_CONSOLE_PATH) return
  returning = true
  try {
    window.sessionStorage.setItem(ACT_AS_EXPIRED_FLAG, '1')
  } catch {
    // Private mode / storage disabled — the redirect still matters more than the explanation.
  }
  goToConsole()
}

/** Reads and clears the "you were sent back because it ran out" flag. */
export function consumeActAsExpiredFlag(): boolean {
  try {
    const flagged = window.sessionStorage.getItem(ACT_AS_EXPIRED_FLAG) !== null
    window.sessionStorage.removeItem(ACT_AS_EXPIRED_FLAG)
    return flagged
  } catch {
    return false
  }
}
