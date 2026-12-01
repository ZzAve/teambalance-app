import { i18n } from '@shared/i18n/i18n'
/** How far ahead a relative-time label is worth showing, in calendar days. */
export const RELATIVE_WINDOW_DAYS = 7

type RelativeLabelEmphasis = 'solid' | 'quiet'

export interface RelativeLabel {
  text: string
  /** `solid` renders a hue-neutral ink pill; `quiet` is muted grey text with no pill. */
  emphasis: RelativeLabelEmphasis
}

const MS_PER_DAY = 24 * 60 * 60 * 1000
const SATURDAY = 6
const SUNDAY = 0

const toDate = (value: string | Date) => (value instanceof Date ? value : new Date(value))

const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate())

/**
 * Calendar days from `now` to `startTime`, counted in the viewer's local zone: how many midnights
 * sit between them, not how many 24-hour blocks.
 *
 * Rounding absorbs the 23- and 25-hour days a DST transition produces.
 */
export function calendarDaysUntil(startTime: string | Date, now: Date): number {
  const diff = startOfDay(toDate(startTime)).getTime() - startOfDay(now).getTime()
  return Math.round(diff / MS_PER_DAY)
}

function daysToComingWeekend(now: Date): number[] {
  const weekday = now.getDay()
  const daysToSaturday = SATURDAY - weekday
  return weekday === SUNDAY ? [] : [daysToSaturday, daysToSaturday + 1]
}

/**
 * The graduated relative-time label for an event, or `null` when the date alone should carry it.
 *
 * Rules are evaluated top-down, first match wins:
 *
 * | Condition                                            | Text            | Emphasis         |
 * |------------------------------------------------------|-----------------|------------------|
 * | Same calendar day                                     | `Today`         | solid            |
 * | Next calendar day                                     | `Tomorrow`      | solid            |
 * | Coming Sat/Sun, ≥2 days away, within the window       | `This weekend`  | quiet (solid ≤2) |
 * | Within the window, ≤2 days away                       | `in N days`     | solid            |
 * | Within the window, 3–7 days away                      | `in N days`     | quiet            |
 * | Beyond the window (or in the past)                    | —               | —                |
 *
 * The text is in the current language (ADR-0043).
 */
export function relativeEventLabel(startTime: string | Date, now: Date): RelativeLabel | null {
  const days = calendarDaysUntil(startTime, now)

  if (days < 0) return null
  if (days === 0) return { text: i18n.t('relativeDay.today'), emphasis: 'solid' }
  if (days === 1) return { text: i18n.t('relativeDay.tomorrow'), emphasis: 'solid' }
  if (days > RELATIVE_WINDOW_DAYS) return null

  const emphasis: RelativeLabelEmphasis = days <= 2 ? 'solid' : 'quiet'

  if (daysToComingWeekend(now).includes(days)) return { text: i18n.t('relativeDay.thisWeekend'), emphasis }

  return { text: i18n.t('relativeDay.inDays', { count: days }), emphasis }
}
