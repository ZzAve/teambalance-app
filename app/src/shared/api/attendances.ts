import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiErrorOf } from './api-error'
import { api } from './wirespec-client'
import { applyOptimisticAttendanceToCache } from './attendance-cache'
import { patchCachedEvents, rollBack } from './event-cache'
import { useCurrentUser } from './auth'
import type { AttendanceEntry } from './events'
import { i18n } from '@shared/i18n/i18n'
import { hapticTap } from '@shared/lib/haptic-tap'

type AttendanceState = AttendanceEntry['state']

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
  const actorId = useCurrentUser()?.id ?? null
  return useMutation({
    mutationKey: SET_ATTENDANCE,
    mutationFn: async ({ eventId, userId, state }: SetAttendanceVars) => {
      const res = await api.setAttendance({ eventId, userId, body: { state } })
      if (res.status === 404) throw apiErrorOf(res, 'Attendance not found')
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
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['events'] }),
  })
}

interface BulkAttendVars {
  userId: string
  eventIds: string[]
}

export function useBulkAttend() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, eventIds }: BulkAttendVars) => {
      const res = await api.bulkAttend({ body: { userId, eventIds, state: 'ATTENDING' } })
      return res.body.eventIds
    },
    onMutate: hapticTap,
    onError: () => {
      toast.error(i18n.t('errors.attendance.setFailed'))
    },
    onSettled: () => {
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
      queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}
