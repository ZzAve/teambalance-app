import { Check } from 'lucide-react'
import { Button } from '@shared/ui/button'
import { attendLabel } from '../lib/attend-label'
import type { EligibleTypeGroup } from '../lib/group-by-type'

interface BulkAttendBarViewProps {
  groups: EligibleTypeGroup[]
  onAttend: (typeId: string) => void
  /** The type whose batch is in flight, if any. */
  pendingTypeId?: string | null
}

/**
 * The label is the confirmation: there is no modal, so the count and the type are visible before
 * the tap.
 *
 * Wraps rather than scrolls: a team with several event types gets a second line instead of buttons
 * sliding out of reach off the edge, which on a phone is the difference between an action you can
 * see and one you cannot.
 */
export function BulkAttendBarView({ groups, onAttend, pendingTypeId = null }: BulkAttendBarViewProps) {
  if (groups.length === 0) return null

  return (
    <div data-bulk-bar="" className="mt-3 flex flex-wrap items-center justify-end gap-2">
      {groups.map((group) => (
        <Button
          key={group.typeId}
          variant="outline"
          size="sm"
          onClick={() => onAttend(group.typeId)}
          disabled={pendingTypeId === group.typeId}
          className="shrink-0 border-green/30 text-green hover:bg-green/10"
        >
          <Check size={16} />
          {attendLabel(group.events.length, group.typeName)}
        </Button>
      ))}
    </div>
  )
}
