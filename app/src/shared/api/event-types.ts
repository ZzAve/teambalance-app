import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from './api-error'
import { api } from './wirespec-client'

export type { EventTypeItem } from './generated/model/EventTypeItem'
export type { RosterRequirement } from './generated/model/RosterRequirement'
export type { PositionTarget } from './generated/model/PositionTarget'

import type { EventTypeItem } from './generated/model/EventTypeItem'
import type { RosterRequirement } from './generated/model/RosterRequirement'

export class EventTypeError extends ApiError {
  declare readonly code: 'EVENT_TYPE_NAME_TAKEN' | 'LAST_EVENT_TYPE' | 'INVALID_REQUEST' | 'FORBIDDEN' | 'NOT_FOUND'
  constructor(code: EventTypeError['code'], message: string, status: number) {
    super(status, code, message)
    this.name = 'EventTypeError'
  }
}

// A 409 means one of two very different things, and the caller has to say which — the server sends a
// discriminating `code`, but the generated client models the body as Unit, so the status is all we
// have here. The archive path is the only one that can hit LAST_EVENT_TYPE, so it maps its own.
const nameTaken = () => new EventTypeError('EVENT_TYPE_NAME_TAKEN', 'That event type already exists.', 409)
// The 400s this surface can produce: a blank or over-long name, a roster target naming a position
// that is not this team's, or a migration target that went stale between rendering and clicking.
// Declared in the contract precisely so they arrive here as a classified error rather than as an
// undeclared-status throw the UI cannot tell from a network failure.
const invalid = () => new EventTypeError('INVALID_REQUEST', "That didn't work — check the name and roster, then try again.", 400)
const forbidden = () => new EventTypeError('FORBIDDEN', 'You are not allowed to make this change.', 403)
const notFound = () => new EventTypeError('NOT_FOUND', 'Event type not found.', 404)

/**
 * Keyed by that flag so the two lists cache separately — an admin screen showing archived types must
 * not poison the picker's cache with rows it should never offer.
 */
export function useEventTypes(includeArchived = false) {
  return useQuery({
    queryKey: ['event-types', { includeArchived }],
    queryFn: async () => {
      const res = await api.listEventTypes({ includeArchived })
      return res.body
    },
    select: (data) => data.eventTypes,
    staleTime: Infinity,
  })
}

interface EventTypeInput {
  name: string
  color?: string
  rosterDefault: RosterRequirement
}

export function useCreateEventType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: EventTypeInput) => {
      const res = await api.createEventType({ body: input as EventTypeItem })
      if (res.status === 400) throw invalid()
      if (res.status === 409) throw nameTaken()
      if (res.status === 403) throw forbidden()
      return res.body
    },
    onSuccess: () => invalidate(queryClient),
  })
}

export function useUpdateEventType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: EventTypeInput & { id: string }) => {
      const res = await api.updateEventType({ id, body: input as EventTypeItem })
      if (res.status === 400) throw invalid()
      if (res.status === 409) throw nameTaken()
      if (res.status === 403) throw forbidden()
      if (res.status === 404) throw notFound()
      return res.body
    },
    onSuccess: () => invalidate(queryClient),
  })
}

/**
 * A 409 here is the last-active-type rule rather than a name clash — archiving carries no name — and
 * a 400 means the migration target went stale between the picker rendering and the click.
 */
export function useArchiveEventType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, migrateEventsTo }: { id: string; migrateEventsTo?: string }) => {
      const res = await api.archiveEventType({ id, body: { migrateEventsTo } })
      if (res.status === 400) throw invalid()
      if (res.status === 409) {
        throw new EventTypeError('LAST_EVENT_TYPE', 'A team must keep at least one active event type.', 409)
      }
      if (res.status === 403) throw forbidden()
      if (res.status === 404) throw notFound()
      return res.body
    },
    onSuccess: () => invalidate(queryClient),
  })
}

export function useUnarchiveEventType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const res = await api.unarchiveEventType({ id })
      if (res.status === 409) throw nameTaken()
      if (res.status === 403) throw forbidden()
      if (res.status === 404) throw notFound()
      return res.body
    },
    onSuccess: () => invalidate(queryClient),
  })
}

// Both event-type lists AND the events themselves: a type's roster default is resolved into every
// inheriting event's computed roster, so editing one changes the events payload without touching an
// event row. Archiving with a migration rewrites the events' type outright.
function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ['event-types'] })
  queryClient.invalidateQueries({ queryKey: ['events'] })
}
