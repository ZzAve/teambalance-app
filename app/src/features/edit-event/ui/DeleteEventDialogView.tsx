import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DialogFooter } from '@shared/ui/dialog'
import { Button } from '@shared/ui/button'
import { type Event, type EventSeriesScope } from '@shared/api/events'
import { SeriesScopeField } from './SeriesScopeField'

interface DeleteEventDialogViewProps {
  eventId: string
  /** Every occurrence sharing this event's recurring group. A single-element (or empty) list is standalone. */
  siblings?: Event[]
  /** The delete mutation is in flight — the buttons disable and the confirm shows "Deleting…". */
  isPending?: boolean
  /** The delete mutation failed — render the inline error shell. */
  isError?: boolean
  onDelete: (scope: EventSeriesScope) => void
  onCancel: () => void
}

export function DeleteEventDialogView({
  eventId,
  siblings = [],
  isPending,
  isError,
  onDelete,
  onCancel,
}: DeleteEventDialogViewProps) {
  const { t } = useTranslation()
  const isSeries = siblings.length > 1
  const [scope, setScope] = useState<EventSeriesScope>('THIS')

  const confirmLabel = isPending
    ? t('deleteEvent.deleting')
    : isSeries && scope !== 'THIS'
      ? t('deleteEvent.confirmMany')
      : t('deleteEvent.confirmOne')

  return (
    <>
      {isSeries && (
        <SeriesScopeField
          siblings={siblings}
          currentId={eventId}
          scope={scope}
          onScopeChange={setScope}
          variant="delete"
        />
      )}
      {isError && (
        <p className="rounded-lg border border-red/40 bg-red/10 px-3 py-2 text-small text-red-ink">
          {t('deleteEvent.failed')}
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={isPending}>
          {t('common.cancel')}
        </Button>
        <Button variant="destructive" onClick={() => onDelete(scope)} disabled={isPending}>
          {confirmLabel}
        </Button>
      </DialogFooter>
    </>
  )
}
