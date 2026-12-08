import { i18n } from '@shared/i18n/i18n'

/**
 * Naive English plural, deliberately so: event-type names are admin-configurable free text, so there
 * is no dictionary to consult. Covers the endings that actually occur in a team calendar
 * ("Match" -> "matches", "Training" -> "trainings"); an exotic name may pluralize awkwardly, which
 * is a cosmetic miss on a label, not a correctness problem.
 */
export function pluralizeType(noun: string): string {
  const lower = noun.toLowerCase()
  if (/(s|x|z|ch|sh)$/.test(lower)) return `${lower}es`
  if (/[^aeiou]y$/.test(lower)) return `${lower.slice(0, -1)}ies`
  return `${lower}s`
}

export function attendLabel(count: number, typeName: string): string {
  // Dutch leaves the team's own name unpluralized ("Meld me aanwezig voor 3× training"); English pluralizes it.
  return i18n.t('bulk.attend', { count, type: typeName.toLowerCase(), types: pluralizeType(typeName) })
}

/** The button's visible text, after the bar's one "Mark me going for" lead; `attendLabel` stays its name. */
export function attendCount(count: number, typeName: string): string {
  return i18n.t('bulk.count', { count, type: typeName.toLowerCase(), types: pluralizeType(typeName) })
}
