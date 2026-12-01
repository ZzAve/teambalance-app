import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { routeTree } from '../../routeTree.gen'
import { WakingSplash } from '@shared/ui/ColdStartSplash'
import { RouteErrorFallback } from '@shared/ui/RouteErrorFallback'
import { queryClient } from '@shared/api/query-client'
import type { AuthenticatedUser } from '@shared/api/auth'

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

let meStatus = 401
let meEmptyBody = false
let eventsFetched = false

const server = setupServer(
  http.get('/api/auth/me', () => {
    if (meEmptyBody) return new HttpResponse('', { status: 200 })
    return meStatus === 200 ? HttpResponse.json(USER) : new HttpResponse(null, { status: meStatus })
  }),
  http.get('/api/events', () => {
    eventsFetched = true
    return HttpResponse.json({ events: [] })
  }),
  http.get('/api/event-types', () => HttpResponse.json({ eventTypes: [] })),
)

beforeAll(() => server.listen())
beforeEach(() => {
  queryClient.clear()
  queryClient.setQueryDefaults(['auth', 'me'], { retry: false })
})
afterEach(() => {
  server.resetHandlers()
  meStatus = 401
  meEmptyBody = false
  eventsFetched = false
  queryClient.clear()
  queryClient.setQueryDefaults(['auth', 'me'], {})
})
afterAll(() => server.close())

function renderAppAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultPendingComponent: WakingSplash,
    defaultErrorComponent: () => <RouteErrorFallback onRetry={() => {}} />,
  })
  render(<RouterProvider router={router} />)
  return router
}

describe('auth gate', () => {
  it('redirects an unauthenticated visitor to login without mounting the protected route', async () => {
    meStatus = 401
    const router = renderAppAt('/')

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'), { timeout: 5000 })
    await waitFor(() => expect(screen.getByText(/create an account/i)).toBeInTheDocument(), { timeout: 5000 })
    expect(eventsFetched).toBe(false)
    expect(screen.queryByRole('heading', { name: 'Events' })).not.toBeInTheDocument()
  })

  it('fails closed on a non-401 /me error to the error fallback — not /login, never mounts the route', async () => {
    meStatus = 500
    const router = renderAppAt('/')

    await waitFor(() => expect(screen.getByText(/couldn't load this page/i)).toBeInTheDocument(), {
      timeout: 5000,
    })
    expect(router.state.location.pathname).not.toBe('/login')
    expect(eventsFetched).toBe(false)
    expect(screen.queryByRole('heading', { name: 'Events' })).not.toBeInTheDocument()
  })

  it('treats an empty (0-byte) 200 /me as unconfirmed → error fallback, not a signed-out /login', async () => {
    meEmptyBody = true
    const router = renderAppAt('/')

    await waitFor(() => expect(screen.getByText(/couldn't load this page/i)).toBeInTheDocument(), {
      timeout: 5000,
    })
    expect(router.state.location.pathname).not.toBe('/login')
    expect(eventsFetched).toBe(false)
    expect(screen.queryByRole('heading', { name: 'Events' })).not.toBeInTheDocument()
  })
})
