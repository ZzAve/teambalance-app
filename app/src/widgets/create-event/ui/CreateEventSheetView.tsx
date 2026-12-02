import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SheetDescription, SheetTitle } from '@shared/ui/sheet'
import type { EventInput } from '@shared/api/events'
import type { Position } from '@shared/api/positions'
import type { EventTypeItem } from '@shared/api/event-types'
import type { Season } from '@shared/api/season'
import type { CreateRecurringEventsRequest } from '@shared/api/recurring-events'
import { CreateEventForm } from '@features/create-event/ui/CreateEventForm'
import { RecurringEventsWizard } from '@features/create-recurring-events/ui/RecurringEventsWizard'
import { CreateEntryChooser } from './CreateEntryChooser'

export type CreateEventMode = 'chooser' | 'single' | 'recurring'

interface CreateEventSheetViewProps {
  mode: CreateEventMode
  eventTypes?: EventTypeItem[]
  positions?: Position[]
  season?: Season
  today: string
  isCreatingSingle?: boolean
  isCreatingRecurring?: boolean
  singleError?: string | null
  recurringError?: string
  onBack: () => void
  onChooseSingle: () => void
  onChooseRecurring: () => void
  onSubmitSingle: (values: EventInput) => void
  onSubmitRecurring: (body: CreateRecurringEventsRequest) => void
}

export function CreateEventSheetView({
  mode,
  eventTypes = [],
  positions = [],
  season,
  today,
  isCreatingSingle,
  isCreatingRecurring,
  singleError,
  recurringError,
  onBack,
  onChooseSingle,
  onChooseRecurring,
  onSubmitSingle,
  onSubmitRecurring,
}: CreateEventSheetViewProps) {
  const { t } = useTranslation()
  const isForm = mode === 'single' || mode === 'recurring'

  return (
    <>
      <div className="relative mb-1 flex items-center justify-center">
        {isForm && (
          <button
            type="button"
            onClick={onBack}
            aria-label={t('createEntry.back')}
            className="absolute left-0 flex h-8 w-8 after:absolute after:-inset-1.5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft size={18} />
          </button>
        )}
        <SheetTitle>{t(`createEntry.title.${mode}`)}</SheetTitle>
      </div>
      <SheetDescription className="mb-4">{t(`createEntry.description.${mode}`)}</SheetDescription>

      {mode === 'chooser' && <CreateEntryChooser onSingle={onChooseSingle} onRecurring={onChooseRecurring} />}
      {mode === 'single' && (
        <CreateEventForm
          eventTypes={eventTypes}
          positions={positions}
          isPending={!!isCreatingSingle}
          onSubmit={onSubmitSingle}
          error={singleError}
        />
      )}
      {mode === 'recurring' && (
        <RecurringEventsWizard
          eventTypes={eventTypes}
          season={season}
          isPending={!!isCreatingRecurring}
          errorMessage={recurringError}
          today={today}
          onSubmit={onSubmitRecurring}
        />
      )}
    </>
  )
}
