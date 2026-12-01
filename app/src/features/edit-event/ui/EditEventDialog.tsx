import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@shared/ui/dialog'
import { Button } from '@shared/ui/button'
import { useUpdateEvent, type Event, type EventDetail } from '@shared/api/events'
import { useEventTypes } from '@shared/api/event-types'
import { usePositions } from '@shared/api/positions'
import { useResetAttendance } from '@shared/api/attendances'
import { useOpenFormHold } from '@shared/lib/open-forms'
import { holdOpenWhileBusy } from '@shared/lib/hold-open-while-busy'
import { EditEventDialogView } from './EditEventDialogView'

interface EditEventDialogProps {
  event: EventDetail
  /** Every occurrence sharing this event's recurring group. A single-element (or empty) list is standalone. */
  siblings?: Event[]
}

export function EditEventDialog({ event, siblings = [] }: EditEventDialogProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  useOpenFormHold(open)
  // Archived types included: an event may hold one that was archived without migration, and the
  // picker must still be able to show the type this event actually has. The View narrows the
  // choices back down to the active ones plus that.
  const { data: eventTypes } = useEventTypes(true)
  const { data: positions } = usePositions()
  const updateEvent = useUpdateEvent()
  const resetAttendance = useResetAttendance()

  // Held open while saving, so the save's success closes the dialog it came from; a close drops the
  // error so a reopen starts clean.
  const onOpenChange = holdOpenWhileBusy(updateEvent.isPending, (next) => {
    setOpen(next)
    if (!next) updateEvent.reset()
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="flex-1">
          <Pencil size={15} />
          {t('editEvent.title')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('editEvent.title')}</DialogTitle>
        </DialogHeader>
        <EditEventDialogView
          event={event}
          siblings={siblings}
          eventTypes={eventTypes}
          positions={positions}
          isPending={updateEvent.isPending}
          isError={updateEvent.isError}
          onSubmit={({ resetResponses, ...update }) =>
            updateEvent.mutate(update, {
              onSuccess: () => {
                if (resetResponses) resetAttendance.mutate(event.id)
                setOpen(false)
                updateEvent.reset()
              },
            })
          }
        />
      </DialogContent>
    </Dialog>
  )
}
