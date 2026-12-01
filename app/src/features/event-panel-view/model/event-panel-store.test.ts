import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultPanelPreferences } from './panel-preferences'
import { useEventPanelStore } from './event-panel-store'
import { useEventFiltersStore } from '@features/filter-event-types/model/event-filters-store'

beforeEach(() => {
  localStorage.clear()
  useEventPanelStore.setState(defaultPanelPreferences())
})

const state = () => useEventPanelStore.getState()

describe('event-panel-store', () => {
  it('starts collapsed', () => {
    expect(state().defaultExpanded).toBe(false)
  })

  it('persists the preference as it is set', () => {
    state().setDefaultExpanded(true)

    expect(JSON.parse(localStorage.getItem('tb.pref.event-panel') ?? '{}')).toEqual({
      defaultExpanded: true,
    })
  })

  it('comes back from storage on the next load, whatever team the member lands in', async () => {
    localStorage.setItem('tb.pref.event-panel', JSON.stringify({ defaultExpanded: true }))

    vi.resetModules()
    const { useEventPanelStore: reloaded } = await import('./event-panel-store')

    expect(reloaded.getState().defaultExpanded).toBe(true)
  })

  it('ignores a field written by a build that stored something else', async () => {
    localStorage.setItem('tb.pref.event-panel', JSON.stringify({ view: 'members', defaultExpanded: true }))

    vi.resetModules()
    const { useEventPanelStore: reloaded } = await import('./event-panel-store')

    expect(reloaded.getState()).toMatchObject({ defaultExpanded: true })
    expect(reloaded.getState()).not.toHaveProperty('view')
  })

  it('survives Clear filters — a display preference is not filter state (ADR-0030 §3)', () => {
    state().setDefaultExpanded(true)

    useEventFiltersStore.getState().openTeam('setpoint-vt')
    useEventFiltersStore.getState().clearFilters()

    expect(state().defaultExpanded).toBe(true)
  })
})
