import { i18n } from '@shared/i18n/i18n'
import type { EventRoster, RosterPosition } from '@shared/api/events'

/** Which semantic colour a chip or row carries. Mirrors the attendance palette: green / gold / red. */
export type RosterTone = 'covered' | 'short' | 'critical'

interface RosterChip {
  text: string
  tone: RosterTone
}

/** The collapsed status chip, or null when the event shows none. */
export function rosterChip(roster: EventRoster): RosterChip | null {
  switch (roster.state) {
    case 'OFF':
    case 'TALLY_ONLY':
      return null
    case 'LINEUP_SET':
      return { text: i18n.t('roster.lineupSet'), tone: 'covered' }
    case 'SPOTS_OPEN':
      return { text: i18n.t('roster.spotsOpen', { count: roster.openSlots }), tone: 'short' }
    case 'CRITICAL': {
      const empty = emptyPositions(roster).length
      return { text: empty > 1 ? i18n.t('roster.missingPositions', { count: empty }) : i18n.t('roster.missingPosition'), tone: 'critical' }
    }
    case 'HEADCOUNT_FULL':
      return { text: i18n.t('roster.full', { attending: roster.playingAttending, target: roster.totalTarget }), tone: 'covered' }
    case 'HEADCOUNT_SHORT':
      return { text: i18n.t('roster.moreNeeded', { count: roster.openSlots, attending: roster.playingAttending, target: roster.totalTarget }), tone: 'short' }
  }
}



/** One slot's dot. `missing` is an open slot at a position with nobody at all — drawn in alarm. */
type PipState = 'filled' | 'open' | 'missing'

interface RosterRow {
  id: string
  label: string
  /** One entry per required slot. Empty for an untargeted position, which shows a plain count. */
  pips: PipState[]
  /** `2/3` for a targeted position, `2` for an untargeted one. */
  countLabel: string
  /** Attending beyond required, rendered as "+N". Zero when untargeted or short. */
  surplus: number
  tone: RosterTone | null
}

/** One row per position the server sent, in the order it sent them (the team's own vocabulary order). */
export function rosterRows(roster: EventRoster): RosterRow[] {
  return roster.positions.map((position) => ({
    id: position.id,
    label: position.label,
    pips: pipsFor(position),
    countLabel: position.required == null ? `${position.attending}` : `${position.attending}/${position.required}`,
    surplus: position.required == null ? 0 : Math.max(0, position.attending - position.required),
    tone: rowTone(position),
  }))
}

function pipsFor(position: RosterPosition): PipState[] {
  if (position.required == null) return []
  return Array.from({ length: position.required }, (_, i) =>
    i < position.attending ? 'filled' : position.attending === 0 ? 'missing' : 'open',
  )
}

function rowTone(position: RosterPosition): RosterTone | null {
  if (position.required == null) return null
  if (position.attending === 0) return 'critical'
  return position.attending >= position.required ? 'covered' : 'short'
}

/** The chase callout, split so the caller can bold the subject without owning any of the copy. */


/** The targeted positions with nobody at all — the fact that separates a critical roster from a short one. */
function emptyPositions(roster: EventRoster): RosterRow[] {
  return rosterRows(roster).filter((row) => row.pips.length > 0 && row.pips.every((p) => p === 'missing'))
}


/**
 * What a roster disclosure opens onto, for its "Show …" / "Hide …" label: a tracked roster has
 * positions, so its panel is a lineup; an untracked social has none, so its panel is its people.
 */
export function panelNoun(roster: EventRoster): string {
  return roster.trackRoster ? i18n.t('roster.lineup') : i18n.t('roster.whoIsComing')
}

interface WhoIsComing {
  total: number
  /** Members playing: the server counts substitutes among the players (ADR-0033), so they come off. */
  players: number
  substitutes: number
  /** One count per staff role, zero included, in the team's own order. */
  staff: { id: string; label: string; count: number }[]
}

/**
 * The event page's "Who's coming" counts, all server-computed (#219): total = players + subs + staff.
 * `staffRoles` is the team's full STAFF vocabulary: the roster drops a role nobody is going as, and a
 * role should still show its 0. Without it (still loading) the roster's own staff positions are used.
 */
export function whoIsComing(
  roster: EventRoster,
  staffRoles: { id: string; label: string }[] = roster.positions.filter((p) => p.kind === 'STAFF'),
): WhoIsComing {
  return {
    total: roster.totalAttending,
    players: roster.playingAttending - roster.substituteAttending,
    substitutes: roster.substituteAttending,
    staff: staffRoles.map((r) => ({
      id: r.id,
      label: r.label,
      count: roster.positions.find((p) => p.id === r.id)?.attending ?? 0,
    })),
  }
}
