import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import type { AttendanceEntry, EventRoster, SubstituteEntry } from '@shared/api/events'
import { SectionLabel } from '@shared/ui/SectionLabel'
import { AnswerSheet } from '@features/attendance-toggle/ui/AnswerSheet'
import { SubstituteSheet } from '@features/call-in-substitutes/ui/SubstituteSheet'
import type { SubstituteState } from '@features/call-in-substitutes/ui/SubstitutesBlock'
import { setByName } from '@entities/event/lib/attribution'
import { MemberChip, OverflowChip, OpenSlotChip } from '@entities/event/ui/MemberChip'
import { VERDICT_TONE } from '@entities/event/ui/verdict-tone'
import {
  comingLine,
  lineupRows,
  openLine,
  verdictWord,
  type LineupMember,
  type PositionRef,
  type LineupRow,
  type LineupState,
} from '@entities/event/lib/lineup'
import { useTranslation } from 'react-i18next'

/**
 * Three things the layout is doing deliberately:
 *
 *   - **The verdict is a colour on the fraction.** "0/1" in red, "1/2" in gold, "2/2" in green;
 *     the word ("nobody yet", "needs 1 more") is the tooltip and the screen-reader text.
 *   - **One run in name order, then the gaps.** The same people stand in the same place whatever
 *     they answer, here and on the event page, so a changed answer recolours a chip and moves
 *     nothing; the open slots come last, after the people.
 *   - **Crowding collapses, it does not shrink.** A cluster caps at [CAP] and hands the rest to a
 *     counter, so a chip only ellipses a name past its width cap (see MemberChip).
 *
 * `onRespond` takes the *target* member's id: a member may set a teammate's answer (ADR-0003), and
 * the sheet says whose answer is being changed.
 */

/** Five, following the avatar groups this borrows from — Atlassian caps at four, Emplifi at five. */
const CAP = 5

interface EventLineupPanelProps {
  attendances: AttendanceEntry[]
  roster: EventRoster
  currentUserId?: string | null
  substitutes?: SubstituteEntry[]
  onRespond: (userId: string, state: LineupState) => void
  onCallInSubstitutes: (position: PositionRef | null) => void
  onSetSubstituteState: (substituteId: string, state: SubstituteState) => void
  onTakeOffSubstitute: (substituteId: string) => void
  /**
   * Whether the header states the roster's news ("Still open: Libero"). Off where the
   * surface around the panel already states it — the Next Up hero carries the readiness badge and
   * its own headcount line (#386) — so a verdict is never printed twice on one card.
   */
  summary?: boolean
  pending?: boolean
  substitutePending?: boolean
  positionOrder?: string[]
}

