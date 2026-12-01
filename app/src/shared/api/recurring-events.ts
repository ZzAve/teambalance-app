import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from './api-error'
import { api } from './wirespec-client'
import type { CreateRecurringEventsRequest } from './generated/model/CreateRecurringEventsRequest'

export type { CreateRecurringEventsRequest } from './generated/model/CreateRecurringEventsRequest'
export type { RecurrenceRule } from './generated/model/RecurrenceRule'
export type { RecurrenceFrequency } from './generated/model/RecurrenceFrequency'
export type { Weekday } from './generated/model/Weekday'
export type { RecurringEventSeries } from './generated/model/RecurringEventSeries'

type RecurringCreateReason = 'outside-season' | 'over-cap' | 'empty' | 'unknown'

export class RecurringCreateError extends ApiError {
  constructor(
    readonly reason: RecurringCreateReason,
    status: number,
    code?: string,
  ) {
    super(status, code, reason)
    this.name = 'RecurringCreateError'
  }
}

const REASON_BY_CODE: Record<string, RecurringCreateReason> = {
  EVENT_OUTSIDE_SEASON: 'outside-season',
  RECURRENCE_EXCEEDS_CAP: 'over-cap',
  EMPTY_RECURRENCE: 'empty',
}

export function useCreateRecurringEvents() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: CreateRecurringEventsRequest) => {
      const res = await api.createRecurringEvents({ body })
      if (res.status === 201) return res.body
      if (res.status === 422) {
        // The 422 body carries a machine-readable `code` (GlobalExceptionHandler); the three
        // recurrence rejections must not be conflated into one message.
        const code = (res.body as unknown as { code?: string } | undefined)?.code
        throw new RecurringCreateError((code && REASON_BY_CODE[code]) || 'unknown', res.status, code)
      }
      throw new RecurringCreateError('unknown', res.status)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['events'] }),
  })
}
