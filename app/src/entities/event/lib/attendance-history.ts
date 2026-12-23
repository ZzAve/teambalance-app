import type { AttendanceChange } from '@shared/api/attendances'
import { i18n } from '@shared/i18n/i18n'

/** Who made one Attendance Change, as its History entry says it. */
export function historyEntryLabel({ setter, confirmation }: AttendanceChange, viewerId: string | null): string {
  if (setter.kind === 'PLATFORM_ADMIN') return i18n.t('history.platformAdmin')
  if (setter.kind === 'MEMBER' && setter.memberId === viewerId) {
    return i18n.t(confirmation ? 'history.confirmedByYou' : 'history.byYou')
  }
  // A former Member comes without a name.
  const name = setter.displayName ?? i18n.t('attribution.teammate')
  return i18n.t(confirmation ? 'history.confirmedBy' : 'history.setBy', { name })
}
