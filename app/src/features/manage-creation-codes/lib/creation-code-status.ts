import type { CreationCode } from '@shared/api/creation-codes'
import { i18n } from '@shared/i18n/i18n'

export type CreationCodeStatus = 'active' | 'expired' | 'consumed'

export function deriveCreationCodeStatus(code: CreationCode, now: Date): CreationCodeStatus {
  if (code.consumedAt) return 'consumed'
  if (code.expiresAt && new Date(code.expiresAt).getTime() <= now.getTime()) return 'expired'
  return 'active'
}

export function creationCodeStatusLabel(status: CreationCodeStatus): string {
  return i18n.t(`creationCodes.status.${status}`)
}
