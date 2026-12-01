import { i18n } from '@shared/i18n/i18n'

export function pluralizeType(noun: string): string {
  const lower = noun.toLowerCase()
  if (/(s|x|z|ch|sh)$/.test(lower)) return `${lower}es`
  if (/[^aeiou]y$/.test(lower)) return `${lower.slice(0, -1)}ies`
  return `${lower}s`
}

export function attendLabel(count: number, typeName: string): string {
  return i18n.t('bulk.attend', { count, type: typeName.toLowerCase(), types: pluralizeType(typeName) })
}
