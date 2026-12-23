import { useState } from 'react'
import { Check, HelpCircle, Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AttendanceEntry, EventRoster, SubstituteEntry } from '@shared/api/events'
import { Avatar } from '@shared/ui/avatar'
import { teamPhotoUrl } from '@shared/api/photos'
import { AnswerSheet, type AnswerTarget } from '@features/attendance-toggle/ui/AnswerSheet'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import {
  findSomeone,
  lineupRows,
  lineupCount,
  UNASSIGNED,
  type LineupRow,
  type PositionRef,
} from '@entities/event/lib/lineup'
import { attributionName, setByName } from '@entities/event/lib/attribution'
import { ATTENDANCE_WORDS } from '@entities/event/lib/attendance-words'
import { SubstituteAvatar } from '@entities/event/ui/SubstituteAvatar'
import { VERDICT_TONE } from '@entities/event/ui/verdict-tone'
import { SectionLabel } from '@shared/ui/SectionLabel'

interface AttendeeListProps {
  /** Everyone on the event — every position section lists all its members, whatever their answer. */
  attendees: AttendanceEntry[]
  roster: EventRoster
  /**
   * Fires with the *target* member's id — trust-based editing lets a member set a teammate's answer.
   *
   * **Omit it to render the list read-only.** There is no separate `readOnly` flag on purpose — with
   * one, "read-only but respondable" would be a state to reason about.
   */
  onRespond?: (userId: string, state: AttendanceState) => void
  /** The viewer, so their own row is marked and the sheet knows it is not a cross-member change. */
  currentUserId?: string | null
  /** An attendance write is in flight; the open control is held. */
  pending?: boolean
  /** Substitutes on the event (ADR-0033), shown in their Position group with a "Sub" tag. */
  substitutes?: SubstituteEntry[]
  /** Opens a Substitute's sheet. Omit it and their rows are read-only. */
  onOpenSubstitute?: (substituteId: string) => void
  /** Opens the Substitute picker for a short Position (#359). Omit it and no nudge is shown. */
  onFindSubstitute?: (position: PositionRef) => void
  /** The team's position labels in its own order, so the sections never reorder (see `lineupRows`). */
  positionOrder?: string[]
  /** A Member's Attendance History for the answer sheet. Omit it and the sheet has no history row. */
  history?: (userId: string) => React.ReactNode
}

const CHIP_TONE: Record<AttendanceState, string> = {
  ATTENDING: 'border-green/45 bg-green/10',
  MAYBE: 'border-gold/55 bg-gold/15',
  ABSENT: 'border-red/35 bg-red/5',
  NOT_RESPONDED: 'border-border bg-card',
}

// The answer as a shape too, so it never rests on colour alone (WCAG 1.4.1). No answer has no mark.
const STATE_MARK: Record<AttendanceState, React.ReactNode> = {
  ATTENDING: <Check size={16} className="text-green-ink" />,
  MAYBE: <HelpCircle size={16} className="text-gold-ink" />,
  ABSENT: <X size={16} className="text-red-ink" />,
  NOT_RESPONDED: null,
}

const CHIP =
  'flex min-h-11 max-w-full items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-left transition-colors'
const CHIP_CONTROL = 'hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * It is the unabridged half of what the event card shows. What the two share is the *model* and the
 * *words*: both build their rows with [lineupRows], both say the count with [lineupCount],
 * and both open the one [AnswerSheet].
 *
 * One deliberate difference from the card: **no cap.** Crowding collapses on a card because a card
 * has ~40px to give. A page does not.
 */
