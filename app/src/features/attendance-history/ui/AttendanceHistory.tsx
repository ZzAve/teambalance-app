import { useAttendanceHistory } from '@shared/api/attendances'
import { useCurrentMemberId } from '@shared/api/auth'
import { AttendanceHistoryView } from '@entities/event/ui/AttendanceHistoryView'

/** Fetches on mount, so render it only while the history is on screen. */
export function AttendanceHistory({ eventId, memberId }: { eventId: string; memberId: string }) {
  const { data, isLoading, isError, refetch } = useAttendanceHistory(eventId, memberId)
  return (
    <AttendanceHistoryView
      changes={data}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => refetch()}
      viewerId={useCurrentMemberId()}
    />
  )
}
