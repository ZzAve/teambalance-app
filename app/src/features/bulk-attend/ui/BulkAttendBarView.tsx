import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@shared/ui/button'
import { attendLabel } from '../lib/attend-label'
import type { EligibleTypeGroup } from '../lib/group-by-type'

interface BulkAttendBarViewProps {
  groups: EligibleTypeGroup[]
  onAttend: (typeId: string) => void
  /** A batch is in flight: every button is disabled until it settles. */
  pending?: boolean
  /** The type whose batch is in flight: its button says so while the others are only disabled. */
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
export function BulkAttendBarView({ groups, onAttend, pending = false, pendingTypeId = null }: BulkAttendBarViewProps) {
  const { t } = useTranslation()
  if (groups.length === 0) return null

  return (
    <div data-bulk-bar="" className="mt-3 flex flex-wrap items-center gap-2">
      {/* Announces the wait; the toast that follows announces the result. */}
      <p role="status" className="sr-only">
        {pending ? t('bulkToast.saving') : ''}
      </p>
      {groups.map((group) => (
        <Button
          key={group.typeId}
          variant="outline"
          size="sm"
          onClick={() => onAttend(group.typeId)}
          disabled={pending}
          aria-busy={pending && group.typeId === pendingTypeId ? true : undefined}
          className="shrink-0 border-green/30 text-green-ink hover:bg-green/10"
        >
          <Check size={16} className={pending && group.typeId === pendingTypeId ? 'animate-pulse motion-reduce:animate-none' : undefined} />
          {pending && group.typeId === pendingTypeId ? t('bulkToast.saving') : attendLabel(group.events.length, group.typeName)}
        </Button>
      ))}
    </div>
  )
}