export function AttendeeList({
  attendees,
  roster,
  onRespond,
  currentUserId,
  pending = false,
  substitutes = [],
  onOpenSubstitute,
  onFindSubstitute,
  positionOrder,
  history,
}: AttendeeListProps) {
  const { t } = useTranslation()
  const [target, setTarget] = useState<AnswerTarget | null>(null)

  if (attendees.length === 0 && substitutes.length === 0) {
    return <p className="py-6 text-center text-small text-muted-foreground">{t('attendee.noOne')}</p>
  }

  const open = (attendance: AttendanceEntry, position?: string) =>
    setTarget({
      userId: attendance.userId,
      displayName: attendance.displayName,
      state: attendance.state,
      isSelf: attendance.userId === currentUserId,
      position,
    })

  const renderRow = (attendance: AttendanceEntry, position?: string, showRole = false, name?: string) => (
    <AttendeeRow
      key={attendance.userId}
      attendance={attendance}
      name={name ?? attendance.displayName}
      attribution={attributionName(attendance, attendees)}
      isSelf={attendance.userId === currentUserId}
      showRole={showRole}
      onOpen={onRespond && (() => open(attendance, position))}
    />
  )

  const renderSubstitute = (sub: SubstituteEntry) => (
    <SubstituteRow
      key={sub.substituteId}
      substitute={sub}
      setBy={setByName(sub.changedBy, attendees)}
      onOpen={onOpenSubstitute && (() => onOpenSubstitute(sub.substituteId))}
    />
  )

  const sheet = onRespond && (
    <AnswerSheet
      target={target}
      onRespond={onRespond}
      onClose={() => setTarget(null)}
      pending={pending}
      history={target && history?.(target.userId)}
    />
  )

  const rows = lineupRows(attendees, roster, currentUserId, substitutes, positionOrder)

  // An untracked event (a social), or nobody with a position: a flat list in name order, members then
  // substitutes, with each member's own role as the subtitle. Decided by the event, not by who is
  // going, so the layout does not switch when an answer changes.
  if (!roster.trackRoster || rows.every((r) => r.id === 'unassigned')) {
    return (
      <div className="flex flex-wrap gap-2 p-3">
        {[...attendees].sort((a, b) => a.displayName.localeCompare(b.displayName)).map((a) => renderRow(a, undefined, true))}
        {[...substitutes].sort((a, b) => a.name.localeCompare(b.name)).map(renderSubstitute)}
        {sheet}
      </div>
    )
  }

  return (
    <div className="space-y-2 p-2">
      {rows.map((row) => (
        <PositionGroup
          key={row.id}
          row={row}
          attendees={attendees}
          substitutes={substitutes}
          renderRow={renderRow}
          renderSubstitute={renderSubstitute}
          onFind={onFindSubstitute && (() => onFindSubstitute({ id: row.id, label: row.label }))}
        />
      ))}
      {sheet}
    </div>
  )
}

function PositionGroup({
  row,
  attendees,
  substitutes,
  renderRow,
  renderSubstitute,
  onFind,
}: {
  row: LineupRow
  attendees: AttendanceEntry[]
  substitutes: SubstituteEntry[]
  renderRow: (a: AttendanceEntry, position?: string, showRole?: boolean, name?: string) => React.ReactNode
  renderSubstitute: (s: SubstituteEntry) => React.ReactNode
  /** Absent on a read-only list, or when the group is not short. */
  onFind?: () => void
}) {
  const { t } = useTranslation()
  const count = lineupCount(row)
  const nudge = row.openSlots > 0 ? onFind : undefined

  return (
    <section aria-label={row.label} className="rounded-md bg-muted/40">
      <div className="flex items-baseline justify-between gap-3 px-3 pb-1 pt-2.5">
        <SectionLabel as="h3">{row.label}</SectionLabel>
        {count && <span className={`text-caption font-semibold tabular-nums ${VERDICT_TONE[row.tone ?? 'short']}`}>{count}</span>}
      </div>
      {/* A targeted position nobody plays still gets its row — that gap is the point (#320 §3). The
          open slots sit in the run, after the people, as on the event card; only an untargeted empty
          position needs words. */}
      {row.members.length === 0 && !nudge ? (
        <p className="px-3 pb-2.5 text-caption italic text-muted-foreground">{t('attendee.nobodyInPosition')}</p>
      ) : (
        <div className="flex flex-wrap gap-2 px-3 pb-3 pt-1">
          {row.members.map((m) =>
            m.isSubstitute
              ? renderSubstitute(substitutes.find((s) => s.substituteId === m.userId)!)
              : renderRow(attendees.find((a) => a.userId === m.userId)!, row.label, false, m.chipName),
          )}
          {nudge && <OpenSlots label={row.label} openSlots={row.openSlots} onFind={nudge} />}
        </div>
      )}
    </section>
  )
}

