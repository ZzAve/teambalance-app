import { useEvent, type Event } from '@shared/api/events'
import { useSetAttendance } from '@shared/api/attendances'
import { useCurrentMemberId } from '@shared/api/auth'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import type { ReactNode } from 'react'
import { myAnswerSetBy } from '@entities/event/lib/attribution'
import { NextEventHeroView } from './NextEventHeroView'

/**
 * The viewer's response is not on the list payload, so it comes from the event detail read — the
 * same query the detail page already uses and the same one `useSetAttendance` updates optimistically,
 * so a tap here reflects instantly and stays consistent with the detail page. Until it resolves the
 * hero renders from the list row as not-yet-replied, which is the state that invites the tap anyway.
 *
 * Once the detail is in hand it also supplies the event itself (an EventDetail is an Event plus
 * attendances): the response and the headcount then come from one payload, so the status line can't
 * say "10 going · you're in" with a count that predates the tap.
 */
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
  const currentUserId = useCurrentMemberId()
  const { mutate, isPending } = useSetAttendance()

  const myState: AttendanceState =
    (detail?.attendances.find((a) => a.userId === currentUserId)?.state as AttendanceState) ??
    'NOT_RESPONDED'

  const shown = detail ?? event

  return (
    <NextEventHeroView
      event={shown}
      myState={myState}
      setByTeammate={myAnswerSetBy(shown, currentUserId) !== null}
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
