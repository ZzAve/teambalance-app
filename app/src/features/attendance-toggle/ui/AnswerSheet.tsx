import { useState, type ReactNode } from 'react'
import { ChevronDown, History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@shared/ui/sheet'
import type { LineupState } from '@entities/event/lib/lineup'
import { LOWER_WORD } from '@entities/event/lib/attendance-words'
import { AttendanceToggle } from './AttendanceToggle'

/** Who the sheet is about. A caller passes null to close it. */
export interface AnswerTarget {
  userId: string
  displayName: string
  state: LineupState
  /** The viewer's own row, which skips the "you are answering for them" line. */
  isSelf: boolean
  /** The position they play, shown for context. Omitted where the list has no positions. */
  position?: string
}

/**
 * A member may set a teammate's answer (ADR-0003), so when the target is someone else the sheet
 * says so plainly — the awareness is the safeguard, not a confirmation step.
 */
export function AnswerSheet({
  target,
  onRespond,
  onClose,
  pending,
  history,
}: {
  target: AnswerTarget | null
  /** Fires with the *target* member's id, never the viewer's. */
  onRespond: (userId: string, state: LineupState) => void
  onClose: () => void
  pending?: boolean
  /** The target's Attendance History, mounted only while its row is open. Omit it for no row. */
  history?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Sheet open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {target && (
          <>
            <SheetHeader>
              <SheetTitle>{target.displayName}</SheetTitle>
              <SheetDescription>
                {target.position ? `${target.position} · ` : ''}
                {t(target.isSelf ? 'answerSheet.currently' : 'answerSheet.currentlyForThem', { word: LOWER_WORD[target.state] })}
              </SheetDescription>
            </SheetHeader>
            <AttendanceToggle
              value={target.state}
              disabled={pending}
              onToggle={(state) => {
                onRespond(target.userId, state)
                onClose()
              }}
            />
            {history && <ExpandableHistory key={target.userId}>{history}</ExpandableHistory>}
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function ExpandableHistory({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-expanded={shown}
        className="mt-4 flex min-h-11 w-full shrink-0 items-center gap-2 border-t border-border/60 pt-2 text-small font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <History size={16} aria-hidden />
        {t(shown ? 'history.hide' : 'history.show')}
        <ChevronDown size={16} aria-hidden className={`ml-auto transition-transform ${shown ? 'rotate-180' : ''}`} />
      </button>
      {shown && children}
    </>
  )
}
