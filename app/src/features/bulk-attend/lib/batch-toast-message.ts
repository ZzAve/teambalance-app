import { i18n } from '@shared/i18n/i18n'
import { pluralizeType } from './attend-label'

export function batchToastMessage(created: number, requested: number, typeName: string): string {
  if (created === 0) return i18n.t('bulkToast.nothing')

  const words = { count: created, type: typeName.toLowerCase(), types: pluralizeType(typeName) }
  if (created === requested) return i18n.t('bulkToast.all', words)

  return i18n.t('bulkToast.partial', { ...words, requested, skipped: requested - created })
}
