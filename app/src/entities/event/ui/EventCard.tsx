import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { formatLocale } from '@shared/i18n/i18n'
import { AlignLeft, Clock, MapPin } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Card } from '@shared/ui/card'
import { InfoRow } from '@shared/ui/InfoRow'
import type { Event } from '@shared/api/events'
import { relativeEventLabel } from '../lib/relative-event-label'
import { EventDateChit } from './EventDateChit'
import { EventTypeBadge } from './EventTypeBadge'
import { RelativeTimeLabel } from './RelativeTimeLabel'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { EventAnswerRow } from './EventAnswerRow'

type AttendanceState = Event['myState']

// The cards' entrance plays once per page load: only the cards of the list's first data render get
// it, not the ones that mount later (back from an event, a filter change). Every card of one render
// reads this before any of their effects sets it. Reduced motion turns the animation off in global.css.
let listHasEntered = false

interface EventCardProps {
  event: Event
  /** The viewer's own answer — already carrying any optimistic pick from the page container. */
  myState: AttendanceState
  /** An attendance write is in flight for this event. */
  pending?: boolean
  /** Who set the viewer's answer, when it was not the viewer — resolved by the container (⑪). */
  setBy?: string | null
  onRespond: (state: AttendanceState) => void
  index?: number
  /** Injected so the relative label is deterministic in stories; defaults to the real clock. */
  now?: Date
  /** Start the roster panel expanded — the member's `Keep open` preference (ADR-0030 §6). */
  defaultRosterOpen?: boolean
  /** What the roster disclosure opens onto; see EventAnswerRow. */
  rosterPanel?: ReactNode | null
}

export function EventCard({
  event,
  myState,
  pending,
  setBy,
  onRespond,
  index = 0,
  now = new Date(),
  defaultRosterOpen,
  rosterPanel,
}: EventCardProps) {
  const routes = useTeamRoutes()
  const { t, i18n } = useTranslation()
  const date = new Date(event.startTime)
  const label = relativeEventLabel(event.startTime, now)
  const [enter] = useState(() => !listHasEntered)
  useEffect(() => {
    listHasEntered = true
  }, [])

  return (
    // Stretched-link pattern: the card itself is not an anchor. The title <Link> carries an
    // after:inset-0 overlay that makes the whole card clickable, so the answer row's controls can
    // sit above it as siblings rather than nested inside an <a>.
    <Card
      data-event-card=""
      data-set-by-teammate={setBy ? '' : undefined}
      style={{ animationDelay: enter ? `${index * 60}ms` : undefined, '--transition-name': `event-${event.id}` } as CSSProperties}
      className={`${enter ? 'card-enter ' : ''}card-shadow relative p-4 transition-[box-shadow] hover:card-shadow-hover motion-reduce:transition-none${setBy ? ' outline-2 outline-offset-2 outline-gold-ink' : ''}`}
    >
      <div className="flex gap-3.5">
        <EventDateChit date={date} type={event.eventType} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <EventTypeBadge type={event.eventType} />
            {label && <RelativeTimeLabel label={label} />}
          </div>

          <Link
            to={routes.event(event.id)}
            className="mt-1 block text-lead font-semibold leading-tight after:absolute after:inset-0"
          >
            {event.title}
          </Link>

          {/* The location is plain text: a maps link is a destination competing with the card's own
              (ADR-0030 §9). The references are not on the card for the same reason — see the detail
              page. */}
          <dl className="mt-3 space-y-2 text-small">
            <InfoRow icon={Clock} label={t('eventCard.time')}>
              <span className="font-semibold">
                {date.toLocaleTimeString(formatLocale(i18n.language), { hour: '2-digit', minute: '2-digit' })}
              </span>
            </InfoRow>
            {event.location && (
              <InfoRow icon={MapPin} label={t('eventCard.location')}>
                {event.location}
              </InfoRow>
            )}
            {event.description && (
              <InfoRow icon={AlignLeft} label={t('eventCard.description')}>
                <p className="line-clamp-2 text-muted-foreground">{event.description}</p>
              </InfoRow>
            )}
          </dl>
        </div>
      </div>

      {/* Answer row. Sibling of the chit+body row, so its rule spans the full card width, and
          `relative z-10` so the whole strip — spacing included — sits above the stretched-link
          overlay: a thumb aiming slightly high at a disclosure must not navigate instead (#324). */}
      <div className="relative z-10 mt-3 border-t border-border/40 pt-1">
        <EventAnswerRow
          roster={event.roster}
          myState={myState}
          pending={pending}
          setBy={setBy}
          onRespond={onRespond}
          defaultRosterOpen={defaultRosterOpen}
          rosterPanel={rosterPanel}
        />
      </div>
    </Card>
  )
}