export function EventLineupPanel({
  attendances,
  roster,
  currentUserId,
  substitutes = [],
  onRespond,
  onCallInSubstitutes,
  onSetSubstituteState,
  onTakeOffSubstitute,
  summary = true,
  pending,
  substitutePending,
  positionOrder,
}: EventLineupPanelProps) {
  const rows = lineupRows(attendances, roster, currentUserId, substitutes, positionOrder)
  const [answeringFor, setAnsweringFor] = useState<string | null>(null)
  const [openSubstituteId, setOpenSubstituteId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())

  // Members only, whichever path set `answeringFor`: the answer sheet writes Member attendance.
  const member = rows.flatMap((r) => r.members).find((m) => !m.isSubstitute && m.userId === answeringFor) ?? null
  const memberRow = rows.find((r) => r.members.some((m) => !m.isSubstitute && m.userId === answeringFor))
  const openSubstitute = substitutes.find((s) => s.substituteId === openSubstituteId) ?? null

  // A chip routes by who it is: the answer sheet writes Member attendance, so a Substitute's id must
  // never reach it (ADR-0033); their own sheet sets their state instead.
  const select = (m: LineupMember) => (m.isSubstitute ? setOpenSubstituteId : setAnsweringFor)(m.userId)

  const toggleCluster = (key: string) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })

  const { t } = useTranslation()
  const news = openLine(rows)
  const coming = comingLine(rows)

  return (
    <div>
      <div className="mb-3">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel as="span">{t('lineup.heading')}</SectionLabel>
          {summary && news && <span className="text-caption font-bold text-foreground/70">{news}</span>}
        </div>
        {coming && <p className="mt-1 text-caption text-muted-foreground">{coming}</p>}
      </div>

      {rows.length === 0 ? (
        <p className="text-small text-muted-foreground">{t('lineup.nobodyAnswered')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((row) => (
            <PositionRow
              key={row.id}
              row={row}
              expanded={expanded}
              onToggleCluster={toggleCluster}
              onSelect={select}
              onFind={() => onCallInSubstitutes({ id: row.id, label: row.label })}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onCallInSubstitutes(null)}
        className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-purple/55 min-h-11 py-2 text-small font-semibold text-purple-ink hover:bg-purple/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <UserPlus size={18} aria-hidden />
        {t('lineup.callIn')}
      </button>

      <AnswerSheet
        target={member && { ...member, position: memberRow?.label }}
        pending={pending}
        onRespond={onRespond}
        onClose={() => setAnsweringFor(null)}
      />
      <SubstituteSheet
        substitute={openSubstitute}
        setBy={openSubstitute && setByName(openSubstitute.changedBy, attendances)}
        onSetState={onSetSubstituteState}
        onTakeOff={onTakeOffSubstitute}
        onClose={() => setOpenSubstituteId(null)}
        pending={substitutePending}
      />
    </div>
  )
}

function PositionRow({
  row,
  expanded,
  onToggleCluster,
  onSelect,
  onFind,
}: {
  row: LineupRow
  expanded: ReadonlySet<string>
  onToggleCluster: (key: string) => void
  onSelect: (member: LineupMember) => void
  onFind: () => void
}) {
  const { t } = useTranslation()
  const verdict = verdictWord(row)

  return (
    <section aria-label={row.label} className="rounded-md bg-muted/40 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display truncate text-small font-bold leading-none">{row.label}</span>
        {/* The fraction carries the verdict's colour; the word is a tooltip, and read out (WCAG 1.4.1). */}
        <span
          title={verdict ?? undefined}
          className={`shrink-0 text-caption font-bold tabular-nums ${verdict ? VERDICT_TONE[row.tone ?? 'short'] : 'text-muted-foreground'}`}
        >
          {row.required == null ? row.attending : `${row.attending}/${row.required}`}
          {verdict && <span className="sr-only">{` ${verdict}`}</span>}
        </span>
      </div>

      {/* The row gap is the "+" chip's tap band (F7): any smaller and the band reaches the line above. */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2.5">
        {row.members.length > 0 && (
          <Cluster
            members={row.members}
            label={t('lineup.inPosition', { position: row.label })}
            expanded={expanded.has(row.id)}
            onToggle={() => onToggleCluster(row.id)}
            onSelect={onSelect}
          />
        )}
        {row.openSlots > 0 && <OpenSlotChip positionLabel={row.label} openSlots={row.openSlots} onFind={onFind} />}
        {row.members.length === 0 && row.openSlots === 0 && (
          <span className="text-caption text-muted-foreground">{t('lineup.nobodyYet')}</span>
        )}
      </div>
    </section>
  )
}

/**
 * A position's chips. Wraps rather than clipping, and shows `CAP` before collapsing the rest —
 * `CAP - 1` plus the counter once it does, so adding the counter never makes the row grow. The
 * viewer's own chip is never collapsed away; it keeps its place in the name order.
 */
function Cluster({
  members,
  label,
  expanded,
  onToggle,
  onSelect,
}: {
  members: LineupMember[]
  label: string
  expanded: boolean
  onToggle: () => void
  onSelect: (member: LineupMember) => void
}) {
  const overflows = members.length > CAP
  const shown = expanded || !overflows ? members : members.filter((m, i) => i < CAP - 1 || m.isSelf)
  const hidden = members.length - shown.length

  return (
    <span className="flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-2">
      {shown.map((m) => (
        <MemberChip key={m.userId} member={m} onSelect={() => onSelect(m)} />
      ))}
      {(hidden > 0 || expanded) && overflows && (
        <OverflowChip hidden={hidden} expanded={expanded} label={label} onToggle={onToggle} />
      )}
    </span>
  )
}
