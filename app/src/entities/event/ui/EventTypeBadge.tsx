import type { EventTypeSummary } from '@shared/api/events'
import { eventTypeName } from '../lib/event-type-name'
import { typeInk } from '../lib/hero-ink'

export function EventTypeBadge({ type }: { type: EventTypeSummary }) {
  const color = type.color ?? '#888888'
  return (
    <span
      className="rounded-full px-2 py-0.5 text-caption font-semibold"
      style={{ backgroundColor: color + '14', color: typeInk(color) }}
    >
      {eventTypeName(type)}
    </span>
  )
}
