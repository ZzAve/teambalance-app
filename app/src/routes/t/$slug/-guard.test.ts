import { isRedirect } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authMeQueryOptions } from '@shared/api/auth'
import { LOGIN_PATH } from '@shared/api/auth-redirect'
import { queryClient } from '@shared/api/query-client'
import { activateTeam } from '@shared/api/teams'
import { api } from '@shared/api/wirespec-client'
import { Route } from './route'

vi.mock('@shared/api/teams', () => ({ activateTeam: vi.fn() }))
vi.mock('@shared/api/wirespec-client', () => ({ api: { getAuthMe: vi.fn() } }))

const user = (slug: string) => ({ id: 'u1', teams: [{ slug }], activeTeam: { slug }, actAs: { teamId: 't' } })

// The /t/$slug guard: only a 404 (not your team) and a 401 (no session) are answers it maps to a
// redirect. Anything else — a network error, a 5xx — must reach the router's error fallback,
// instead of a silent bounce to / or to /login with a valid session.
const enter = (slug: string) =>
  (Route.options.beforeLoad as (ctx: unknown) => Promise<void>)({
    params: { slug },
    location: { pathname: `/t/${slug}` },
  })

const redirectTarget = (error: unknown) => (isRedirect(error) ? error.options.to : 'not a redirect')

beforeEach(() => queryClient.setQueryData(authMeQueryOptions.queryKey, user('first') as never))
afterEach(() => {
  queryClient.clear()
  vi.mocked(activateTeam).mockReset()
  vi.mocked(api.getAuthMe).mockReset()
})

describe('switching to another team', () => {
  it('sends a slug that is not yours to /', async () => {
    vi.mocked(activateTeam).mockResolvedValue('not-found')
    expect(redirectTarget(await enter('other').catch((e: unknown) => e))).toBe('/')
  })

  it('sends a lapsed session to the login page', async () => {
    vi.mocked(activateTeam).mockResolvedValue('unauthenticated')
    expect(redirectTarget(await enter('other').catch((e: unknown) => e))).toBe(LOGIN_PATH)
    // The cached /me still said signed in; left there, the login page would send them straight back.
    expect(queryClient.getQueryState(authMeQueryOptions.queryKey)).toBeUndefined()
  })

  it('lets a network error through to the error fallback', async () => {
    const offline = new TypeError('Failed to fetch')
    vi.mocked(activateTeam).mockRejectedValue(offline)
    await expect(enter('other')).rejects.toBe(offline)
  })
})

it('lets a failed /me through to the error fallback instead of sending a valid session to login', async () => {
  queryClient.clear()
  queryClient.setQueryDefaults(authMeQueryOptions.queryKey, { retry: false })
  const cold = new Error('Unconfirmed session')
  vi.mocked(api.getAuthMe).mockRejectedValue(cold)
  await expect(enter('first')).rejects.toBe(cold)
})
