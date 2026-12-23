import { describe, expect, it } from 'vitest'
import { ACCOUNT_PATH, teamRoutes, teamSlugFromPath } from './team-routes'

describe('teamSlugFromPath', () => {
  it('reads the slug from a team-scoped path', () => {
    expect(teamSlugFromPath('/t/setpoint-vt')).toBe('setpoint-vt')
    expect(teamSlugFromPath('/t/setpoint-vt/')).toBe('setpoint-vt')
    expect(teamSlugFromPath('/t/setpoint-vt/team/settings')).toBe('setpoint-vt')
  })

  it('is null for paths that are not team-scoped', () => {
    expect(teamSlugFromPath('/')).toBeNull()
    expect(teamSlugFromPath('/login')).toBeNull()
    expect(teamSlugFromPath('/onboarding/join')).toBeNull()
    expect(teamSlugFromPath('/create-team')).toBeNull()
  })

  it('is null for near-misses', () => {
    expect(teamSlugFromPath('/team')).toBeNull()
    expect(teamSlugFromPath('/team/settings')).toBeNull()
    expect(teamSlugFromPath('/t/')).toBeNull()
    expect(teamSlugFromPath('/things')).toBeNull()
  })

  it('decodes a percent-encoded slug', () => {
    expect(teamSlugFromPath('/t/tovo%20heren/team')).toBe('tovo heren')
  })
})

describe('teamRoutes', () => {
  it('builds every team-scoped destination under the slug', () => {
    const routes = teamRoutes('setpoint-vt')
    expect(routes.events).toBe('/t/setpoint-vt')
    expect(routes.event('abc-123')).toBe('/t/setpoint-vt/events/abc-123')
    expect(routes.team).toBe('/t/setpoint-vt/team')
    expect(routes.member('u-1')).toBe('/t/setpoint-vt/team/u-1')
    expect(routes.substitute('s-1')).toBe('/t/setpoint-vt/team/sub/s-1')
    expect(routes.addMember).toBe('/t/setpoint-vt/team/add')
    expect(routes.teamSettings).toBe('/t/setpoint-vt/team/settings')
    expect(routes.teamSetting('event-types')).toBe('/t/setpoint-vt/team/settings/event-types')
    expect(routes.money).toBe('/t/setpoint-vt/money')
    expect(routes.calendar).toBe('/t/setpoint-vt/calendar')
    expect(routes.getStarted).toBe('/t/setpoint-vt/get-started')
  })

  it('collapses to the dispatcher when no Team is in scope', () => {
    const routes = teamRoutes(null)
    expect(routes.events).toBe('/')
    expect(routes.event('abc-123')).toBe('/')
    expect(routes.member('u-1')).toBe('/')
    expect(routes.substitute('s-1')).toBe('/')
    expect(routes.addMember).toBe('/')
    expect(routes.teamSettings).toBe('/')
    expect(routes.teamSetting('bunq')).toBe('/')
    expect(routes.money).toBe('/')
    expect(routes.calendar).toBe('/')
  })

  it('round-trips through teamSlugFromPath', () => {
    expect(teamSlugFromPath(teamRoutes('setpoint-vt').teamSettings)).toBe('setpoint-vt')
  })

  it('no longer names a team-scoped profile destination', () => {
    expect('profile' in teamRoutes('setpoint-vt')).toBe(false)
  })
})

describe('ACCOUNT_PATH', () => {
  it('is the team-independent /account route', () => {
    expect(ACCOUNT_PATH).toBe('/account')
    expect(teamSlugFromPath(ACCOUNT_PATH)).toBeNull()
  })
})
