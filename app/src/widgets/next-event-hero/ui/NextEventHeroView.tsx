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
import { heroInk } from '../lib/hero-ink'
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
}

const ANSWERS: { state: AttendanceState; Icon: ComponentType<{ size?: number }>; ink: string }[] = [
  { state: 'ATTENDING', Icon: Check, ink: 'var(--color-green-dark)' },
  { state: 'MAYBE', Icon: HelpCircle, ink: '#8C6600' },
  { state: 'ABSENT', Icon: X, ink: 'var(--color-red-dark)' },
]

export function NextEventHeroView({
  event,
  myState,
  isSaving = false,
  onRespond,
  now = new Date(),
  lineup,
  defaultRosterOpen = false,
}: NextEventHeroViewProps) {
  const routes = useTeamRoutes()
  const { t, i18n } = useTranslation()
  const locale = formatLocale(i18n.language)
  const [lineupOpen, setLineupOpen] = useState(defaultRosterOpen)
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
  const ground = event.eventType.color ?? 'var(--color-green)'
  const ink = heroInk(event.eventType.color) === 'light' ? '#fff' : '#1D1B17'

  return (
    <section
      aria-label={t('hero.label')}
      data-event-hero=""
      className="relative mt-4 overflow-hidden rounded-lg p-4 text-hero-ink"
      style={{
        '--hero-ink': ink,
        background: `linear-gradient(135deg, ${ground} 0%, color-mix(in srgb, ${ground} 80%, black) 100%)`,
        boxShadow: `0 14px 34px color-mix(in srgb, ${ground} 18%, transparent)`,
      } as CSSProperties}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-10 h-[150px] w-[150px] rounded-full bg-white/15 blur-sm"
      />

      <div className="pointer-events-none absolute right-4 top-4 z-10 text-right">
        <span className="font-display block text-title font-extrabold leading-none">
          {countdown.value}
        </span>
        <span className="text-caption opacity-85">{countdown.unit}</span>
      </div>

      {/* The passive rows fade with a colour alpha (text-hero-ink/xx), never with `opacity`: an
          element with opacity < 1 forms its own stacking context and would paint *above* the
          title's stretched overlay, punching a dead hole in the card's hit area. */}
      <div className="flex items-center gap-2 pr-12">
        <SectionLabel as="p" className="text-hero-ink/90">
          {t('hero.label')}
        </SectionLabel>
        <span className="rounded-full bg-hero-ink/20 px-2 py-0.5 text-caption font-semibold">
          {eventTypeName(event.eventType)}
        </span>
      </div>

      <h3 className="font-display mb-1 mt-2 pr-12 text-title font-extrabold leading-[1.08]">
        <Link
          to={routes.event(event.id)}
          className="after:absolute after:inset-0 after:rounded-lg after:bg-hero-ink/0 after:transition-colors after:duration-200 hover:after:bg-hero-ink/[0.07] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-hero-ink"
        >
          {event.title}
        </Link>
      </h3>

      <p className="flex flex-wrap items-center gap-1.5 text-small text-hero-ink/95">
        <Clock size={13} className="shrink-0" />
        {date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}
        {' · '}
        {date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
      </p>

      {event.location && (
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-small text-hero-ink/95">
          <MapPin size={13} className="shrink-0" />
          {event.location}
        </p>
      )}

      {event.description && (
        <p className="mt-1 flex items-start gap-1.5 text-small text-hero-ink/85">
          <AlignLeft size={13} className="mt-[3px] shrink-0" />
          <span className="line-clamp-2">{event.description}</span>
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-small text-hero-ink/90">
          <Users size={13} className="shrink-0" />
          {t('hero.going', { count: event.attendanceSummary.attending, status: ATTENDANCE_WORDS[myState].status })}
        </p>
        <ReadinessBadge roster={event.roster} variant="hero" pending={isSaving} />
      </div>

      <div className="relative z-10 mt-3.5 flex gap-2">
        {ANSWERS.map(({ state, Icon, ink }) => {
          const chosen = myState === state
          const solid = chosen || (!answered && state === 'ATTENDING')
          return (
            <button
              key={state}
              aria-pressed={chosen}
              disabled={isSaving}
              onClick={() => onRespond(state)}
              style={solid ? { color: ink } : undefined}
              className={[
                'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-2.5 text-small font-bold transition-all active:scale-95',
                solid ? 'bg-white' : answered ? 'bg-hero-ink/12 text-hero-ink' : 'bg-hero-ink/20 text-hero-ink',
                isSaving ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
              ].join(' ')}
            >
              <Icon size={16} />
              {ATTENDANCE_WORDS[state].word}
            </button>
          )
        })}
      </div>

      {lineup && (
        <button
          type="button"
          aria-expanded={lineupOpen}
          aria-controls={lineupOpen ? lineupId : undefined}
          onClick={() => setLineupOpen((open) => !open)}
          className="relative z-10 mt-2 flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-hero-ink/10 px-3 text-small font-semibold text-hero-ink/90 transition-colors hover:bg-hero-ink/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-ink"
        >
          {lineupOpen ? t('hero.hide', { noun }) : t('hero.show', { noun })}
          <ChevronDown
            size={14}
            aria-hidden
            className={`transition-transform duration-200 ${lineupOpen ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {lineup && lineupOpen && (
        <div id={lineupId} className="relative z-10 mt-3 rounded-md bg-card p-3 text-foreground">
          {lineup}
        </div>
      )}
    </section>
  )
}
