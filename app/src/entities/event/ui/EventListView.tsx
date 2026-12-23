import type { ReactNode } from 'react'
import type { Event } from '@shared/api/events'
import { Skeleton } from '@shared/ui/skeleton'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { attributionName } from '../lib/attribution'
import { EventCard } from './EventCard'
import { useSetByOthersList } from './SetByOthers.prototype' // PROTOTYPE
import { useTranslation } from 'react-i18next'

type AttendanceState = Event['myState']

interface EventListViewProps {
  /** Already filtered, already sorted, and with the hero event removed by the container. */
  events: Event[]
  isLoading?: boolean
  error?: unknown
  /** Refetches the events after a failed load. */
  onRetry: () => void
  emptyMessage?: string
  /** A second line under the empty message: what happens next (for a member, when nothing is planned). */
  emptyHint?: string
  /** The way out of an empty list, e.g. an admin's "Create the first event". */
  emptyAction?: ReactNode
  /** Injected so relative labels are deterministic in stories; defaults to the real clock. */
  now?: Date
  /** Fires the viewer's attendance write for one event. Wired by the page container (the route). */
  onRespond?: (eventId: string, state: AttendanceState) => void
  /** The events with an attendance write in flight: their readiness badge stays pending (⑤). */
  pendingEventIds?: string[]
  /** The viewer, to tell an answer they set themselves from one a teammate set for them (⑪). */
  currentUserId?: string | null
  /** Every card's roster panel starts expanded — the member's `Keep open` preference (ADR-0030 §6). */
  defaultRosterOpen?: boolean
  /**
   * What each card's roster disclosure opens onto. A function of the event because the panel is
   * built per event; left out, a card's verdict is a plain label with nothing to expand.
   */
  rosterPanel?: (event: Event) => ReactNode | null
}

export function EventListView({
  events,
  isLoading = false,
  error,
  onRetry,
  emptyMessage,
  emptyHint,
  emptyAction,
  now,
  onRespond,
  pendingEventIds = [],
  currentUserId,
  defaultRosterOpen,
  rosterPanel,
}: EventListViewProps) {
  const { t } = useTranslation()
  const renderCard = (event: Event, idx = 0) => {
    const mine = currentUserId ? event.attendances.find((a) => a.userId === currentUserId) : undefined
    const setBy = mine ? attributionName(mine, event.attendances) : null
    return (
      <EventCard
        key={event.id}
        event={event}
        index={idx}
        now={now}
        myState={event.myState}
        pending={pendingEventIds.includes(event.id)}
        setBy={setBy}
        onRespond={(state) => onRespond?.(event.id, state)}
        defaultRosterOpen={defaultRosterOpen}
        rosterPanel={rosterPanel?.(event)}
      />
    )
  }
  const proto = useSetByOthersList(events, currentUserId) // PROTOTYPE
  // Data wins: keep showing cached events even when a background refetch is loading or has errored,
  // so a transient failure never blanks a list the user is already looking at.
  if (events.length === 0) {
    if (isLoading) return <EventListSkeleton />
    if (error) return <QueryErrorState title={t('events.loadFailed')} onRetry={onRetry} />
    return (
      <div className="mt-4 flex flex-col items-start gap-3">
        <div>
          <p className="text-muted-foreground">{emptyMessage ?? t('events.empty.noneUpcoming')}</p>
          {emptyHint && <p className="mt-1 text-small text-muted-foreground">{emptyHint}</p>}
        </div>
        {emptyAction}
      </div>
    )
  }

  return (
    <>
      {proto.above}
      <div className="mt-4 flex flex-col gap-3">
        {proto.visible.map((event, idx) => (
          <div key={event.id}>{proto.wrap(event, renderCard(event, idx))}</div>
        ))}
      </div>
    </>
  )
}

function EventListSkeleton() {
  const { t } = useTranslation()
  return (
    <div className="mt-4 flex flex-col gap-3" role="status" aria-label={t('events.loading')}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-lg border border-border/40 bg-card p-3.5 shadow-sm">
          <div className="flex gap-3.5">
            <Skeleton className="h-[62px] w-[54px] shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-16 rounded-full" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </div>
          <div className="mt-3 border-t border-border/40 pt-3">
            <Skeleton className="h-6 w-40 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}
