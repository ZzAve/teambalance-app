import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { formatLocale } from '@shared/i18n/i18n'
import { useId, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { AlignLeft, Check, ChevronDown, Clock, HelpCircle, MapPin, Users, X } from 'lucide-react'
import type { Event } from '@shared/api/events'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { ATTENDANCE_WORDS } from '@entities/event/lib/attendance-words'
import { ReadinessBadge } from '@entities/event/ui/ReadinessBadge'
import { panelNoun } from '@entities/event/lib/roster-view'
import { SectionLabel } from '@shared/ui/SectionLabel'
import { heroCountdown } from '../lib/countdown'
import { heroColors } from '@entities/event/lib/hero-ink'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { eventTypeName } from '@entities/event/lib/event-type-name'

interface NextEventHeroViewProps {
  event: Event
  myState: AttendanceState
  isSaving?: boolean
  onRespond: (state: AttendanceState) => void
  now?: Date
  lineup?: ReactNode
  defaultRosterOpen?: boolean
  /** A teammate set the viewer's current answer on this event. */
  setByTeammate?: boolean
}

/**
 * The three answers the hero offers, in the order every other answer control uses (ADR-0041).
 *
 * Each `ink` is the colour on the chosen button, which is white in both themes, so the inks must be
 * the values that clear 4.5:1 on white in both: green-dark and red-dark hold their value in dark
 * mode, while gold-ink is re-pointed to gold-dark there (2.6:1 on white, #336), so the hero keeps
 * gold-ink's light value by hand.
 */
const ANSWERS: { state: AttendanceState; Icon: ComponentType<{ size?: number }>; ink: string }[] = [
  { state: 'ATTENDING', Icon: Check, ink: 'var(--color-green-dark)' },
  { state: 'MAYBE', Icon: HelpCircle, ink: '#8C6600' },
  { state: 'ABSENT', Icon: X, ink: 'var(--color-red-dark)' },
]

/**
 * Prop-only, and mounted conditionally — the parent decides whether there is a hero at all
 * (`selectHeroEvent`), and drops the event from the list below so it never renders twice. There is
 * deliberately no empty state here: when nothing is near, the page has no hero, not a hero saying
 * nothing is near.
 */
export function NextEventHeroView({
  event,
  myState,
  isSaving = false,
  onRespond,
  now = new Date(),
  lineup,
  defaultRosterOpen = false,
  setByTeammate = false,
}: NextEventHeroViewProps) {
  const routes = useTeamRoutes()
  const { t, i18n } = useTranslation()
  const locale = formatLocale(i18n.language)
  const [lineupOpen, setLineupOpen] = useState(defaultRosterOpen)
  // `Keep open` is a preference, not merely an initial value: when it flips, follow it — the same
  // render-time reset EventAnswerRow does, so the hero and the cards open and close together.
  const [appliedDefault, setAppliedDefault] = useState(defaultRosterOpen)
  if (appliedDefault !== defaultRosterOpen) {
    setAppliedDefault(defaultRosterOpen)
    setLineupOpen(defaultRosterOpen)
  }
  const lineupId = useId()
  const noun = panelNoun(event.roster)
  const date = new Date(event.startTime)
  const countdown = heroCountdown(event.startTime, now)
  const answered = myState !== 'NOT_RESPONDED'
  // Ink, ground and tints are chosen together so every text on the card clears 4.5:1 (lib/hero-ink).
  const { ink, wash, from, to } = heroColors(event.eventType.color)

  return (
    <section
      aria-label={t('hero.label')}
      data-event-hero=""
      data-set-by-teammate={setByTeammate ? '' : undefined}
      className={`relative mt-4 overflow-hidden rounded-lg p-4 text-hero-ink${setByTeammate ? ' outline-2 outline-offset-2 outline-gold-ink' : ''}`}
      style={{
        '--hero-ink': ink,
        '--hero-wash': wash,
        background: `linear-gradient(135deg, ${from} 0%, ${to} 100%)`,
        boxShadow: `0 14px 34px color-mix(in srgb, ${from} 18%, transparent)`,
      } as CSSProperties}
    >
      {/* The hero names no setter, so the gold outline needs words for a screen reader. */}
      {setByTeammate && <span className="sr-only">{t('hero.setByTeammate')}</span>}

      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-10 h-[150px] w-[150px] rounded-full bg-hero-wash/15 blur-sm"
      />

      {/* pointer-events-none: this block sits above the title's stretched overlay (z-10 keeps it
          clear of the decorative blur), so without it the countdown would be a dead patch. */}
      <div className="pointer-events-none absolute right-4 top-4 z-10 text-right">
        <span className="font-display block text-title font-extrabold leading-none">
          {countdown.value}
        </span>
        <span className="text-caption">{countdown.unit}</span>
      </div>

      {/* Every text is full ink: a faded ink drops under 4.5:1 on the lighter grounds. Never fade a
          row with `opacity` either — it forms its own stacking context and would paint *above* the
          title's stretched overlay, punching a dead hole in the card's hit area. */}
      <div className="flex items-center gap-2 pr-12">
        <SectionLabel as="p" className="text-hero-ink">
          {t('hero.label')}
        </SectionLabel>
        {/* The card's type tag, in the hero's ink: the type's own tint has no contrast on its own colour. */}
        <span className="rounded-full bg-hero-wash/20 px-2 py-0.5 text-caption font-semibold">
          {eventTypeName(event.eventType)}
        </span>
      </div>

      <h3 className="font-display mb-1 mt-2 pr-12 text-title font-extrabold leading-[1.08]">
        {/* Stretched-link pattern, as EventCard uses in the list below: the card is not an anchor,
            the title's after:inset-0 overlay makes the whole hero open the event. The controls that
            live inside it — the RSVP buttons, the lineup disclosure — are lifted back above the
            overlay with relative z-10, so widening the target costs none of them.
            Hover and focus hang off this link (a wash, no underline: the whole card is the link)
            rather than a `group` on the card, because the overlay *is* the link's own hit area: the
            wash then answers exactly where a tap would navigate, and stays quiet over the controls,
            which are not part of it. The ring is inset so `overflow-hidden` can't clip it, and
            traces the real target — the whole card. */}
        <Link
          to={routes.event(event.id)}
          className="after:absolute after:inset-0 after:rounded-lg after:bg-hero-wash/0 after:transition-colors after:duration-200 hover:after:bg-hero-wash/[0.07] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-hero-ink"
        >
          {event.title}
        </Link>
      </h3>

      <p className="flex flex-wrap items-center gap-1.5 text-small">
        <Clock size={13} className="shrink-0" />
        {date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}
        {' · '}
        {date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
      </p>

      {event.location && (
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-small">
          <MapPin size={13} className="shrink-0" />
          {/* Plain text, as on the list cards: a maps link would compete with the card's own
              (ADR-0030 §9). */}
          {event.location}
        </p>
      )}

      {event.description && (
        <p className="mt-1 flex items-start gap-1.5 text-small">
          <AlignLeft size={13} className="mt-[3px] shrink-0" />
          <span className="line-clamp-2">{event.description}</span>
        </p>
      )}

      {/* The headcount and the viewer's answer on the left; the roster verdict on the right (#275).
          One row, not two: with no verdict to give the badge renders nothing and the row collapses
          to the height of the status line, so a social reserves no space for a chip it never shows.
          The badge is deliberately *not* lifted above the stretched overlay — it is information, not
          a control, so tapping it opens the event like the rest of the passive rows. */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-small">
          <Users size={13} className="shrink-0" />
          {t('hero.going', { count: event.attendanceSummary.attending, status: ATTENDANCE_WORDS[myState].status })}
        </p>
        <ReadinessBadge roster={event.roster} variant="hero" pending={isSaving} />
      </div>

      {/* Only the answer the viewer has given is solid; the others recede. With no answer yet all
          three are equal and a notch brighter than once an answer exists, so an open question reads
          as open (ADR-0041, amended 2026-12-08). min-h-11 holds the 44px touch target (F7); px-2 keeps
          three labels off the edge at 360px. */}
      <div className="relative z-10 mt-3.5 flex gap-1.5 min-[360px]:gap-2">
        {ANSWERS.map(({ state, Icon, ink }) => {
          const chosen = myState === state
          return (
            <button
              key={state}
              aria-pressed={chosen}
              disabled={isSaving}
              onClick={() => onRespond(state)}
              style={chosen ? { color: ink } : undefined}
              className={[
                'flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-1.5 py-2.5 min-[360px]:px-2 text-small font-bold transition-[background-color,color,transform] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-ink',
                chosen ? 'bg-white' : answered ? 'bg-hero-wash/12 text-hero-ink' : 'bg-hero-wash/20 text-hero-ink',
                isSaving ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
              ].join(' ')}
            >
              <span className="shrink-0 max-[359px]:hidden"><Icon size={16} /></span>
              {ATTENDANCE_WORDS[state].word}
            </button>
          )
        })}
      </div>

      {/* The lineup's disclosure, a quieter row under the answers: it is a way in, not a third
          answer. Lifted above the stretched overlay like the buttons; min-h-11 keeps the target. */}
      {lineup && (
        <button
          type="button"
          aria-expanded={lineupOpen}
          aria-controls={lineupOpen ? lineupId : undefined}
          onClick={() => setLineupOpen((open) => !open)}
          className="relative z-10 mt-2 flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-hero-wash/10 px-3 text-small font-semibold text-hero-ink transition-colors hover:bg-hero-wash/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-ink"
        >
          {lineupOpen ? t('hero.hide', { noun }) : t('hero.show', { noun })}
          <ChevronDown
            size={14}
            aria-hidden
            className={`transition-transform duration-200 ${lineupOpen ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {/* On a light surface of its own: the panel is drawn in the card's palette. relative z-10 lifts
          its chips above the stretched overlay. */}
      {lineup && lineupOpen && (
        <div id={lineupId} className="relative z-10 mt-3 rounded-md bg-card p-3 text-foreground">
          {lineup}
        </div>
      )}
    </section>
  )
}
