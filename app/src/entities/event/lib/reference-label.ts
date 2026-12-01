import type { EventReference } from '@shared/api/events'

/**
 * The label shown for a reference: the admin's title, or the URL host as a fallback when the title
 * is blank.
 */
export function referenceLabel(ref: EventReference): string {
  if (ref.title && ref.title.trim()) return ref.title
  try {
    return new URL(ref.url).host
  } catch {
    return ref.url
  }
}
