import { useEvent, type Event } from '@shared/api/events'
import { useSetAttendance } from '@shared/api/attendances'
import { useCurrentUser } from '@shared/api/auth'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import type { ReactNode } from 'react'
import { NextEventHeroView } from './NextEventHeroView'

export function NextEventHero({
  event,
  now,
  lineup,
  defaultRosterOpen,
}: {
  event: Event
  now?: Date
  lineup: (event: Event) => ReactNode
  defaultRosterOpen?: boolean
}) {
  const { data: detail } = useEvent(event.id)
  const currentUserId = useCurrentUser()?.id ?? null
  const { mutate, isPending } = useSetAttendance()

  const myState: AttendanceState =
    (detail?.attendances.find((a) => a.userId === currentUserId)?.state as AttendanceState) ??
    'NOT_RESPONDED'

  const shown = detail ?? event

  return (
    <NextEventHeroView
      event={shown}
      myState={myState}
      isSaving={isPending}
      now={now}
      onRespond={(state) => {
        if (currentUserId) mutate({ eventId: event.id, userId: currentUserId, state })
      }}
      lineup={lineup(shown)}
      defaultRosterOpen={defaultRosterOpen}
    />
  )
}
