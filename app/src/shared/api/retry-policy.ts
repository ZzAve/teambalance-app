const TRANSIENT_STATUSES = new Set([502, 503, 504])

const MAX_WAKE_RETRIES = 3

function httpStatusOf(error: unknown): number | undefined {
  if (error !== null && typeof error === 'object' && 'status' in error) {
    const status = (error as { status: unknown }).status
    return typeof status === 'number' ? status : undefined
  }
  return undefined
}

function isTransientWakeError(error: unknown): boolean {
  const status = httpStatusOf(error)
  if (status === undefined) return true
  return TRANSIENT_STATUSES.has(status)
}

/** TanStack Query `retry` predicate: keep retrying transient wake failures up to the cap. */
export function shouldRetryWake(failureCount: number, error: unknown, maxRetries = MAX_WAKE_RETRIES): boolean {
  return failureCount < maxRetries && isTransientWakeError(error)
}

/** Exponential backoff (1s, 2s, 4s), capped so a genuinely-down backend doesn't stall a whole minute. */
export function wakeRetryDelayMs(attemptIndex: number): number {
  return Math.min(1000 * 2 ** attemptIndex, 8000)
}
