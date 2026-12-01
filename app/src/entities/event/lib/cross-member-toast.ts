import { ATTENDANCE_WORDS, type AttendanceState } from './attendance-words'
import { i18n } from '@shared/i18n/i18n'

interface CrossMemberToast {
  message: string
  /** The state to restore on Undo, or null when it can't be restored. */
  undoState: AttendanceState | null
}

export function crossMemberToast(name: string, next: AttendanceState, prior: AttendanceState): CrossMemberToast {
  return {
    message: i18n.t('crossMember.set', { name, word: ATTENDANCE_WORDS[next].word }),
    undoState: prior === 'NOT_RESPONDED' ? null : prior,
  }
}
