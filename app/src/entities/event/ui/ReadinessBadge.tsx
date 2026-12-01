import type { EventRoster } from '@shared/api/events'
import { rosterChip, type RosterTone } from '../lib/roster-view'
import { useTranslation } from 'react-i18next'

interface ReadinessBadgeProps {
  roster: EventRoster
  /** A write is in flight: the roster the server last computed is now stale, so dim it while it settles. */
  pending?: boolean
  variant?: 'card' | 'hero'
}

const CHIP_TONE: Record<RosterTone, string> = {
  covered: 'bg-green/15 text-green-dark',
  short: 'bg-gold/20 text-gold-dark',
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
  const dim = pending ? 'animate-pulse opacity-60' : ''

  if (!chip) {
    if (hero) return null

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
      style={hero ? { color: 'var(--color-green-dark)' } : undefined}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-bold ${hero ? 'bg-white' : CHIP_TONE[chip.tone]} ${dim}`}
    >
      <span className={`size-1.5 rounded-full ${DOT_TONE[chip.tone]}`} aria-hidden />
      {chip.text}
    </span>
  )
}
