import { useId, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { formatLocale } from '@shared/i18n/i18n'
import { AlignLeft, CalendarDays, CalendarPlus, ChevronRight, Clock, ExternalLink, History, Link2, MapPin } from 'lucide-react'
import type { EventDetail } from '@shared/api/events'
import { Button } from '@shared/ui/button'
import { InfoRow } from '@shared/ui/InfoRow'
import { MapsLink } from '@shared/ui/MapsLink'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { SectionLabel } from '@shared/ui/SectionLabel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@shared/ui/sheet'
import { EventTypeBadge } from '@entities/event/ui/EventTypeBadge'
import { EventTypeIcon } from '@entities/event/ui/EventTypeIcon'
import { EventDetailSkeleton } from '@entities/event/ui/EventDetailSkeleton'
import { ReferenceChips } from '@entities/event/ui/ReferenceChips'
import { RoleBreakdown } from '@entities/event/ui/RoleBreakdown'
import { WhoIsComing } from '@entities/event/ui/WhoIsComing'
import { SeriesPeek } from '@entities/event/ui/SeriesPeek'
import type { SeriesPeek as SeriesPeekModel } from '@entities/event/lib/series-peek'
import { AttendeeList } from '@widgets/attendee-list/ui/AttendeeList'
import type { PositionRef } from '@entities/event/lib/lineup'
import { PageHeader } from '@widgets/page-header/ui/PageHeader'
import { AttendanceToggle, type AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { SubstitutesBlock, type SubstituteState } from '@features/call-in-substitutes/ui/SubstitutesBlock'
import { SubstituteSheet } from '@features/call-in-substitutes/ui/SubstituteSheet'
import { setByName } from '@entities/event/lib/attribution'

interface EventDetailViewProps {
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  backTo: string
  calendarHref?: string
  event: EventDetail | null
  currentUserId: string | null
  myState: AttendanceState
  myAttribution: string | null
  isPending?: boolean
  isSubstitutePending?: boolean
  onToggleMine: (state: AttendanceState) => void
  onRespond: (userId: string, state: AttendanceState) => void
  onSetSubstituteState: (substituteId: string, state: SubstituteState) => void
  onTakeOffSubstitute: (substituteId: string) => void
  onCallInSubstitutes: (position: PositionRef | null) => void
  seriesPeek: SeriesPeekModel | null
  positions?: { id: string; label: string; kind: string }[]
  adminActions?: ReactNode
  adminNotice?: ReactNode
  /** The viewer's Attendance History, mounted only while its sheet is open. */
  myHistory?: ReactNode
  /** A Member's Attendance History for the lineup's answer sheet. */
  memberHistory?: (userId: string) => ReactNode
}

export function EventDetailView({
  isLoading,
  isError,
  onRetry,
  backTo,
  calendarHref,
  event,
  currentUserId,
  myState,
  myAttribution,
  isPending = false,
  isSubstitutePending = false,
  onToggleMine,
  onRespond,
  onSetSubstituteState,
  onTakeOffSubstitute,
  onCallInSubstitutes,
  seriesPeek,
  positions,
  adminActions,
  adminNotice,
  myHistory,
  memberHistory,
}: EventDetailViewProps) {
  const { t, i18n } = useTranslation()
  const [openSubstituteId, setOpenSubstituteId] = useState<string | null>(null)
  const setById = useId()

  // The bar keeps its back link while the event loads, fails or is missing, so it doesn't jump
  // between the top-level and the nested shape on the way in.
  const header = <PageHeader title={event?.title ?? ''} backTo={backTo} backLabel={t('eventDetail.back')} />

  if (isLoading)
    return (
      <>
        {header}
        <EventDetailSkeleton />
      </>
    )
  if (isError)
    return (
      <>
        {header}
        <QueryErrorState
          title={t('eventDetail.loadFailed')}
          description={t('eventDetail.loadFailedHint')}
          onRetry={() => onRetry?.()}
        >
          <Button asChild variant="ghost">
            <Link to={backTo}>{t('eventDetail.back')}</Link>
          </Button>
        </QueryErrorState>
      </>
    )
  if (!event)
    return (
      <>
        {header}
        <div className="mt-4 flex flex-col items-start gap-3">
          <p>{t('eventDetail.notFound')}</p>
          <Button asChild>
            <Link to={backTo}>{t('eventDetail.back')}</Link>
          </Button>
        </div>
      </>
    )

  const date = new Date(event.startTime)
  const hasPositionTargets = event.roster.positions.some((p) => p.required != null)
  const openSubstitute = event.substitutes.find((s) => s.substituteId === openSubstituteId)

  return (
    <div>
      {header}

      <div className="mt-2 rounded-lg border border-border/40 bg-card p-5 shadow-sm">
        <div className="flex items-start gap-4">
          <EventTypeIcon type={event.eventType} size="md" />
          <div className="min-w-0">
            <EventTypeBadge type={event.eventType} />
            <h1 className="mt-1 font-display text-title font-bold leading-tight">{event.title}</h1>
          </div>
        </div>

        <dl className="mt-5 space-y-4 border-t border-border/40 pt-5 text-body">
          <InfoRow icon={CalendarDays} label={t('eventDetail.date')}>
            {date.toLocaleDateString(formatLocale(i18n.language), {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </InfoRow>
          <InfoRow icon={Clock} label={t('eventCard.time')}>
            {date.toLocaleTimeString(formatLocale(i18n.language), { hour: '2-digit', minute: '2-digit' })}
          </InfoRow>
          {event.location && (
            <InfoRow icon={MapPin} label={t('eventCard.location')}>
              <MapsLink
                location={event.location}
                className="inline-flex items-center gap-1.5 font-medium text-blue underline decoration-blue/30 underline-offset-4 hover:decoration-blue"
              >
                {event.location}
                <ExternalLink size={14} className="shrink-0" aria-hidden />
              </MapsLink>
            </InfoRow>
          )}
          {event.description && (
            <InfoRow icon={AlignLeft} label={t('eventCard.description')}>
              <p className="leading-relaxed text-muted-foreground">{event.description}</p>
            </InfoRow>
          )}
          {event.references.length > 0 && (
            <InfoRow icon={Link2} label={t('eventDetail.additionalInfo')}>
              <ReferenceChips references={event.references} max={event.references.length} />
            </InfoRow>
          )}
        </dl>

        {calendarHref && (
          <Link
            to={calendarHref}
            className="mt-5 flex items-center gap-2 border-t border-border/40 pt-4 text-small font-medium text-blue"
          >
            <CalendarPlus size={16} className="shrink-0" aria-hidden />
            {t('eventDetail.addToCalendar')}
            <ChevronRight size={16} className="ml-auto shrink-0" aria-hidden />
          </Link>
        )}
      </div>

      {adminNotice && <div className="mt-4">{adminNotice}</div>}

      {currentUserId && (
        <div className="mt-6">
          <div className="mb-3 flex items-center gap-1.5">
            <SectionLabel as="p">{t('eventDetail.yourResponse')}</SectionLabel>
            {/* Always offered: after a reset the answer is Not Responded and the History is not empty. */}
            {myHistory && (
              <Sheet>
                <SheetTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('history.title')}
                    aria-describedby={myAttribution ? setById : undefined}
                    className={`relative -my-3.5 flex size-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${myAttribution ? 'text-gold-ink' : 'text-muted-foreground'}`}
                  >
                    <span className="relative">
                      <History size={16} aria-hidden />
                      {myAttribution && (
                        <span data-testid="history-dot" className="absolute -right-1 -top-1 size-2 rounded-full bg-gold-ink ring-2 ring-background" />
                      )}
                    </span>
                  </button>
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>{t('history.title')}</SheetTitle>
                    <SheetDescription>{event.title}</SheetDescription>
                  </SheetHeader>
                  {myHistory}
                </SheetContent>
              </Sheet>
            )}
          </div>
          {/* Named group so this primary control is distinct from the per-row controls in the list
              below — the viewer now has a row of their own there too. */}
          <div role="group" aria-label={t('eventDetail.yourResponse')}>
            <AttendanceToggle value={myState} disabled={isPending} onToggle={onToggleMine} />
          </div>
          {/* You learn a teammate changed your answer right where you would change it back (⑪). */}
          {myAttribution && <p id={setById} className="mt-2 text-caption text-muted-foreground">{t('attendee.setBy', { name: myAttribution })}</p>}
        </div>
      )}

      {/* One card for the people: who's coming (players, subs and staff role) on top, then the
          lineup by position below a divider. Below the viewer's own answer, which is what most
          visits are for. Where no position carries a target, RoleBreakdown stays as the per-role
          fallback (⑥). */}
      <div className="mt-6 overflow-hidden rounded-lg border border-border/40 bg-card shadow-sm">
        <WhoIsComing roster={event.roster} staffRoles={positions?.filter((p) => p.kind === 'STAFF')} />
        <div className="border-t border-border/40">
          <SectionLabel as="h2" className="px-4 pt-3">
            {t('lineup.heading')}
          </SectionLabel>
          {!hasPositionTargets && <RoleBreakdown breakdown={event.attendanceSummary.roleBreakdown} />}
          <AttendeeList
            attendees={event.attendances}
            roster={event.roster}
            currentUserId={currentUserId}
            onRespond={onRespond}
            pending={isPending}
            substitutes={event.substitutes}
            onOpenSubstitute={setOpenSubstituteId}
            onFindSubstitute={onCallInSubstitutes}
            positionOrder={positions?.map((p) => p.label)}
            history={memberHistory}
          />
        </div>
      </div>

      <SubstitutesBlock
        substitutes={event.substitutes}
        members={event.attendances}
        onSetState={onSetSubstituteState}
        onOpen={setOpenSubstituteId}
        onCallIn={() => onCallInSubstitutes(null)}
        pending={isSubstitutePending}
      />
      <SubstituteSheet
        substitute={openSubstitute ?? null}
        setBy={openSubstitute ? setByName(openSubstitute.changedBy, event.attendances) : null}
        onSetState={onSetSubstituteState}
        onTakeOff={onTakeOffSubstitute}
        onClose={() => setOpenSubstituteId(null)}
        pending={isSubstitutePending}
      />

      {seriesPeek && <SeriesPeek peek={seriesPeek} />}

      {adminActions && (
        <div className="mt-6 flex flex-wrap gap-2.5 border-t border-border/40 pt-5">{adminActions}</div>
      )}
    </div>
  )
}

