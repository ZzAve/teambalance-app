/* eslint-disable */
// PROTOTYPE — throwaway. Round 2 of "a teammate set my answer".
// Fixed (no variants): events list cards get a gold ring + "Set by …" strip (was variant E); the filter
// menu gets a "Set by someone else" chip and the filter icon a gold dot while any exist.
// Variants H/I/J (`?variant=`, kept in localStorage across navigation): how "Your response" on the event
// page leads to your history, and how the answer sheet (tap a person in the lineup) shows history on demand.
// The history is MOCKED: the API only stores the latest answer, who set it and when.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { ArrowLeft, ChevronDown, ChevronRight, ChevronUp, History } from 'lucide-react'
import type { AttendanceEntry, Event } from '@shared/api/events'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@shared/ui/sheet'
import { PrototypeSwitcher, usePrototypeVariant } from '@shared/ui/PrototypeSwitcher'
import { attributionName } from '../lib/attribution'

type State = AttendanceEntry['state']

export const HISTORY_VARIANTS = [
  { key: 'H', name: 'Icon + expand row' },
  { key: 'I', name: 'Caption link + drag up' },
  { key: 'J', name: 'Strip + history view' },
]
export const useHistoryVariant = () => usePrototypeVariant(HISTORY_VARIANTS.map((v) => v.key))
const Switcher = () => {
  const [variant, setVariant] = useHistoryVariant()
  return import.meta.env.DEV ? <PrototypeSwitcher variants={HISTORY_VARIANTS} current={variant} onChange={setVariant} /> : null
}

const LABEL: Record<State, string> = { ATTENDING: 'Going', MAYBE: 'Maybe', ABSENT: 'Absent', NOT_RESPONDED: 'No answer' }
const DOT: Record<State, string> = { ATTENDING: 'bg-green', MAYBE: 'bg-gold', ABSENT: 'bg-red', NOT_RESPONDED: 'bg-muted-foreground/30' }
const fmt = (d: Date) => d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// ─── mock history ────────────────────────────────────────────────────────────────────────────────

interface Step {
  state: State
  at: Date
  by: string | null // null = the member themself
}

function setByOther(event: { attendances: AttendanceEntry[] }, me: string | null | undefined) {
  const mine = me ? event.attendances.find((a) => a.userId === me) : undefined
  const name = mine ? attributionName(mine, event.attendances) : null
  return mine && name ? { mine, name } : null
}

/** Only what the API really stores: the current answer, who set it and when. Earlier steps need a log table. */
export function mockSteps(entry: AttendanceEntry, all: AttendanceEntry[]): Step[] {
  if (entry.state === 'NOT_RESPONDED') return []
  const at = entry.updatedAt ? new Date(entry.updatedAt) : new Date()
  return [{ state: entry.state, at, by: attributionName(entry, all) }]
}

function Timeline({ steps, self }: { steps: Step[]; self: boolean }) {
  if (steps.length === 0) return <p className="mt-3 text-small text-muted-foreground">No answer given yet.</p>
  return (
    <ol className="relative ml-3 mt-3 border-l-2 border-border/60">
      {[...steps].reverse().map((s, i) => (
        <li key={i} className="relative pb-4 pl-5 last:pb-0">
          <span className={`absolute -left-[7px] top-1 size-3 rounded-full ${DOT[s.state]} ${s.by ? 'ring-2 ring-gold ring-offset-2 ring-offset-background' : ''}`} />
          <span className="font-semibold">{LABEL[s.state]}</span>
          <p className="text-small text-muted-foreground">
            {fmt(s.at)} · {s.by ? <span className="font-semibold text-foreground">set by {s.by}</span> : self ? 'by you' : 'by themself'}
          </p>
        </li>
      ))}
      <li className="pl-5 pt-3 text-caption italic text-muted-foreground">Earlier changes aren't stored yet (prototype).</li>
    </ol>
  )
}

function HistorySheet({ open, title, steps, onClose }: { open: boolean; title: string; steps: Step[]; onClose: () => void }) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <Timeline steps={steps} self />
      </SheetContent>
    </Sheet>
  )
}

// ─── Events list: ring + strip, and the filter ───────────────────────────────────────────────────

