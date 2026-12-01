import { useId } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import type { ThemePreference } from '@shared/theme/theme'
import { useTranslation } from 'react-i18next'
import { i18n } from '@shared/i18n/i18n'

interface ThemeToggleViewProps {
  value: ThemePreference
  onChange: (preference: ThemePreference) => void
}

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof Monitor }[] = [
  { value: 'system', get label() { return i18n.t('theme.system') }, Icon: Monitor },
  { value: 'light', get label() { return i18n.t('theme.light') }, Icon: Sun },
  { value: 'dark', get label() { return i18n.t('theme.dark') }, Icon: Moon },
]

export function ThemeToggleView({ value, onChange }: ThemeToggleViewProps) {
  const { t } = useTranslation()
  const headingId = useId()
  const groupName = useId()

  return (
    <div>
      <h3 id={headingId} className="text-small font-semibold text-muted-foreground">
        {t('theme.heading')}
      </h3>
      <p className="mt-1 text-caption text-muted-foreground">
        {t('theme.hint')}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={headingId}
        className="mt-3 grid grid-cols-3 gap-1 rounded-md border border-border bg-card p-1"
      >
        {OPTIONS.map(({ value: option, label, Icon }) => {
          const selected = value === option
          return (
            <label key={option} className="cursor-pointer">
              <input
                type="radio"
                name={groupName}
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
                className="peer sr-only"
              />
              {/* min-h-11 keeps every segment at the ≥44px touch target the audit set (F7). */}
              <span
                className={[
                  'flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg text-caption font-semibold transition-colors',
                  'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card',
                  selected ? 'bg-blue/10 text-blue' : 'text-muted-foreground hover:text-foreground',
                ].join(' ')}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
