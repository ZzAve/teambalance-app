import type { ComponentProps } from 'react'
import type { EventListView } from '@entities/event/ui/EventListView'

export function eventsPageSignature({
  heroEventId,
  list,
}: {
  heroEventId?: string
  list: Pick<ComponentProps<typeof EventListView>, 'events' | 'isLoading' | 'error'>
}): string | null {
  if (list.events.length === 0 && (list.isLoading || list.error)) return null
  return `${heroEventId ?? ''}|${list.events.map((e) => e.id).join(',')}`
}
