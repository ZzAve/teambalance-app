import { type APIRequestContext, type BrowserContext, expect } from '@playwright/test'

const TEST_EMAIL = 'e2e@example.com'
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8080'

export const STORAGE_STATE = 'e2e-real/.auth/user.json'
export const STORAGE_STATE_LOGOUT = 'e2e-real/.auth/logout-user.json'

export async function authenticateViaApi(request: APIRequestContext, email: string = TEST_EMAIL): Promise<void> {
  const requested = await request.post('/api/auth/magic-link/request', { data: { email } })
  expect(requested.status()).toBe(202)

  const tokenResponse = await request.get(`${BACKEND_URL}/internal/e2e/magic-link-token`, {
    params: { email },
  })
  expect(tokenResponse.ok()).toBeTruthy()
  const { token } = await tokenResponse.json()

  const verified = await request.post('/api/auth/magic-link/verify', { data: { token } })
  expect(verified.ok()).toBeTruthy()
}

export async function csrfHeader(context: APIRequestContext | BrowserContext): Promise<Record<string, string>> {
  const { cookies } = await context.storageState()
  const token = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')?.value
  return token ? { 'X-XSRF-TOKEN': token } : {}
}

// Several specs open their OWN admin APIRequestContext on the shared STORAGE_STATE session (rather
// than authenticating fresh) to act as the team's admin alongside a separately-authenticated actor.
// The first tenant-scoped call on that session caches the resolved tenant schema as a session
// attribute; Spring Session's JDBC store inserts (not upserts) that attribute, so two such contexts
// racing their first tenant-scoped write on the exact same session id can collide with a transient
// 500. One retry is sufficient: whichever request wins leaves the attribute in place, so the retry
// (or any other concurrent request) becomes a plain update, not a colliding insert.
export async function postAsSharedAdmin(
  context: APIRequestContext,
  url: string,
  options?: Parameters<APIRequestContext['post']>[1],
) {
  const withToken = { ...options, headers: { ...options?.headers, ...(await csrfHeader(context)) } }
  const first = await context.post(url, withToken)
  if (first.status() !== 500) return first
  return context.post(url, withToken)
}
