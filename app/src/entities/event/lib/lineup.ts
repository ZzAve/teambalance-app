import type { AttendanceEntry, EventRoster, RosterPosition, SubstituteEntry } from '@shared/api/events'
import { i18n } from '@shared/i18n/i18n'

/**
 * The lineup panel's view model: one row per position, each carrying the people who play it.
 *
 * Neither existing model fits, which is why this one exists. `roster-view` knows the *targets* but
 * not the people; `attendee-groups` knows the people but drops every position nobody attends. The
 * panel needs both at once — a Libero row reading "0/1, Nina can't" is precisely the row worth
 * seeing — so this joins them.
 *
 * **Where each number comes from matters.** `required` and `kind` are configuration and come from
 * the server's positions. `attending`, though, is counted from the very members this row renders,
 * rather than read off `RosterPosition.attending`. That is not a second implementation of the roster
 * status the backend owns (#219) — the panel never derives `RosterState` or the event-level
 * `openSlots`, which stay the server's and drive the readiness badge. It is the narrower rule that a
 * row must not contradict itself: the chips beside the fraction are the same people the fraction
 * counts, so an optimistic answer moves both together instead of turning a chip green next to a
 * count that still reads 1/2 (see `attendance-cache`, which deliberately leaves `roster` stale).
 */

export type LineupState = AttendanceEntry['state']


export interface LineupMember {
  /** A Member's user id; for a Substitute, who has no account, their substitute id. */
  userId: string
  displayName: string
  /**
   * What a chip prints: the first name, or the whole name when the first name alone would not say
   * who this is. See [withDistinctNames].
   */
  chipName: string
  state: LineupState
  /** The viewer, so the panel can mark their own chip and never squeeze it. */
  isSelf: boolean
  /** Called in from outside the Team (ADR-0033): shown with a "Sub" tag, and never the viewer. */
  isSubstitute: boolean
  /** False for a Member without an Account (ADR-0051). True for a Substitute, who carries no such mark. */
  hasAccount: boolean
  /** The Member's Team Photo version; a Substitute has none. */
  photoVersion?: string
}

export interface LineupRow {
  id: string
  label: string
  /** Null for a position that is merely attended, not targeted — and for Unassigned. */
  required: number | null
  /** Counted from `members`, so the row can never disagree with the chips it draws. */
  attending: number
  /** A STAFF position is shown but excluded from the headcount target (#281). */
  isStaff: boolean
  /** Everyone whose position this is, whatever they answered, in name order. */
  members: LineupMember[]
  /** Required slots with nobody in them. Zero when untargeted. */
  openSlots: number
  /** Attending beyond required. Zero when untargeted or short. */
  surplus: number
  tone: 'covered' | 'short' | 'critical' | null
}

export const UNASSIGNED = 'Unassigned'

/**
 * One row per position, in the team's position order ([positionOrder], labels), with Unassigned last.
 * The order is fixed so a row never moves when an answer changes; without it the roster's own order
 * is used, which shifts when the server starts or stops sending a position.
 *
 * Wider than `rosterRows` on purpose: the server drops a position nobody attends, but this panel
 * lists non-attendees too, so the rows are the union of the server's positions and the positions the
 * attendees actually name. A stale label nobody has cleaned up therefore still shows its people
 * rather than silently moving them to Unassigned.
 *
 * [substitutes] join the row of their Position, in whatever state they are, and an attending one
 * counts toward it like an attending Member (ADR-0033).
 */
export function lineupRows(
  attendees: AttendanceEntry[],
  roster: EventRoster,
  currentUserId?: string | null,
  substitutes: SubstituteEntry[] = [],
  positionOrder: string[] = [],
): LineupRow[] {
  const people = [
    ...attendees.map((a) => ({ entry: toMember(a, currentUserId), role: a.role })),
    ...substitutes.map((s) => ({ entry: substituteMember(s), role: s.position?.label })),
  ]
  const byLabel = new Map<string, RosterPosition>(roster.positions.map((p) => [p.label, p]))
  const labels = [...byLabel.keys()]
  for (const { role } of people) {
    if (role && role !== UNASSIGNED && !labels.includes(role)) labels.push(role)
  }
  const rank = (label: string) => (positionOrder.includes(label) ? positionOrder.indexOf(label) : positionOrder.length)
  labels.sort((a, b) => rank(a) - rank(b))

  const rows = labels.map((label) => {
    const position = byLabel.get(label)
    return row({
      id: position?.id ?? `label:${label}`,
      label,
      required: position?.required ?? null,
      isStaff: position?.kind === 'STAFF',
      members: sortMembers(people.filter((p) => p.role === label).map((p) => p.entry)),
    })
  })

  const unassigned = people.filter((p) => !p.role || !labels.includes(p.role)).map((p) => p.entry)
  if (unassigned.length > 0) {
    rows.push(
      row({
        id: 'unassigned',
        label: i18n.t('lineup.unassigned'),
        required: null,
        isStaff: false,
        members: sortMembers(unassigned),
      }),
    )
  }

  return withDistinctNames(rows)
}

/**
 * Give every member a chip name that actually names them: the first name where that is unambiguous,
 * the whole name where it is not.
 *
 * Uniqueness is judged across the **whole panel**, not per row: a reader compares names down the
 * panel, and a member must not change how they are written by moving position. Falling all the way
 * back to the full name rather than adding a surname initial is deliberate — an initial does not
 * always disambiguate either ("E2E Tester" and "E2E Teammate" share one), and a rule that sometimes
 * works is worse than one that always does.
 */
