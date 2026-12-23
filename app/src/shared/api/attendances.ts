import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiErrorOf } from './api-error'
import { api } from './wirespec-client'
import { applyOptimisticAttendanceToCache } from './attendance-cache'
import { patchCachedEvents, rollBack } from './event-cache'
import { useCurrentMemberId } from './auth'
import type { AttendanceEntry } from './events'
import type { AttendanceChange } from './generated/model'
import { i18n } from '@shared/i18n/i18n'
import { hapticTap } from '@shared/lib/haptic-tap'

export type { AttendanceChange }

type AttendanceState = AttendanceEntry['state']

// Outside ['events']: patchCachedEvents rewrites every query under that key as an event.
export const ATTENDANCE_HISTORY = ['attendance-history']

/** One Member's Attendance History on one Event, newest first. */
export function useAttendanceHistory(eventId: string, memberId: string) {
  return useQuery({
    queryKey: [...ATTENDANCE_HISTORY, eventId, memberId],
    queryFn: async () => {
      const res = await api.getAttendanceHistory({ eventId, userId: memberId })
      if (res.status !== 200) throw apiErrorOf(res, `Couldn't load history (${res.status})`)
      return res.body.changes
    },
    // A teammate's write from another device must show on the next open.
    staleTime: 0,
  })
}

interface SetAttendanceVars {
  eventId: string
  userId: string
  state: AttendanceState
}

type CachedEvents = Parameters<typeof applyOptimisticAttendanceToCache>[0]

const SET_ATTENDANCE = ['set-attendance']

/** The events with an attendance write in flight, so a card's readiness badge waits on its own event's writes. */
export function usePendingAttendanceEvents(): string[] {
  return useMutationState({
    filters: { mutationKey: SET_ATTENDANCE, status: 'pending' },
    select: (mutation) => (mutation.state.variables as { eventId: string }).eventId,
  })
}

export function useSetAttendance() {
  const queryClient = useQueryClient()
  // Who is writing, which is not always whose row is written (ADR-0003): the optimistic patch stamps
  // this as the row's `changedBy` so attribution does not lag the answer it belongs to.
  const actorId = useCurrentMemberId()
  return useMutation({
    mutationKey: SET_ATTENDANCE,
    mutationFn: async ({ eventId, userId, state }: SetAttendanceVars) => {
      const res = await api.setAttendance({ eventId, userId, body: { state } })
      if (res.status === 404) throw apiErrorOf(res, 'Attendance not found')
      if (res.status !== 200) throw apiErrorOf(res, `Couldn't set attendance (${res.status})`)
      return res.body
    },
    onMutate: ({ eventId, userId, state }) => {
      if (userId === actorId) hapticTap()
      return patchCachedEvents<CachedEvents>(queryClient, (cached) =>
        applyOptimisticAttendanceToCache(cached, eventId, userId, state, actorId),
      )
    },
    onError: (_error, _variables, context) => {
      rollBack(queryClient, context)
      toast.error(i18n.t('errors.attendance.saveFailed'))
    },
    // Returned, so the write stays pending until the refetch lands: the roster is not patched, and the
    // readiness badge dims (⑤) until the refetched list carries the server's verdict.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ATTENDANCE_HISTORY })
      return queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

interface BulkAttendVars {
  userId: string
  eventIds: string[]
}

/**
 * Bulk Attend (ADR-0020) — fills every shown, unanswered, future event in one call. No optimistic
 * update here, unlike the single toggle: the tap changes many cards at once and the server may
 * legitimately create fewer rows than were asked for (a race, a just-past event), so the honest
 * refresh is to invalidate and let the list re-render from the response.
 *
 * Resolves to the ids the server actually created — that list, not the ids we sent, is what Undo
 * must be handed.
 */
export function useBulkAttend() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, eventIds }: BulkAttendVars) => {
      const res = await api.bulkAttend({ body: { userId, eventIds, state: 'ATTENDING' } })
      if (res.status !== 200) throw apiErrorOf(res, `Couldn't bulk attend (${res.status})`)
      return res.body.eventIds
    },
    onMutate: hapticTap,
    onError: () => {
      toast.error(i18n.t('errors.attendance.setFailed'))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ATTENDANCE_HISTORY })
      queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

/** Undo for [useBulkAttend]: deletes exactly the rows it created. */
export function useBulkUndo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, eventIds }: BulkAttendVars) => {
      const res = await api.bulkUndoAttend({ body: { userId, eventIds } })
      return res.body.eventIds
    },
    onError: () => {
      toast.error(i18n.t('errors.attendance.undoFailed'))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ATTENDANCE_HISTORY })
      queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

/** Admin-only: clears every member's answer on one event, so each member reads as not responded again. */
export function useResetAttendance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (eventId: string) => api.resetAttendance({ eventId }),
    onError: () => {
      toast.error(i18n.t('errors.attendance.resetFailed'))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ATTENDANCE_HISTORY })
      queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}
