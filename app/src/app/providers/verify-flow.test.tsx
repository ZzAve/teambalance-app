import { http, HttpResponse, delay } from 'msw'
import { readLastSignInMethod } from '@shared/api/last-sign-in-method'
import { setupServer } from 'msw/node'
import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { routeTree } from '../../routeTree.gen'
import type { AuthenticatedUser } from '@shared/api/auth'

let session: AuthenticatedUser | null = null
let meRequestsWithSession = 0

const TEAM = { id: 'team-1', name: 'Setpoint VT', slug: 'setpoint-vt' }

const USER: AuthenticatedUser = {
  id: 'user-1',
  email: 'jan@example.com',
  displayName: 'Jan',
  role: 'USER',
  teams: [TEAM],
  activeTeam: TEAM,
  isPlatformAdmin: false,
  actAs: undefined,
  personalPhotoVersion: undefined,
  moneyPoolEnabled: undefined,
  language: undefined,
  passkeyCount: 0,
}

const server = setupServer(
  http.post('/api/auth/magic-link/verify', async ({ request }) => {
    const body = (await request.json()) as { token: string }
    if (body.token !== 'valid-token') return new HttpResponse(null, { status: 401 })
    await delay(10)
    session = USER
    return HttpResponse.json({ user: USER, inviteOutcome: undefined })
  }),
  http.get('/api/auth/me', () => {
    if (!session) return new HttpResponse(null, { status: 401 })
    meRequestsWithSession++
    return HttpResponse.json(session)
  }),
  http.get('/api/members/me', () =>
    HttpResponse.json({ userId: 'user-1', displayName: 'Jan', role: 'USER', onboarded: true }),
  ),
  http.get('/api/events', () => HttpResponse.json({ events: [] })),
  http.get('/api/event-types', () => HttpResponse.json({ eventTypes: [] })),
)

beforeAll(() => server.listen())
afterEach(() => {
  localStorage.clear()
  server.resetHandlers()
  session = null
  meRequestsWithSession = 0
})
afterAll(() => server.close())

function renderAppAt(path: string) {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) })
  render(<RouterProvider router={router} />)
  return router
}

describe('magic-link verification', () => {
  it('establishes the session and lands on events, without the guard bouncing back to login', async () => {
    const router = renderAppAt('/auth/verify?token=valid-token')

    await waitFor(() => expect(router.state.location.pathname).toBe('/t/setpoint-vt'), { timeout: 5000 })
    expect(await screen.findByRole('heading', { name: 'Events' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByText(/link expired/i)).not.toBeInTheDocument()
    await waitFor(() => expect(meRequestsWithSession).toBeGreaterThan(0), { timeout: 5000 })
    expect(readLastSignInMethod(localStorage)).toBe('email')
  })

  it('rejects an invalid token and keeps the guard from ever granting access', async () => {
    const router = renderAppAt('/auth/verify?token=bogus-token')

    expect(await screen.findByText(/link has expired or already been used/i, undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/auth/verify')
    expect(screen.queryByRole('heading', { name: 'Events' })).not.toBeInTheDocument()
    expect(readLastSignInMethod(localStorage)).toBeNull()
  })
})
