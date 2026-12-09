import { useState, type ComponentProps, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { CalendarDays } from 'lucide-react'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { useViewTransitionValue } from '@shared/lib/use-view-transition-value'
import { EventListView } from '@entities/event/ui/EventListView'
import { EventFiltersView } from '@features/filter-event-types/ui/EventFiltersView'
import { KeepPanelsOpenRow } from '@features/event-panel-view/ui/KeepPanelsOpenRow'
import { PageHeader } from '@widgets/page-header/ui/PageHeader'
import { SectionHeading } from '@shared/ui/SectionHeading'
import { eventsPageSignature } from '../lib/events-page-signature'

interface EventsPageViewProps {
  /** The admin's "New Event" trigger; absent for members. */
  createAction?: ReactNode
  /** The page places the open filters itself and adds the view switch as their last row. */
  filters: Omit<ComponentProps<typeof EventFiltersView>, 'inlineSlot' | 'viewRow'>
  panelMenu: ComponentProps<typeof KeepPanelsOpenRow>
  /** The Next Up hero, when (and only when) one is due — no placeholder in its place. */
  hero?: ReactNode
  /** Which event the hero shows: a change of it is animated, an old and a new hero cross-fading in place. */
  heroEventId?: string
  /** One button per event type with blanks left; renders nothing when there are none. */
  bulkBar?: ReactNode
  list: ComponentProps<typeof EventListView>
  /** A Platform Admin acting as this team has no calendar links of their own (ADR-0024). */
  hideCalendarLink?: boolean
}

export function EventsPageView({
  createAction,
  filters,
  panelMenu,
  hero: heroProp,
  heroEventId,
  bulkBar: bulkBarProp,
  list: listProp,
  hideCalendarLink,
}: EventsPageViewProps) {
  // Hero, bulk bar and list change together, so they are committed together inside one view
  // transition (global.css, `.list-motion`); the filter row and heading follow at once.
  const { hero, bulkBar, list } = useViewTransitionValue(
    { hero: heroProp, bulkBar: bulkBarProp, list: listProp },
    eventsPageSignature({ heroEventId, list: listProp }),
  )
  const routes = useTeamRoutes()
  const { t } = useTranslation()
  const [filtersSlot, setFiltersSlot] = useState<HTMLElement | null>(null)

  return (
    <div>
      <PageHeader title={t('events.title')} />
      <div className="flex items-center justify-between gap-2">
        {/* A section heading, not a second title: the page's one title is "Events" in the bar. */}
        <SectionHeading className="shrink-0">
          {filters.showPast ? t('events.listAll') : t('events.listUpcoming')}
        </SectionHeading>
        {/* Wraps instead of overflowing: an admin with an active filter (Clear filters) is wider than a phone. */}
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
          {createAction}
          {/* Always mounted: the filters now own the only route to past events, so they
              must not disappear with the event types they also happen to host. */}
          <EventFiltersView {...filters} inlineSlot={filtersSlot} viewRow={<KeepPanelsOpenRow {...panelMenu} />} />
          {!hideCalendarLink && (
            <Link
              to={routes.calendar}
              aria-label={t('events.calendarLinks')}
              className="flex h-11 w-11 items-center justify-center rounded-md border border-border/60 bg-card text-muted-foreground transition-colors hover:text-foreground"
            >
              <CalendarDays size={16} />
            </Link>
          )}
        </div>
      </div>

      <div ref={setFiltersSlot} />

      {hero}

      {bulkBar}

      <EventListView {...list} />
    </div>
  )
}
