import { cn } from '@shared/lib/utils'

interface SwitchProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  'aria-label': string
  'aria-describedby'?: string
  disabled?: boolean
}

export function Switch({ checked, onCheckedChange, disabled, 'aria-label': ariaLabel, 'aria-describedby': describedBy }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        // tap-band: the 24px track keeps its size, the hit area is 44px tall.
        'tap-band h-6 w-11 shrink-0 rounded-full ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        // The pale off track is 1.5:1 on the page; the inset outline carries the 3:1 non-text contrast.
        checked ? 'bg-green' : 'bg-muted-foreground/30 ring-1 ring-inset ring-muted-foreground',
      )}
    >
      <span
        // left is pinned explicitly: a bare `absolute` would fall back to the static position,
        // which a button's centred text alignment drags to the middle of the track.
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </button>
  )
}
