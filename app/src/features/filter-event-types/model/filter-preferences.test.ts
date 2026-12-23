import { describe, expect, it } from 'vitest'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import type { PreferenceStorage } from '@shared/preferences/preferences'
import { ALL_ATTENDANCE_STATES } from '@entities/event/lib/attendance-states'
import {
  hiddenTypeIdsOf,
  parseStoredEventFilters,
  readEventFilters,
  reconcileTypeIds,
  restoreSelection,
  writeEventFilters,
} from './filter-preferences'
import { ALL_TURNOUT_BUCKETS, type TurnoutBucket } from './turnout'

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

const filters = (over: Partial<Parameters<typeof writeEventFilters>[2]> = {}) => ({
  showPast: false,
  hiddenTypeIds: new Set<string>(),
  activeStates: new Set(ALL_ATTENDANCE_STATES),
  activeTurnouts: new Set(ALL_TURNOUT_BUCKETS),
  setByOthersOnly: false,
  ...over,
})

describe('reconcileTypeIds', () => {
  it('shows every type when nothing is hidden — the unfiltered default (ADR-0029 §1)', () => {
    expect(reconcileTypeIds(new Set(), ['a', 'b', 'c'])).toEqual(new Set(['a', 'b', 'c']))
  })

  it('shows every type but the hidden ones', () => {
    expect(reconcileTypeIds(new Set(['b']), ['a', 'b', 'c'])).toEqual(new Set(['a', 'c']))
  })

  it('ignores a hidden id that no longer exists', () => {
    expect(reconcileTypeIds(new Set(['gone', 'b']), ['a', 'b'])).toEqual(new Set(['a']))
  })

  it('ignores a hidden set made entirely of ids that no longer exist', () => {
    expect(reconcileTypeIds(new Set(['gone', 'also-gone']), ['a', 'b'])).toEqual(new Set(['a', 'b']))
  })

  it('defaults a newly added type to on', () => {
    expect(reconcileTypeIds(new Set(['b']), ['a', 'b', 'new'])).toEqual(new Set(['a', 'new']))
  })

  it('falls back to all-on when the hidden set covers every type that loaded', () => {
    expect(reconcileTypeIds(new Set(['a', 'b']), ['a', 'b'])).toEqual(new Set(['a', 'b']))
  })

  it('is empty while no types have loaded yet — there is nothing to derive', () => {
    expect(reconcileTypeIds(new Set(['a']), [])).toEqual(new Set())
  })
})

describe('hiddenTypeIdsOf', () => {
  it('is the inverse of the active set over the types that exist', () => {
    expect(hiddenTypeIdsOf(new Set(['a', 'c']), ['a', 'b', 'c'])).toEqual(new Set(['b']))
  })

  it('round-trips through reconcileTypeIds', () => {
    const all = ['a', 'b', 'c']
    const active = new Set(['b'])
    expect(reconcileTypeIds(hiddenTypeIdsOf(active, all), all)).toEqual(active)
  })
})

describe('restoreSelection', () => {
  it('keeps a stored subset', () => {
    expect(restoreSelection(['MAYBE'], ALL_ATTENDANCE_STATES)).toEqual(new Set(['MAYBE']))
  })

  it('drops values that are not part of the universe', () => {
    expect(restoreSelection(['MAYBE', 'PERHAPS'], ALL_ATTENDANCE_STATES)).toEqual(new Set(['MAYBE']))
  })

  it('falls back to the whole universe on an empty selection', () => {
    expect(restoreSelection([], ALL_TURNOUT_BUCKETS)).toEqual(new Set(ALL_TURNOUT_BUCKETS))
  })

  it('falls back to the whole universe when every stored value is unknown', () => {
    expect(restoreSelection(['nonsense'], ALL_TURNOUT_BUCKETS)).toEqual(new Set(ALL_TURNOUT_BUCKETS))
  })
})

describe('parseStoredEventFilters', () => {
  it('reads back a complete value', () => {
    expect(
      parseStoredEventFilters({
        showPast: true,
        hiddenTypeIds: ['a'],
        states: ['MAYBE'],
        turnouts: ['covered'],
        setByOthers: true,
      }),
    ).toEqual({ showPast: true, hiddenTypeIds: ['a'], states: ['MAYBE'], turnouts: ['covered'], setByOthers: true })
  })

  it('rejects anything that is not an object', () => {
    for (const raw of [null, 7, 'filters', ['a']]) {
      expect(parseStoredEventFilters(raw)).toBeNull()
    }
  })

  it('defaults the fields it cannot read, keeping the ones it can', () => {
    expect(parseStoredEventFilters({ showPast: 'yes', hiddenTypeIds: [1, 'a'], states: 'MAYBE' })).toEqual({
      showPast: false,
      hiddenTypeIds: ['a'],
      states: [],
      turnouts: [],
      setByOthers: false,
    })
  })
})

describe('readEventFilters / writeEventFilters', () => {
  it('round-trips every dimension', () => {
    const storage = fakeStorage()
    const written = filters({
      showPast: true,
      hiddenTypeIds: new Set(['et-2']),
      activeStates: new Set<AttendanceState>(['NOT_RESPONDED']),
      activeTurnouts: new Set<TurnoutBucket>(['spots-open']),
      setByOthersOnly: true,
    })
    writeEventFilters(storage, 'setpoint-vt', written)

    expect(readEventFilters(storage, 'setpoint-vt')).toEqual(written)
  })

  it('keeps each team separate', () => {
    const storage = fakeStorage()
    writeEventFilters(storage, 'setpoint-vt', filters({ showPast: true, hiddenTypeIds: new Set(['et-2']) }))

    expect(readEventFilters(storage, 'vc-zaanstad')).toEqual(filters())
    expect(readEventFilters(storage, 'setpoint-vt').showPast).toBe(true)
  })

  it('restores a preference written before "set by someone else" existed, keeping its other fields', () => {
    const storage = fakeStorage({
      'tb.pref.setpoint-vt.event-filters': JSON.stringify({ showPast: true, hiddenTypeIds: ['et-2'], states: [], turnouts: [] }),
    })

    expect(readEventFilters(storage, 'setpoint-vt')).toEqual(filters({ showPast: true, hiddenTypeIds: new Set(['et-2']) }))
  })

  it('gives the unfiltered defaults when the team has nothing stored', () => {
    expect(readEventFilters(fakeStorage(), 'setpoint-vt')).toEqual(filters())
  })

  it('gives the unfiltered defaults for a malformed stored value', () => {
    const storage = fakeStorage({ 'tb.pref.setpoint-vt.event-filters': '{oops' })
    expect(readEventFilters(storage, 'setpoint-vt')).toEqual(filters())
  })

  it('degrades to the defaults when storage throws, and never throws itself', () => {
    const throwing: PreferenceStorage = {
      getItem: () => {
        throw new Error('storage disabled')
      },
      setItem: () => {
        throw new Error('storage disabled')
      },
    }

    expect(readEventFilters(throwing, 'setpoint-vt')).toEqual(filters())
    expect(() => writeEventFilters(throwing, 'setpoint-vt', filters({ showPast: true }))).not.toThrow()
    expect(readEventFilters(null, 'setpoint-vt')).toEqual(filters())
    expect(() => writeEventFilters(null, 'setpoint-vt', filters())).not.toThrow()
  })
})
