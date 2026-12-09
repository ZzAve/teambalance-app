import { useId, useState } from 'react'
import { Check, ChevronDown, HelpCircle, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ComponentType, ReactNode } from 'react'
import type { Event, EventRoster } from '@shared/api/events'
import { ATTENDANCE_WORDS } from '../lib/attendance-words'
import { myAnswer, type MyAnswer } from '../lib/my-answer'
import { panelNoun } from '../lib/roster-view'
import { ReadinessBadge } from './ReadinessBadge'

type AttendanceState = Event['myState']

interface EventAnswerRowProps {
  roster: EventRoster
  /** The viewer's own answer — already carrying any optimistic pick from the container. */
  myState: AttendanceState
  /** An attendance write is in flight; the control is held and the badge shows a pending state. */
  pending?: boolean
  /** Who set this answer, when that was not the viewer — it becomes the status's subject (⑪). */
  setBy?: string | null
  onRespond: (state: AttendanceState) => void
  /**
   * The member's `Keep open` preference (ADR-0030 §6): the panel rests open on every card with a
   * roster panel. A *live* default: flipping it re-opens or re-closes the panel on every card at once.
   */
  defaultRosterOpen?: boolean
  /** What the panel shows under the answer options, or nothing at all when omitted. */
  rosterPanel?: ReactNode | null
}

// The viewer's answer is toned text, not a second pill: the readiness badge is the row's one chip.
const STATUS_TONE: Record<MyAnswer['tone'], { className: string; Icon?: ComponentType<{ size?: number; className?: string }> }> = {
  attending: { className: 'text-green-ink font-semibold', Icon: Check },
  maybe: { className: 'text-gold-ink font-semibold', Icon: HelpCircle },
  absent: { className: 'text-red-ink font-semibold', Icon: X },
  prompt: { className: 'text-foreground font-bold' },
}

// `label` is a getter so it is read in the current language at render, not frozen at module load.
const OPTIONS: { value: AttendanceState; readonly label: string; active: string; inactive: string }[] = [
  { value: 'ATTENDING', get label() { return ATTENDANCE_WORDS.ATTENDING.word }, active: 'bg-green-dark text-white border-green-dark', inactive: 'border-green/30 text-green-ink' },
  { value: 'MAYBE', get label() { return ATTENDANCE_WORDS.MAYBE.word }, active: 'bg-gold text-gold-foreground border-gold', inactive: 'border-gold/30 text-gold-ink' },
  { value: 'ABSENT', get label() { return ATTENDANCE_WORDS.ABSENT.word }, active: 'bg-red-dark text-white border-red-dark', inactive: 'border-red/30 text-red-ink' },
]

/**
 * One status row — the viewer's answer and the roster verdict — and one disclosure for the whole row.
 * The panel holds the answer options first and the roster panel under them, so the answer control has
 * one stable home (①). Picking an answer returns the panel to the member's preference (④): closed,
 * unless `Keep open` holds it open, in which case the roster stays in view to show the new answer.
 * The row is lifted above the card link's stretched overlay (relative z-10) so a tap opens the panel
 * instead of navigating, and `min-h-11` gives it a 44px thumb target across the full width (#324).
 */
export function EventAnswerRow({
  roster,
  myState,
  pending = false,
  setBy = null,
  onRespond,
  defaultRosterOpen = false,
  rosterPanel,
}: EventAnswerRowProps) {
  const rosterExpandable = rosterPanel != null
  const resting = defaultRosterOpen && rosterExpandable
  const [open, setOpen] = useState(resting)
  // `Keep open` is a preference, not merely an initial value: when it flips, follow it — a member
  // switching it on expects every card to open now, not on their next visit. Adjusted during render
  // rather than in an effect (the React-recommended shape for "reset state when a prop changes"), and
  // only on an actual change, so a panel this member collapsed by hand stays collapsed.
  const [appliedResting, setAppliedResting] = useState(resting)
  if (appliedResting !== resting) {
    setAppliedResting(resting)
    setOpen(resting)
  }
  const panelId = useId()
  const answer = myAnswer(myState, setBy)
  const { className: statusClass, Icon } = STATUS_TONE[answer.tone]
  const { t } = useTranslation()
  const noun = panelNoun(roster)
  const srLabel = open
    ? rosterExpandable ? t('answerRow.hideWith', { noun }) : t('answerRow.hide')
    : rosterExpandable ? t('answerRow.changeOrShow', { noun }) : t('answerRow.change')

  const pick = (state: AttendanceState) => {
    onRespond(state)
    setOpen(resting)
  }

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="relative z-10 flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <span className={`flex min-w-0 items-center gap-1.5 text-caption ${statusClass}`}>
          {answer.tone === 'prompt' ? (
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-foreground" />
          ) : (
            Icon && <Icon size={13} className="shrink-0" />
          )}
          <span className="truncate">{answer.label}</span>
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <ReadinessBadge roster={roster} pending={pending} />
          <ChevronDown
            size={16}
            aria-hidden
            className={`text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </span>
        <span className="sr-only">{srLabel}</span>
      </button>

      {open && (
        <div id={panelId} className="relative z-10 mt-2 w-full border-t border-dashed border-border pt-3">
          <div className="flex w-full gap-2">
            {OPTIONS.map(({ value, label, active, inactive }) => {
              const isActive = myState === value
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  disabled={pending}
                  onClick={() => pick(value)}
                  className={`flex min-h-11 flex-1 items-center justify-center rounded-md border px-3 py-2 text-small font-bold ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${isActive ? active : inactive} ${pending ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  {label}
                </button>
              )
            })}
          </div>
          {rosterExpandable && <div className="mt-3 border-t border-dashed border-border pt-3">{rosterPanel}</div>}
        </div>
      )}
    </>
  )
}
