import { describe, expect, it } from 'vitest'
import type { AttendanceChange } from '@shared/api/attendances'
import { historyEntryLabel } from './attendance-history'

type Setter = AttendanceChange['setter']

const me: Setter = { kind: 'MEMBER', memberId: 'u-me', displayName: 'Julius' }
const lisa: Setter = { kind: 'MEMBER', memberId: 'u-2', displayName: 'Lisa' }
const former: Setter = { kind: 'FORMER_MEMBER', memberId: undefined, displayName: undefined }
const platform: Setter = { kind: 'PLATFORM_ADMIN', memberId: undefined, displayName: undefined }

const label = (setter: Setter, confirmation: boolean, viewerId: string | null = 'u-me') =>
  historyEntryLabel({ state: 'ATTENDING', changedAt: '2026-08-05T08:30:00Z', setter, confirmation }, viewerId)

describe('historyEntryLabel', () => {
  it.each([
    ['the viewer', me, false, 'by you'],
    ['the viewer confirming', me, true, 'confirmed by you'],
    ['a teammate', lisa, false, 'set by Lisa'],
    ['a teammate confirming', lisa, true, 'confirmed by Lisa'],
    ['a former Member', former, false, 'set by a teammate'],
    ['a former Member confirming', former, true, 'confirmed by a teammate'],
    ['a Platform Admin', platform, false, 'Platform Admin'],
    ['a Platform Admin confirming', platform, true, 'Platform Admin'],
  ] as const)('names %s', (_who, setter, confirmation, expected) => {
    expect(label(setter, confirmation)).toBe(expected)
  })

  it('never says "you" to a viewer without a Member', () => {
    expect(label(lisa, false, null)).toBe('set by Lisa')
  })
})
