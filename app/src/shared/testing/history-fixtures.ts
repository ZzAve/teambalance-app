import type { AttendanceChange } from '@shared/api/attendances'

/** Newest first, as the endpoint returns it: confirmed by the viewer, set by a teammate, the viewer's own. */
export const HISTORY: AttendanceChange[] = [
  {
    state: 'ABSENT',
    changedAt: '2026-08-10T19:15:00Z',
    setter: { kind: 'MEMBER', memberId: 'u-me', displayName: 'Julius' },
    confirmation: true,
  },
  {
    state: 'ABSENT',
    changedAt: '2026-08-09T12:00:00Z',
    setter: { kind: 'MEMBER', memberId: 'u-2', displayName: 'Lisa' },
    confirmation: false,
  },
  {
    state: 'ATTENDING',
    changedAt: '2026-08-05T08:30:00Z',
    setter: { kind: 'MEMBER', memberId: 'u-me', displayName: 'Julius' },
    confirmation: false,
  },
]
