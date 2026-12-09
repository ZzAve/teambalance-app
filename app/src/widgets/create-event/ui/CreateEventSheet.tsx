import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@shared/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '@shared/ui/sheet'
import { useEventTypes } from '@shared/api/event-types'
import { usePositions } from '@shared/api/positions'
import { useSeason } from '@shared/api/season'
import { useCreateEvent, type EventInput } from '@shared/api/events'
import { useOpenFormHold } from '@shared/lib/open-forms'
import { holdOpenWhileBusy } from '@shared/lib/hold-open-while-busy'
import {
  RecurringCreateError,
  useCreateRecurringEvents,
  type CreateRecurringEventsRequest,
} from '@shared/api/recurring-events'
import { CreateEventSheetView, type CreateEventMode } from './CreateEventSheetView'
import { useTranslation } from 'react-i18next'

type Mode = 'closed' | CreateEventMode

/** `label` gives the trigger a visible label at every width (the empty list's "Create the first event"). */
export function CreateEventSheet({ label }: { label?: string } = {}) {
  const [mode, setMode] = useState<Mode>('closed')
  const { data: eventTypes } = useEventTypes()
  const { data: positions } = usePositions()
  const { data: season } = useSeason()
  const createEvent = useCreateEvent()
  const createSeries = useCreateRecurringEvents()
  useOpenFormHold(mode !== 'closed')

  const today = new Date().toLocaleDateString('en-CA') // 'YYYY-MM-DD' in the local zone

  const close = () => {
    setMode('closed')
    createEvent.reset()
    createSeries.reset()
  }

  const { t } = useTranslation()
  const handleSingle = (values: EventInput) => createEvent.mutate(values, { onSuccess: close })
  const handleRecurring = (body: CreateRecurringEventsRequest) => createSeries.mutate(body, { onSuccess: close })

  const seriesError = !createSeries.error
    ? undefined
    : createSeries.error instanceof RecurringCreateError
      ? t(`createEntry.seriesError.${createSeries.error.reason}`)
      : t('createEntry.seriesError.unknown')

  return (
    <Sheet
      open={mode !== 'closed'}
      onOpenChange={holdOpenWhileBusy(createEvent.isPending || createSeries.isPending, (open) =>
        open ? setMode('chooser') : close(),
      )}
    >
      <SheetTrigger asChild>
        {/* Icon-only below sm so the Events heading line fits on a phone; the label stays for screen readers. */}
        {label ? (
          <Button onClick={() => setMode('chooser')}>
            <Plus size={16} />
            {label}
          </Button>
        ) : (
          <Button onClick={() => setMode('chooser')} className="max-sm:size-11 max-sm:px-0">
            <Plus size={16} />
            <span className="sr-only sm:not-sr-only">{t('events.newEvent')}</span>
          </Button>
        )}
      </SheetTrigger>
      <SheetContent>
        {mode !== 'closed' && (
          <CreateEventSheetView
            mode={mode}
            eventTypes={eventTypes}
            positions={positions}
            season={season}
            today={today}
            isCreatingSingle={createEvent.isPending}
            isCreatingRecurring={createSeries.isPending}
            singleError={createEvent.isError ? t('createEntry.singleFailed') : null}
            recurringError={seriesError}
            onBack={() => setMode('chooser')}
            onChooseSingle={() => setMode('single')}
            onChooseRecurring={() => setMode('recurring')}
            onSubmitSingle={handleSingle}
            onSubmitRecurring={handleRecurring}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
