import { describe, expect, it } from 'vitest'
import {
  readPreference,
  teamPreferenceKey,
  writePreference,
  type PreferenceStorage,
} from './preferences'

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    read: (key: string) => data.get(key) ?? null,
  }
}

const throwingStorage: PreferenceStorage = {
  getItem: () => {
    throw new Error('storage disabled')
  },
  setItem: () => {
    throw new Error('quota exceeded')
  },
}

const asNumber = (raw: unknown) => (typeof raw === 'number' ? raw : null)

describe('teamPreferenceKey', () => {
  it('scopes the key to the team, so two teams keep separate preferences', () => {
    expect(teamPreferenceKey('setpoint-vt', 'event-filters')).not.toBe(
      teamPreferenceKey('vc-zaanstad', 'event-filters'),
    )
  })

  it('keeps the tb namespace', () => {
    expect(teamPreferenceKey('setpoint-vt', 'event-filters')).toBe('tb.pref.setpoint-vt.event-filters')
  })
})

describe('readPreference', () => {
  it('round-trips a value through the same storage', () => {
    const storage = fakeStorage()
    writePreference(storage, 'k', { showPast: true, ids: ['a'] })
    expect(readPreference(storage, 'k', (raw) => raw)).toEqual({ showPast: true, ids: ['a'] })
  })

  it('returns null when nothing is stored', () => {
    expect(readPreference(fakeStorage(), 'k', asNumber)).toBeNull()
  })

  it('returns null on malformed JSON rather than throwing', () => {
    expect(readPreference(fakeStorage({ k: '{not json' }), 'k', asNumber)).toBeNull()
  })

  it('returns null when parse rejects the shape (a value from another build)', () => {
    expect(readPreference(fakeStorage({ k: '"seven"' }), 'k', asNumber)).toBeNull()
  })

  it('returns null when parse itself throws', () => {
    expect(
      readPreference(fakeStorage({ k: '1' }), 'k', () => {
        throw new Error('bad shape')
      }),
    ).toBeNull()
  })

  it('returns null when storage is missing or throws (private mode)', () => {
    expect(readPreference(null, 'k', asNumber)).toBeNull()
    expect(readPreference(throwingStorage, 'k', asNumber)).toBeNull()
  })
})

describe('writePreference', () => {
  it('stores the value as JSON under the given key', () => {
    const storage = fakeStorage()
    writePreference(storage, 'k', [1, 2])
    expect(storage.read('k')).toBe('[1,2]')
  })

  it('survives storage being missing or throwing (private mode, quota)', () => {
    expect(() => writePreference(null, 'k', 1)).not.toThrow()
    expect(() => writePreference(throwingStorage, 'k', 1)).not.toThrow()
  })
})
