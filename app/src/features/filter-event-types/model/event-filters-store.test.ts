import { beforeEach, describe, expect, it } from 'vitest'
import { defaultEventFilters } from './filter-preferences'
import { useEventFiltersStore } from './event-filters-store'

const TYPES = ['et-1', 'et-2', 'et-3']

beforeEach(() => {
  localStorage.clear()
  useEventFiltersStore.setState({ teamSlug: null, ...defaultEventFilters() })
})

const state = () => useEventFiltersStore.getState()

describe('event-filters-store', () => {
  it('starts unfiltered', () => {
    expect(state().showPast).toBe(false)
    expect(state().hiddenTypeIds).toEqual(new Set())
  })

  it('persists a type filter and restores it on the next visit', () => {
    state().openTeam('setpoint-vt')
    state().toggleType('et-2', TYPES)
    expect(state().hiddenTypeIds).toEqual(new Set(['et-1', 'et-3']))

    useEventFiltersStore.setState({ teamSlug: null, ...defaultEventFilters() })
    state().openTeam('setpoint-vt')

    expect(state().hiddenTypeIds).toEqual(new Set(['et-1', 'et-3']))
  })

  it('persists the answer, turnout and past-events dimensions too', () => {
    state().openTeam('setpoint-vt')
    state().toggleState('NOT_RESPONDED')
    state().toggleTurnout('spots-open')
    state().setShowPast(true)

    useEventFiltersStore.setState({ teamSlug: null, ...defaultEventFilters() })
    state().openTeam('setpoint-vt')

    expect(state().activeStates).toEqual(new Set(['NOT_RESPONDED']))
    expect(state().activeTurnouts).toEqual(new Set(['spots-open']))
    expect(state().showPast).toBe(true)
  })

  it('is a no-op when re-entering the team it is already on', () => {
    state().openTeam('setpoint-vt')
    state().toggleType('et-2', TYPES)
    const hidden = state().hiddenTypeIds

    state().openTeam('setpoint-vt')

    expect(state().hiddenTypeIds).toBe(hidden)
  })

  it('swaps to the other team’s filters on a team switch, without carrying one across', () => {
    state().openTeam('setpoint-vt')
    state().toggleType('et-2', TYPES)
    state().setShowPast(true)

    state().openTeam('vc-zaanstad')

    expect(state()).toMatchObject({ ...defaultEventFilters(), teamSlug: 'vc-zaanstad' })
  })

  it('clears every dimension at once, and persists the cleared state', () => {
    state().openTeam('setpoint-vt')
    state().toggleType('et-2', TYPES)
    state().toggleState('MAYBE')
    state().setShowPast(true)

    state().clearFilters()

    expect(state()).toMatchObject(defaultEventFilters())
    useEventFiltersStore.setState({ teamSlug: null, ...defaultEventFilters() })
    state().openTeam('setpoint-vt')
    expect(state()).toMatchObject(defaultEventFilters())
  })

  it('remembers "set by someone else" per team, and Clear filters turns it off for good', () => {
    state().openTeam('setpoint-vt')
    state().toggleSetByOthers()
    state().openTeam('vc-zaanstad')
    expect(state().setByOthersOnly).toBe(false)
    state().openTeam('setpoint-vt')
    expect(state().setByOthersOnly).toBe(true)

    state().clearFilters()
    expect(state().setByOthersOnly).toBe(false)
    useEventFiltersStore.setState({ teamSlug: null, ...defaultEventFilters() })
    state().openTeam('setpoint-vt')
    expect(state().setByOthersOnly).toBe(false)
  })

  it('holds a change made before a team is open without persisting it', () => {
    state().setShowPast(true)

    expect(state().showPast).toBe(true)
    expect(localStorage.length).toBe(0)
  })
})
