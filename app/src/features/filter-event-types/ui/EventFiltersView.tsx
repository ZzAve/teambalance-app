import { useId, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { SlidersHorizontal } from 'lucide-react'
import type { EventTypeItem } from '@shared/api/event-types'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { ATTENDANCE_WORDS } from '@entities/event/lib/attendance-words'
import { SectionLabel } from '@shared/ui/SectionLabel'
import { Switch } from '@shared/ui/switch'
import { Chip } from '@shared/ui/chip'
import { EventTypeChip } from '@entities/event/ui/EventTypeChip'
import { useEscapeToClose } from '@shared/lib/use-escape-to-close'
import { ALL_ATTENDANCE_STATES } from '@entities/event/lib/attendance-states'
import { ALL_TURNOUT_BUCKETS, type TurnoutBucket } from '../model/turnout'
import { useTranslation } from 'react-i18next'
import { i18n } from '@shared/i18n/i18n'

interface EventFiltersViewProps {
  eventTypes: EventTypeItem[]
  /** Ids of the types currently shown. Every id active = no type filter in effect. */
  activeTypeIds: Set<string>
  /** Attendance States currently shown. Every state active = no answer filter in effect. */
  activeStates: Set<AttendanceState>
  /** Turnout bands currently shown. Every band active = no turnout filter in effect. */
  activeTurnouts: Set<TurnoutBucket>
  showTurnout: boolean
  showPast: boolean
  /** How many events survive the current filter — announced, never shown (ADR-0029). */
  resultCount: number
  setByOthersOnly: boolean
  /** Events in scope where a teammate set the viewer's answer: the chip's count and the gold dot. */
  setByOthersCount: number
  onToggleSetByOthers: () => void
  onToggleType: (typeId: string) => void
  onToggleState: (state: AttendanceState) => void
  onToggleTurnout: (bucket: TurnoutBucket) => void
  onToggleShowPast: (showPast: boolean) => void
  /** Resets every dimension. Offered next to the trigger whenever a filter is in effect. */
  onClearFilters: () => void
  /**
   * Where the filters open: an element below the page header, so the open section pushes the list
   * down. Null until the page has mounted it; nothing opens until then.
   */
  inlineSlot: HTMLElement | null
  /** A last row for the open section: the page's view switch ("Keep panels open"). */
  viewRow?: ReactNode
}

/** The answer chips, worded as the member's own answer control words them (#273, GLOSSARY.md).
 *  Exported for `EventFiltersView.chips.test.ts` — a bare `text-gold` fails contrast as ink (#336),
 *  so `inactive` must always reach for `text-gold-ink` instead. */
export const STATE_CHIPS: { state: AttendanceState; label: string; active: string; inactive: string }[] = [
  {
    state: 'ATTENDING',
    get label() { return ATTENDANCE_WORDS.ATTENDING.word },
    active: 'bg-green-dark border-green-dark text-white',
    inactive: 'border-green/40 text-green-ink',
  },
  {
    state: 'MAYBE',
    get label() { return ATTENDANCE_WORDS.MAYBE.word },
    active: 'bg-gold border-gold text-gold-foreground',
    inactive: 'border-gold/40 text-gold-ink',
  },
  {
    state: 'ABSENT',
    get label() { return ATTENDANCE_WORDS.ABSENT.word },
    active: 'bg-red-dark border-red-dark text-white',
    inactive: 'border-red/40 text-red-ink',
  },
  {
    state: 'NOT_RESPONDED',
    get label() { return ATTENDANCE_WORDS.NOT_RESPONDED.word },
    // No semantic color: not responding is the absence of an answer, not a fourth verdict.
    active: 'bg-muted-foreground border-muted-foreground text-white',
    inactive: 'border-muted-foreground/40 text-muted-foreground',
  },
]

/**
 * The Turnout chips, in the order the bands run from most to least short of people. The first three
 * carry the card's own roster tones — red / gold / green — so the filter and the card say the same
 * thing about a state. `No target set` carries none: a tally and a social are not verdicts, and
 * colouring them would invent the judgement the card deliberately withholds (ADR-0029 §4).
 */
export const TURNOUT_CHIPS: { bucket: TurnoutBucket; label: string; active: string; inactive: string }[] = [
  {
    bucket: 'missing-position',
    get label() { return i18n.t('filters.band.missing-position') },
    active: 'bg-red-dark border-red-dark text-white',
    inactive: 'border-red/40 text-red-ink',
  },
  {
    bucket: 'spots-open',
    get label() { return i18n.t('filters.band.spots-open') },
    active: 'bg-gold border-gold text-gold-foreground',
    inactive: 'border-gold/40 text-gold-ink',
  },
  {
    bucket: 'covered',
    get label() { return i18n.t('filters.band.covered') },
    active: 'bg-green-dark border-green-dark text-white',
    inactive: 'border-green/40 text-green-ink',
  },
  {
    bucket: 'no-target',
    get label() { return i18n.t('filters.band.no-target') },
    active: 'bg-muted-foreground border-muted-foreground text-white',
    inactive: 'border-muted-foreground/40 text-muted-foreground',
  },
]

function Divider() {
  return <div className="-mx-3.5 my-3.5 h-px bg-border/60" />
}

export function EventFiltersView({
  eventTypes,
  activeTypeIds,
  activeStates,
  activeTurnouts,
  showTurnout,
  showPast,
  resultCount,
  setByOthersOnly,
  setByOthersCount,
  onToggleSetByOthers,
  onToggleType,
  onToggleState,
  onToggleTurnout,
  onToggleShowPast,
  onClearFilters,
  inlineSlot,
  viewRow,
}: EventFiltersViewProps) {
  const [open, setOpen] = useState(false)
  const setByOthersDotId = useId()
  // A dot on the trigger so an active filter is visible with the section closed — otherwise a
  // filtered list looks like an empty one. Every dimension counts, or the answer chips would narrow
  // the list invisibly.
  const hasActiveFilter =
    showPast ||
    setByOthersOnly ||
    activeTypeIds.size < eventTypes.length ||
    activeStates.size < ALL_ATTENDANCE_STATES.length ||
    activeTurnouts.size < ALL_TURNOUT_BUCKETS.length

  const { t } = useTranslation()
  useEscapeToClose(open, () => setOpen(false))

  const content = (
    <>
      {/* A team with no event types (or a types request that failed) still gets the past
          toggle — it is the only way to reach past events now that the tab bar is gone. */}
      {eventTypes.length > 0 && (
        <>
          <div role="group" aria-labelledby="event-types-filter-heading">
            <SectionLabel as="h3" id="event-types-filter-heading" className="mb-2.5">
              {t('filters.eventTypes')}
            </SectionLabel>
            <div className="flex flex-wrap gap-2">
              {eventTypes.map((type) => (
                <EventTypeChip
                  key={type.id}
                  type={type}
                  pressed={activeTypeIds.has(type.id)}
                  onToggle={() => onToggleType(type.id)}
                />
              ))}
            </div>
          </div>

          <Divider />
        </>
      )}

      <div role="group" aria-labelledby="your-answer-filter-heading">
        <SectionLabel as="h3" id="your-answer-filter-heading" className="mb-2.5">
          {t('filters.yourAnswer')}
        </SectionLabel>
        <div className="flex flex-wrap gap-2">
          {STATE_CHIPS.map(({ state, label, active, inactive }) => (
            <Chip
              key={state}
              pressed={activeStates.has(state)}
              onToggle={() => onToggleState(state)}
              activeClassName={active}
              inactiveClassName={inactive}
            >
              {label}
            </Chip>
          ))}
          {/* Kept while on with nothing left, so the Member can switch it off again. */}
          {(setByOthersCount > 0 || setByOthersOnly) && (
            <Chip
              pressed={setByOthersOnly}
              onToggle={onToggleSetByOthers}
              // text-card reads on gold-ink in both themes: light on the dark gold, dark on the plain gold.
              activeClassName="bg-gold-ink border-gold-ink text-card"
              inactiveClassName="border-gold-ink text-gold-ink"
            >
              {t('filters.setByOthers', { count: setByOthersCount })}
            </Chip>
          )}
        </div>
      </div>

      {showTurnout && (
        <>
          <Divider />

          <div role="group" aria-labelledby="turnout-filter-heading">
            <SectionLabel as="h3" id="turnout-filter-heading" className="mb-2.5">
              {t('filters.turnout')}
            </SectionLabel>
            <div className="flex flex-wrap gap-2">
              {TURNOUT_CHIPS.map(({ bucket, label, active, inactive }) => (
                <Chip
                  key={bucket}
                  pressed={activeTurnouts.has(bucket)}
                  onToggle={() => onToggleTurnout(bucket)}
                  activeClassName={active}
                  inactiveClassName={inactive}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </div>
        </>
      )}

      <Divider />

      <div className="flex items-center justify-between gap-2.5">
        <div>
          <div className="text-small font-semibold">{t('filters.showPast')}</div>
          <div className="mt-0.5 text-caption text-muted-foreground">
            {showPast ? t('filters.showPastOn') : t('filters.showPastOff')}
          </div>
        </div>
        <Switch checked={showPast} onCheckedChange={onToggleShowPast} aria-label={t('filters.showPast')} />
      </div>
    </>
  )

  return (
    <div className="flex items-center gap-2">
      {/* A restored filter must never be invisible (ADR-0030 §2). The dot below says *that*
          something is filtered; this says how to undo it — the one thing a member who did not set
          the filter this visit actually needs. Deliberately not a summary chip row naming the active
          filters: variable height above a list on a phone is the cost a closed filter control
          avoids (ADR-0029 §4). */}
      {hasActiveFilter && (
        <button
          onClick={onClearFilters}
          className="flex h-11 shrink-0 items-center rounded-md border border-border/60 bg-card px-3 text-caption font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          {t('filters.clear')}
        </button>
      )}

      <div className="relative">
        <button
          aria-label={t('filters.button')}
          aria-expanded={open}
          // The button's aria-label hides its content, so the dot's text is attached as a description.
          aria-describedby={setByOthersCount > 0 ? setByOthersDotId : undefined}
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          className="relative flex h-11 w-11 items-center justify-center rounded-md border border-border/60 bg-card text-muted-foreground transition-colors hover:text-foreground"
        >
          <SlidersHorizontal size={16} />
          {setByOthersCount > 0 && (
            <>
              <span
                data-testid="set-by-others-dot"
                className="absolute left-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-background bg-gold-ink"
              />
              <span id={setByOthersDotId} className="sr-only">
                {t('filters.setByOthersDot')}
              </span>
            </>
          )}
          {hasActiveFilter && (
            <span
              data-testid="active-filter-dot"
              className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-background bg-blue"
            />
          )}
        </button>

        {/* The result count is announced, not shown: a member who taps a chip gets no other
            feedback that the list below moved. */}
        <p aria-live="polite" className="sr-only">
          {t('filters.result', { count: resultCount })}
        </p>

        {open &&
          inlineSlot &&
          createPortal(
            <div role="region" aria-label={t('filters.button')} className="mt-3 rounded-lg border border-border/60 bg-card p-3.5">
              {content}
              {viewRow && (
                <>
                  <Divider />
                  {viewRow}
                </>
              )}
            </div>,
            inlineSlot,
          )}
      </div>
    </div>
  )
}
