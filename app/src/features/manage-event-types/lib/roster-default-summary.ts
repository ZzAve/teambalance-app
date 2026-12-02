import { i18n } from '@shared/i18n/i18n'
import type { RosterRequirement } from '@shared/api/event-types'
import type { Position } from '@shared/api/positions'

/**
 * Deliberately not the card's status: that is what the *event* currently looks like, this is what the
 * *type* asks for. Nothing is computed against attendance here.
 */
export function rosterDefaultSummary(requirement: RosterRequirement, positions: Position[]): string {
  if (!requirement.trackRoster) return i18n.t('eventTypes.summary.none')

  const labelById = new Map(positions.map((p) => [p.id, p.label]))
  // Unknown ids are skipped rather than rendered as a raw uuid: a target can outlive its position
  // for the instant between a delete's two writes, and the summary is not the place to expose that.
  const perPosition = requirement.positionTargets
    .map((t) => {
      const label = labelById.get(t.positionId)
      return label ? `${t.count} ${label}` : null
    })
    .filter((s): s is string => s !== null)

  const total = requirement.totalTarget != null ? i18n.t('eventTypes.summary.total', { count: requirement.totalTarget }) : null
  const parts = [...perPosition, total].filter((s): s is string => s !== null)

  return parts.length === 0 ? i18n.t('eventTypes.summary.nothingRequired') : parts.join(' · ')
}
