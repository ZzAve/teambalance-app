import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@shared/i18n/i18n'
import type { AttendanceEntry } from '@shared/api/events'
import { attributionName, myAnswerSetBy, setByName } from './attribution'

const attendee = (overrides: Partial<AttendanceEntry> = {}): AttendanceEntry => ({
  id: 'att',
  userId: 'user-self',
  displayName: 'Me',
  role: 'Unassigned',
  state: 'ATTENDING',
  changedBy: undefined,
  updatedAt: undefined,
  photoVersion: undefined, hasAccount: true,
  ...overrides,
})

const tim = attendee({ id: 'a-tim', userId: 'user-tim', displayName: 'Tim de Vries' })

describe('attributionName', () => {
  it('is null when the row was set by its own member (the normal case)', () => {
    expect(attributionName(attendee({ changedBy: 'user-self' }), [tim])).toBeNull()
  })

  it('is null when there is no attribution (a member who never answered)', () => {
    expect(attributionName(attendee({ changedBy: undefined }), [tim])).toBeNull()
  })

  it('resolves a teammate id to their display name', () => {
    expect(attributionName(attendee({ changedBy: 'user-tim' }), [tim])).toBe('Tim de Vries')
  })

  it('falls back to a neutral label when the setter is no longer in the list', () => {
    expect(attributionName(attendee({ changedBy: 'user-gone' }), [tim])).toBe('a teammate')
  })
  it('is null for NOT_RESPONDED even when the row carries a setter', () => {
    expect(attributionName(attendee({ state: 'NOT_RESPONDED', changedBy: 'user-tim' }), [tim])).toBeNull()
  })

})

describe('myAnswerSetBy', () => {
  const lisa = attendee({ id: 'a-lisa', userId: 'user-lisa', displayName: 'Lisa' })
  const event = (mine: Partial<AttendanceEntry>) => ({ attendances: [attendee(mine), lisa] })

  it('is null when I set my answer myself', () => {
    expect(myAnswerSetBy(event({ changedBy: 'user-self' }), 'user-self')).toBeNull()
  })

  it('names the teammate who set it', () => {
    expect(myAnswerSetBy(event({ changedBy: 'user-lisa' }), 'user-self')).toBe('Lisa')
  })

  it('is null for NOT_RESPONDED, even with a setter', () => {
    expect(myAnswerSetBy(event({ state: 'NOT_RESPONDED', changedBy: 'user-lisa' }), 'user-self')).toBeNull()
  })

  it('falls back to the neutral label for a setter no longer in the list', () => {
    expect(myAnswerSetBy(event({ changedBy: 'user-gone' }), 'user-self')).toBe('a teammate')
  })

  it('is null without a viewer', () => {
    expect(myAnswerSetBy(event({ changedBy: 'user-lisa' }), null)).toBeNull()
    expect(myAnswerSetBy(event({ changedBy: 'user-lisa' }), undefined)).toBeNull()
  })
})

describe('setByName', () => {
  it('resolves the Member who set it', () => {
    expect(setByName('user-tim', [tim])).toBe('Tim de Vries')
  })

  it('falls back to a neutral label for a setter who has left the team', () => {
    expect(setByName('user-gone', [tim])).toBe('a teammate')
  })
})

describe('attributionName in Dutch', () => {
  afterEach(() => i18n.changeLanguage('en'))

  it('falls back to the Dutch neutral label', async () => {
    await i18n.changeLanguage('nl')
    expect(attributionName(attendee({ changedBy: 'user-gone' }), [tim])).toBe('een teamgenoot')
  })
})