function OpenSlots({ label, openSlots, onFind }: { label: string; openSlots: number; onFind: () => void }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onFind}
      aria-label={t('attendee.findOpen', { find: findSomeone(label), open: openSlots })}
      className="flex flex-wrap gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {Array.from({ length: openSlots }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className="grid size-11 place-items-center rounded-full border-[1.5px] border-dashed border-purple text-purple-ink hover:bg-purple/5"
        >
          <Plus size={18} />
        </span>
      ))}
    </button>
  )
}

function AttendeeRow({
  attendance,
  name,
  attribution,
  isSelf,
  showRole,
  onOpen,
}: {
  attendance: AttendanceEntry
  /** The chip's name: the first name in a position group, the whole name in the flat list. */
  name: string
  attribution: string | null
  isSelf: boolean
  showRole: boolean
  /** Absent on a read-only list: the row becomes a fact rather than a control. */
  onOpen?: () => void
}) {
  const { t } = useTranslation()
  const subtitle = attribution
    ? t('attendee.setBy', { name: attribution })
    : showRole && attendance.role && attendance.role !== UNASSIGNED
      ? attendance.role
      : null

  const body = (
    <>
      <Avatar
        userId={attendance.userId}
        name={attendance.displayName}
        noAccount={attendance.hasAccount === false}
        photoUrl={attendance.photoVersion ? teamPhotoUrl(attendance.userId, attendance.photoVersion) : undefined}
      />
      <span className="min-w-0">
        <span className="block truncate text-small font-semibold leading-tight">
          {name}
          {isSelf && (
            <span className="ml-1.5 rounded-full bg-blue/10 px-1.5 py-0.5 align-[1px] text-caption font-bold tracking-wide text-blue">
              {t('attendee.you')}
            </span>
          )}
        </span>
        {subtitle && <span className="block truncate text-caption leading-tight text-muted-foreground">{subtitle}</span>}
      </span>
      <span aria-hidden className="shrink-0">{STATE_MARK[attendance.state]}</span>
      <span className="sr-only">{ATTENDANCE_WORDS[attendance.state].word}</span>
      {attendance.hasAccount === false && <span className="sr-only">{t('member.noAccountHidden')}</span>}
    </>
  )

  const shell = `${CHIP} ${CHIP_TONE[attendance.state]}`
  const who = isSelf ? t('memberChip.self', { name: attendance.displayName }) : attendance.displayName

  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('memberChip.label', {
        who: attendance.hasAccount === false ? t('member.noAccountName', { name: who }) : who,
        word: ATTENDANCE_WORDS[attendance.state].word,
      })}
      className={`${shell} ${CHIP_CONTROL}`}
    >
      {body}
    </button>
  ) : (
    <div className={shell}>{body}</div>
  )
}

/**
 * A Substitute in their Position group (ADR-0033): the dashed purple avatar and the "Sub" tag set
 * them apart from Members, and "set by" always shows, since a Substitute never answers for
 * themselves.
 */
function SubstituteRow({
  substitute,
  setBy,
  onOpen,
}: {
  substitute: SubstituteEntry
  setBy: string
  onOpen?: () => void
}) {
  const { t } = useTranslation()
  const body = (
    <>
      <SubstituteAvatar name={substitute.name} />
      <span className="min-w-0">
        <span className="block truncate text-small font-semibold leading-tight">
          {substitute.name}
          <span className="ml-1.5 rounded-full bg-purple/10 px-1.5 py-0.5 align-[1px] text-caption font-bold tracking-wide text-purple-ink">
            {t('memberChip.sub')}
          </span>
        </span>
        <span className="block truncate text-caption leading-tight text-muted-foreground">{t('attendee.setBy', { name: setBy })}</span>
      </span>
      <span aria-hidden className="shrink-0">{STATE_MARK[substitute.state]}</span>
      <span className="sr-only">{ATTENDANCE_WORDS[substitute.state].word}</span>
    </>
  )

  const shell = `${CHIP} ${CHIP_TONE[substitute.state]}`

  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('memberChip.label', {
        who: t('memberChip.substitute', { name: substitute.name }),
        word: ATTENDANCE_WORDS[substitute.state].word,
      })}
      className={`${shell} ${CHIP_CONTROL}`}
    >
      {body}
    </button>
  ) : (
    <div className={shell}>{body}</div>
  )
}
