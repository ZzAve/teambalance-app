import { useState } from 'react'
import { holdOpenWhileBusy } from '@shared/lib/hold-open-while-busy'
import { useNavigate } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@shared/ui/dialog'
import { Button } from '@shared/ui/button'
import { useDeleteEvent, type Event } from '@shared/api/events'
import { DeleteEventDialogView } from './DeleteEventDialogView'
import { useTeamRoutes } from '@shared/lib/team-routes'

interface DeleteEventDialogProps {
  eventId: string
  title: string
  /** Every occurrence sharing this event's recurring group. A single-element (or empty) list is standalone. */
  siblings?: Event[]
}

/**
 * On success it navigates back to the event list, since the detail route may be gone.
 */
export function DeleteEventDialog({ eventId, title, siblings = [] }: DeleteEventDialogProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const routes = useTeamRoutes()
  const deleteEvent = useDeleteEvent()

  const isSeries = siblings.length > 1

  // Held open while deleting; a close drops the error so a reopen starts clean.
  const onOpenChange = holdOpenWhileBusy(deleteEvent.isPending, (next) => {
    setOpen(next)
    if (!next) deleteEvent.reset()
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Button
        variant="outline"
        className="flex-1 border-red/30 text-red-ink hover:bg-red/5 hover:text-red-ink"
        onClick={() => setOpen(true)}
      >
        <Trash2 size={15} />
        {t('deleteEvent.button')}
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isSeries ? t('deleteEvent.titleSeries') : t('deleteEvent.titleOne')}</DialogTitle>
          <DialogDescription>
            {t('deleteEvent.description', { title })}
          </DialogDescription>
        </DialogHeader>
        <DeleteEventDialogView
          eventId={eventId}
          siblings={siblings}
          isPending={deleteEvent.isPending}
          isError={deleteEvent.isError}
          onDelete={(scope) =>
            deleteEvent.mutate({ id: eventId, scope }, { onSuccess: () => navigate({ to: routes.events }) })
          }
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