export const useSetByOthersFilter = create<{ only: boolean; count: number; setOnly: (v: boolean) => void; setCount: (n: number) => void }>(
  (set) => ({ only: false, count: 0, setOnly: (only) => set({ only }), setCount: (count) => set({ count }) }),
)

export function useSetByOthersList(events: Event[], me: string | null | undefined) {
  const { only, setCount } = useSetByOthersFilter()
  const [sheet, setSheet] = useState<{ title: string; steps: Step[] } | null>(null)
  const flagged = events.filter((e) => setByOther(e, me))
  useEffect(() => setCount(flagged.length), [flagged.length, setCount])
  if (!import.meta.env.DEV) return { above: null, visible: events, wrap: (_e: Event, card: ReactNode) => card }

  return {
    above: (
      <>
        <Switcher />
        <HistorySheet open={sheet != null} title={sheet?.title ?? ''} steps={sheet?.steps ?? []} onClose={() => setSheet(null)} />
      </>
    ),
    visible: only ? flagged : events,
    wrap: (e: Event, card: ReactNode) => {
      const hit = setByOther(e, me)
      if (!hit) return card
      const at = hit.mine.updatedAt ? fmt(new Date(hit.mine.updatedAt)) : ''
      return (
        <div className="rounded-xl ring-2 ring-gold ring-offset-2 ring-offset-background">
          {card}
          <button
            onClick={() => setSheet({ title: `Your answer for ${e.title}`, steps: mockSteps(hit.mine, e.attendances) })}
            className="flex min-h-10 w-full items-center gap-2 rounded-b-xl bg-gold/15 px-3.5 text-small text-gold-ink"
          >
            <History size={15} /> Set by {hit.name} · {at}
            <ChevronRight size={16} className="ml-auto" />
          </button>
        </div>
      )
    },
  }
}

/** The chip in the filter menu, under "Your answer". */
export function SetByOthersChip() {
  const { only, count, setOnly } = useSetByOthersFilter()
  if (!import.meta.env.DEV || (count === 0 && !only)) return null
  return (
    <button
      onClick={() => setOnly(!only)}
      aria-pressed={only}
      className={`mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-small font-semibold ${only ? 'border-gold bg-gold text-gold-foreground' : 'border-gold/50 text-gold-ink'}`}
    >
      <span className={`size-2.5 rounded-full ring-2 ${only ? 'ring-gold-foreground' : 'ring-gold'}`} />
      Set by someone else ({count})
    </button>
  )
}

/** A gold dot on the filter icon while a teammate set any of your answers. */
export function SetByOthersFilterDot() {
  const { count } = useSetByOthersFilter()
  if (!import.meta.env.DEV || count === 0) return null
  return <span className="absolute -left-1 -top-1 size-3 rounded-full border-2 border-background bg-gold" />
}

// ─── Event detail: "Your response" ───────────────────────────────────────────────────────────────

export function YourResponsePrototype({
  label,
  toggle,
  title,
  attendances,
  currentUserId,
}: {
  label: ReactNode
  toggle: ReactNode
  title: string
  attendances: AttendanceEntry[]
  currentUserId: string
}) {
  const [variant] = useHistoryVariant()
  const [open, setOpen] = useState(false)
  const mine = attendances.find((a) => a.userId === currentUserId)
  const setBy = mine ? attributionName(mine, attendances) : null
  const steps = mine ? mockSteps(mine, attendances) : []
  const sheet = <HistorySheet open={open} title={`Your answer for ${title}`} steps={steps} onClose={() => setOpen(false)} />
  const at = mine?.updatedAt ? fmt(new Date(mine.updatedAt)) : ''

  return (
    <div className="mt-6">
      <Switcher />
      <div className="mb-3 flex items-center gap-1.5">
        {label}
        {variant === 'H' && steps.length > 0 && (
          <button onClick={() => setOpen(true)} aria-label="Answer history" className={`-my-2 flex size-9 items-center justify-center rounded-full ${setBy ? 'text-gold-ink' : 'text-muted-foreground'}`}>
            <span className="relative">
              <History size={16} />
              {setBy && <span className="absolute -right-1 -top-1 size-2 rounded-full bg-gold ring-2 ring-background" />}
            </span>
          </button>
        )}
      </div>
      <div role="group">{toggle}</div>

      {variant === 'H' && setBy && <p className="mt-2 text-caption text-muted-foreground">set by {setBy}</p>}

      {variant === 'I' && steps.length > 0 && (
        <button onClick={() => setOpen(true)} className="mt-2 text-caption text-muted-foreground">
          {setBy ? <>set by <b className="text-foreground">{setBy}</b> · </> : <>answered {at} · </>}
          <span className="font-semibold text-blue">History ›</span>
        </button>
      )}

      {variant === 'J' && setBy && (
        <button onClick={() => setOpen(true)} className="mt-2 flex min-h-10 w-full items-center gap-2 rounded-lg bg-gold/15 px-3 text-small text-gold-ink ring-2 ring-gold">
          <History size={15} /> Set by {setBy} · {at}
          <span className="ml-auto font-semibold">History</span>
          <ChevronRight size={16} />
        </button>
      )}
      {sheet}
    </div>
  )
}

