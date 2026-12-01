import type { RosterTone } from '../lib/roster-view'

export const VERDICT_TONE: Record<RosterTone, string> = {
  covered: 'text-green-dark',
  short: 'text-gold-ink',
  critical: 'text-red-ink',
}
