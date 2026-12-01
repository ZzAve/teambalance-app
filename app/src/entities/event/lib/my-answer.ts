import { ATTENDANCE_WORDS, type AttendanceState } from './attendance-words'
import { i18n } from '@shared/i18n/i18n'

/** The viewer's own answer, in words, plus which semantic tone the pill carries. */
export interface MyAnswer {
  label: string
  /** `prompt` is the unanswered state — the one that asks for something, drawn as an invitation. */
  tone: 'attending' | 'maybe' | 'absent' | 'prompt'
}

/**
 * The viewer's own attendance, said in words for the card's answer pill.
 *
 * [setBy] names whoever gave the answer when that was not the viewer (⑪).
 * It never applies to `NOT_RESPONDED`.
 */
export function myAnswer(state: AttendanceState, setBy?: string | null): MyAnswer {
  switch (state) {
    case 'ATTENDING':
      return { label: setBy ? i18n.t('myAnswer.setBy', { name: setBy, status: ATTENDANCE_WORDS.ATTENDING.status }) : ATTENDANCE_WORDS.ATTENDING.pill, tone: 'attending' }
    case 'MAYBE':
      return { label: setBy ? i18n.t('myAnswer.setByMaybe', { name: setBy }) : ATTENDANCE_WORDS.MAYBE.pill, tone: 'maybe' }
    case 'ABSENT':
      return { label: setBy ? i18n.t('myAnswer.setBy', { name: setBy, status: ATTENDANCE_WORDS.ABSENT.status }) : ATTENDANCE_WORDS.ABSENT.pill, tone: 'absent' }
    case 'NOT_RESPONDED':
      return { label: ATTENDANCE_WORDS.NOT_RESPONDED.pill, tone: 'prompt' }
  }
}
