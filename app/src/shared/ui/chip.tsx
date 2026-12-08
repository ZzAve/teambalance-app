import type { CSSProperties, ReactNode } from 'react'

interface ChipProps {
  pressed: boolean
  onToggle: () => void
  activeClassName?: string
  inactiveClassName?: string
  activeStyle?: CSSProperties
  inactiveStyle?: CSSProperties
  disabled?: boolean
  children: ReactNode
}

/** A pill-shaped toggle button, `aria-pressed` when on. `type="button"` so it never submits a form it sits in. */
export function Chip({
  pressed,
  onToggle,
  activeClassName,
  inactiveClassName,
  activeStyle,
  inactiveStyle,
  disabled,
  children,
}: ChipProps) {
  // The button is the 44px hit area; the pill inside it stays compact. A tap-band would overlap the
  // next row in the wrapped chip groups (gap-2), so the height lives on the button instead.
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onToggle}
      className="group inline-flex min-h-11 shrink-0 items-center focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        style={pressed ? activeStyle : inactiveStyle}
        className={[
          'rounded-full border px-3 py-1.5 text-caption font-semibold ring-offset-background transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2',
          pressed ? activeClassName : inactiveClassName,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </span>
    </button>
  )
}
