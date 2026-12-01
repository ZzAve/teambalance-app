import type { Event } from '@shared/api/events'
import { eventTypeName } from '@entities/event/lib/event-type-name'

/** The fillable events of one event type, ready for a button of its own. */
export interface EligibleTypeGroup {
  typeId: string
  typeName: string
  events: Event[]
}

export function groupByType(events: Event[]): EligibleTypeGroup[] {
  const byType = new Map<string, EligibleTypeGroup>()

  for (const event of events) {
    const group = byType.get(event.eventType.id)
    if (group) group.events.push(event)
    else byType.set(event.eventType.id, {
      typeId: event.eventType.id,
      typeName: eventTypeName(event.eventType),
      events: [event],
    })
  }

  return [...byType.values()].sort(
    (a, b) => b.events.length - a.events.length || a.typeName.localeCompare(b.typeName),
  )
}
