import type { Event } from '@shared/api/events'

type AttendanceState = Event['myState']

/** The four Attendance States, in the order the answer control offers them (#273). */
export const ALL_ATTENDANCE_STATES: AttendanceState[] = ['ATTENDING', 'MAYBE', 'ABSENT', 'NOT_RESPONDED']
