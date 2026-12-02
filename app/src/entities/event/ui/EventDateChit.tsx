import { useTranslation } from 'react-i18next'
import type { EventTypeSummary } from '@shared/api/events'
import { formatLocale } from '@shared/i18n/i18n'

export function EventDateChit({ date, type }: { date: Date; type: EventTypeSummary }) {
  const color = type.color ?? '#888'
  const locale = formatLocale(useTranslation().i18n.language)

  return (
    <div
      className="flex w-[54px] shrink-0 flex-col items-center self-start rounded-lg px-1 pb-2 pt-2.5 text-white"
      style={{ backgroundColor: color }}
    >
      <span className="text-caption font-bold uppercase leading-none tracking-[0.1em] opacity-90">
        {date.toLocaleDateString(locale, { weekday: 'short' }).replace('.', '')}
      </span>
      <span className="font-display my-0.5 text-title font-extrabold leading-none">
        {date.getDate()}
      </span>
      <span className="text-caption font-bold uppercase leading-none tracking-[0.12em] opacity-80">
        {date.toLocaleDateString(locale, { month: 'short' }).replace('.', '')}
      </span>
    </div>
  )
}
