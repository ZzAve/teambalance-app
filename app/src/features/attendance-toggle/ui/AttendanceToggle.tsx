import type { ComponentType, MouseEvent } from 'react'
import { Check, HelpCircle, X } from 'lucide-react'
import { ATTENDANCE_WORDS } from '@entities/event/lib/attendance-words'

export type AttendanceState = 'ATTENDING' | 'MAYBE' | 'ABSENT' | 'NOT_RESPONDED'

interface ResponseOption {
  value: AttendanceState
  readonly label: string
  icon: ComponentType<{ size?: number; className?: string }>
  activeClass: string
  inactiveClass: string
}

// `label` getters read the words in the current language at render, not at module load.
// Active fills use the -dark ramp (and dark ink on gold) so the label clears 4.5:1 in both themes;
// white on the plain green is 3.4:1 and on gold 1.85:1 (contrast pinned in app/styles/global.css.test.ts).
const RESPONSE_OPTIONS: ResponseOption[] = [
  {
    value: 'ATTENDING',
    get label() { return ATTENDANCE_WORDS.ATTENDING.word },
    icon: Check,
    activeClass: 'bg-green-dark text-white border-green-dark hover:bg-green-dark/90',
    inactiveClass: 'border-green/30 text-green-ink hover:bg-green/10',
  },
  {
    value: 'MAYBE',
    get label() { return ATTENDANCE_WORDS.MAYBE.word },
    icon: HelpCircle,
    activeClass: 'bg-gold text-gold-foreground border-gold hover:bg-gold/90',
    inactiveClass: 'border-gold/30 text-gold-ink hover:bg-gold/10',
  },
  {
    value: 'ABSENT',
    get label() { return ATTENDANCE_WORDS.ABSENT.word },
    icon: X,
    activeClass: 'bg-red-dark text-white border-red-dark hover:bg-red-dark/90',
    inactiveClass: 'border-red/30 text-red-ink hover:bg-red/10',
  },
]

interface AttendanceToggleProps {
  value: AttendanceState
  onToggle: (state: AttendanceState) => void
  disabled?: boolean
}

export function AttendanceToggle({ value, onToggle, disabled = false }: AttendanceToggleProps) {
  return (
    <div className="flex gap-2">
      {RESPONSE_OPTIONS.map(({ value: option, label, icon: Icon, activeClass, inactiveClass }) => {
        const isActive = value === option
        const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
          e.preventDefault()
          onToggle(option)
        }
        return (
          <button
            key={option}
            aria-pressed={isActive}
            disabled={disabled}
            onClick={handleClick}
            className={[
              // min-h-11 holds the 44px touch target that the reduced vertical padding would
              // otherwise drop below; px-2 keeps the label off the border.
              'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border-2 px-2 py-2.5 text-small font-semibold ring-offset-background transition-[color,background-color,border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95',
              isActive ? activeClass : inactiveClass,
              disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
            ].join(' ')}
          >
            <Icon size={18} />
            {label}
          </button>
        )
      })}
    </div>
  )
}
