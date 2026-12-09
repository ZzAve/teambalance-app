import { useTranslation } from 'react-i18next'
import type { EventTypeSummary } from '@shared/api/events'
import { formatLocale } from '@shared/i18n/i18n'
import { heroColors } from '../lib/hero-ink'

export function EventDateChit({ date, type }: { date: Date; type: EventTypeSummary }) {
  // The hero's ground and ink: every palette colour clears 4.5:1 for the 12px lines (lib/hero-ink).
  const { ink, from } = heroColors(type.color ?? '#888888')
  const locale = formatLocale(useTranslation().i18n.language)

  return (
    <div
      className="flex w-[54px] shrink-0 flex-col items-center self-start rounded-lg px-1 pb-2 pt-2.5"
      style={{ backgroundColor: from, color: ink }}
    >
      <span className="text-caption font-bold uppercase leading-none tracking-[0.1em]">
        {date.toLocaleDateString(locale, { weekday: 'short' }).replace('.', '')}
      </span>
      <span className="font-display my-0.5 text-title font-extrabold leading-none">
        {date.getDate()}
      </span>
      <span className="text-caption font-bold uppercase leading-none tracking-[0.12em]">
        {date.toLocaleDateString(locale, { month: 'short' }).replace('.', '')}
      </span>
    </div>
  )
}