// ─── Answer sheet: history on demand ─────────────────────────────────────────────────────────────

/** Lays out the answer sheet's body; `toggle` is the sheet's own answer control. */
export function AnswerSheetBody({ toggle, entry, all, isSelf }: { toggle: ReactNode; entry: AttendanceEntry | undefined; all: AttendanceEntry[]; isSelf: boolean }) {
  const [variant] = useHistoryVariant()
  const [shown, setShown] = useState(false)
  const dragFrom = useRef<number | null>(null)
  if (!import.meta.env.DEV || !entry) return <>{toggle}</>
  const steps = mockSteps(entry, all)
  const setBy = attributionName(entry, all)

  if (variant === 'H')
    return (
      <>
        {toggle}
        <button onClick={() => setShown(!shown)} className="mt-4 flex min-h-11 w-full items-center gap-2 border-t border-border/60 pt-3 text-small font-semibold text-muted-foreground">
          <History size={15} /> {shown ? 'Hide history' : 'Show history'}
          {setBy && !shown && <span className="size-2 rounded-full bg-gold" />}
          <ChevronDown size={16} className={`ml-auto transition-transform ${shown ? 'rotate-180' : ''}`} />
        </button>
        {shown && <Timeline steps={steps} self={isSelf} />}
      </>
    )

  if (variant === 'I')
    return (
      <>
        {toggle}
        {/* Drag this handle up (or tap it) to pull the history into the sheet. */}
        <div
          role="button"
          onClick={() => setShown(!shown)}
          onPointerDown={(e) => (dragFrom.current = e.clientY)}
          onPointerMove={(e) => {
            if (dragFrom.current == null) return
            const dy = e.clientY - dragFrom.current
            if (dy < -30) setShown(true), (dragFrom.current = null)
            if (dy > 30) setShown(false), (dragFrom.current = null)
          }}
          onPointerUp={() => (dragFrom.current = null)}
          className="mt-4 flex touch-none flex-col items-center gap-0.5 pt-1 text-caption text-muted-foreground"
        >
          {shown ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          <span>{shown ? 'History' : 'Drag up for history'}</span>
        </div>
        <div className={`overflow-hidden transition-[max-height] duration-300 ${shown ? 'max-h-96' : 'max-h-0'}`}>
          <Timeline steps={steps} self={isSelf} />
        </div>
      </>
    )

  // J: a "last changed" row that swaps the sheet to a history view.
  if (shown)
    return (
      <>
        <button onClick={() => setShown(false)} className="flex min-h-10 items-center gap-1.5 text-small font-semibold text-blue">
          <ArrowLeft size={16} /> Back to answer
        </button>
        <Timeline steps={steps} self={isSelf} />
      </>
    )
  return (
    <>
      {toggle}
      {steps.length > 0 && (
        <button
          onClick={() => setShown(true)}
          className={`mt-4 flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-small ${setBy ? 'bg-gold/15 text-gold-ink ring-2 ring-gold' : 'bg-muted text-muted-foreground'}`}
        >
          <History size={15} />
          Last changed {setBy ? `by ${setBy}` : isSelf ? 'by you' : ''} · {fmt(steps[steps.length - 1].at)}
          <ChevronRight size={16} className="ml-auto" />
        </button>
      )}
    </>
  )
}
