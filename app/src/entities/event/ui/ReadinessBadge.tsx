import type { EventRoster } from '@shared/api/events'
import { rosterChip, type RosterTone } from '../lib/roster-view'
import { useTranslation } from 'react-i18next'

interface ReadinessBadgeProps {
  roster: EventRoster
  /** A write is in flight: the roster the server last computed is now stale, so dim it while it settles. */
  pending?: boolean
  /**
   * `card` is the light surface the tints below are built for. `hero` is the Next Up hero's solid
   * green: `bg-green/15` over green is invisible there, so the chip inverts to solid white and the
   * tone survives in the dot alone. Same `rosterChip`, same words — only the paint differs.
   */
  variant?: 'card' | 'hero'
}

const CHIP_TONE: Record<RosterTone, string> = {
  covered: 'bg-green/15 text-green-ink',
  short: 'bg-gold/20 text-gold-ink',
  critical: 'bg-red/15 text-red-ink',
}

const DOT_TONE: Record<RosterTone, string> = {
  covered: 'bg-green',
  short: 'bg-gold',
  critical: 'bg-red',
}

export function ReadinessBadge({ roster, pending = false, variant = 'card' }: ReadinessBadgeProps) {
  const { t } = useTranslation()
  const chip = rosterChip(roster)
  const hero = variant === 'hero'
  const dim = pending ? 'animate-pulse opacity-60 motion-reduce:animate-none' : ''

  if (!chip) {
    // On the hero there is nothing to fall back to: its status line is already a headcount
    // ("10 going - you're in"), so a chip repeating that number would say the same thing twice.
    if (hero) return null

    // No verdict to give — say who is coming rather than nothing. Players and staff are counted
    // apart (#281): "12 going" on a training told a member eleven players and a coach were twelve
    // players, which was the whole complaint. A team that has marked no staff never sees the suffix.
    return (
      <span aria-busy={pending} className={`text-caption font-semibold text-muted-foreground ${dim}`}>
        {roster.staffAttending > 0
          ? t('roster.goingWithStaff', { count: roster.playingAttending, staff: roster.staffAttending })
          : t('roster.going', { count: roster.playingAttending })}
      </span>
    )
  }

  return (
    <span
      aria-busy={pending}
      // The hero's ink is the fixed --color-green-dark its own white "Going" button already uses.
      // `text-foreground` would be wrong there: the hero's ground stays green in both themes while
      // that token inverts, so the label would go near-white on a white chip in dark mode.
      style={hero ? { color: 'var(--color-green-dark)' } : undefined}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-bold ${hero ? 'bg-white' : CHIP_TONE[chip.tone]} ${dim}`}
    >
      <span className={`size-1.5 rounded-full ${DOT_TONE[chip.tone]}`} aria-hidden />
      {chip.text}
    </span>
  )
}