function withDistinctNames(rows: LineupRow[]): LineupRow[] {
  const seen = new Map<string, number>()
  for (const member of rows.flatMap((r) => r.members)) {
    const first = firstNameOf(member.displayName)
    seen.set(first, (seen.get(first) ?? 0) + 1)
  }

  return rows.map((r) => ({
    ...r,
    members: r.members.map((m) => {
      const first = firstNameOf(m.displayName)
      return { ...m, chipName: (seen.get(first) ?? 0) > 1 ? m.displayName : first }
    }),
  }))
}

const firstNameOf = (displayName: string) => displayName.split(' ')[0]

function row(base: Omit<LineupRow, 'attending' | 'openSlots' | 'surplus' | 'tone'>): LineupRow {
  const attending = base.members.filter((m) => m.state === 'ATTENDING').length
  const { required } = base
  return {
    ...base,
    attending,
    openSlots: required == null ? 0 : Math.max(0, required - attending),
    surplus: required == null ? 0 : Math.max(0, attending - required),
    tone: required == null ? null : attending === 0 ? 'critical' : attending >= required ? 'covered' : 'short',
  }
}

function toMember(a: AttendanceEntry, currentUserId?: string | null): LineupMember {
  return {
    userId: a.userId,
    displayName: a.displayName,
    // Replaced by `withDistinctNames` once the whole panel is known.
    chipName: a.displayName,
    state: a.state,
    isSelf: a.userId === currentUserId,
    isSubstitute: false,
    photoVersion: a.photoVersion,
    hasAccount: a.hasAccount,
  }
}

function substituteMember(s: SubstituteEntry): LineupMember {
  return {
    userId: s.substituteId,
    displayName: s.name,
    chipName: s.name,
    state: s.state,
    isSelf: false,
    isSubstitute: true,
    hasAccount: true,
  }
}

/**
 * Members, then Substitutes, each in name order — never answer order: the same people stand in the
 * same place on the card and on the event page, and nobody moves when an answer changes.
 */
function sortMembers(members: LineupMember[]): LineupMember[] {
  return members.sort(
    (a, b) => Number(a.isSubstitute) - Number(b.isSubstitute) || a.displayName.localeCompare(b.displayName),
  )
}

/** The row's news in words. Null for an untargeted row. */
export function verdictWord(row: LineupRow): string | null {
  if (row.required == null) return null
  if (row.attending === 0) return i18n.t('lineup.verdict.nobodyYet')
  if (row.openSlots > 0) return i18n.t('lineup.verdict.needsMore', { count: row.openSlots })
  if (row.surplus > 0) return i18n.t('lineup.verdict.spare', { count: row.surplus })
  return i18n.t('lineup.verdict.covered')
}

/**
 * The row's count and news as one plain phrase ("2 of 3, needs 1 more", "2 of 2 + 1 extra") for the
 * lineup panel and the attendee list, where there is room for words. The season grid has room only
 * for the `full` form ("1 of 2"). Null for an untargeted row.
 */
export function lineupCount(row: LineupRow): string | null {
  const { attending, required, openSlots, surplus } = row
  if (required == null) return null
  if (attending === 0) return i18n.t('lineup.count.none', { required })
  if (openSlots > 0) return i18n.t('lineup.count.short', { attending, required, count: openSlots })
  if (surplus > 0) return i18n.t('lineup.count.extra', { required, count: surplus })
  return i18n.t('lineup.count.full', { attending, required })
}

/**
 * "Still open: Libero, Middle" for the panel header: which targeted positions are short, or null when
 * none is (or none is targeted). Past two names it gives the count.
 */
export function openLine(rows: LineupRow[]): string | null {
  const open = rows.filter((r) => r.required != null && r.openSlots > 0).map((r) => r.label)
  if (open.length === 0) return null
  return open.length > 2 ? i18n.t('lineup.positionsOpen', { count: open.length }) : i18n.t('lineup.stillOpen', { positions: open.join(', ') })
}

/**
 * "7 players · 2 subs · 1 Coach": who is going, for the events list. Counted from the rows rather
 * than the server's roster, so it moves with an optimistic answer together with the chips. Subs and
 * staff roles nobody from is going are left out.
 */
export function comingLine(rows: LineupRow[]): string | null {
  const going = (r: LineupRow) => r.members.filter((m) => m.state === 'ATTENDING')
  const players = rows.filter((r) => !r.isStaff).flatMap(going).filter((m) => !m.isSubstitute).length
  const subs = rows.flatMap(going).filter((m) => m.isSubstitute).length
  const parts = [
    players > 0 && i18n.t('lineup.players', { count: players }),
    subs > 0 && i18n.t('lineup.subs', { count: subs }),
    ...rows.filter((r) => r.isStaff).map((r) => going(r).length > 0 && `${going(r).length} ${r.label}`),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

/** A Position as the Substitute picker is aimed at it: from an open spot, or a short group. */
export interface PositionRef {
  id: string
  label: string
}

/** "Find a Libero": the words on every way into the picker for one Position. */
export function findSomeone(positionLabel: string): string {
  return i18n.t(/^[aeiou]/i.test(positionLabel) ? 'lineup.findAn' : 'lineup.findA', { position: positionLabel })
}
