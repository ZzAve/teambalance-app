import { useTranslation } from 'react-i18next'
import type { EventTypeItem, RosterRequirement } from '@shared/api/event-types'
import type { Position } from '@shared/api/positions'
import { RosterRequirementEditor } from './RosterRequirementEditor'
import { rosterDefaultSummary } from '../lib/roster-default-summary'
import { eventTypeName } from '@entities/event/lib/event-type-name'

interface RosterOverrideFieldProps {
  value?: RosterRequirement | null
  eventType?: EventTypeItem
  positions?: Position[]
  disabled?: boolean
  onChange: (next: RosterRequirement | undefined) => void
}

export function RosterOverrideField({
  value,
  eventType,
  positions = [],
  disabled,
  onChange,
}: RosterOverrideFieldProps) {
  const { t } = useTranslation()
  const inheriting = value == null
  const typeDefault = eventType?.rosterDefault

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-small font-medium">{t('eventTypes.roster')}</legend>

      <div className="flex gap-2" role="radiogroup" aria-label={t('eventTypes.roster')}>
        <button
          type="button"
          role="radio"
          aria-checked={inheriting}
          disabled={disabled}
          onClick={() => onChange(undefined)}
          className={`rounded-full border px-3 py-1.5 text-small ${
            inheriting ? 'border-foreground bg-foreground text-background' : 'border-border'
          }`}
        >
          {t('eventTypes.inherit')}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={!inheriting}
          disabled={disabled}
          onClick={() => {
            if (inheriting) {
              onChange(typeDefault ?? { trackRoster: false, totalTarget: undefined, positionTargets: [] })
            }
          }}
          className={`rounded-full border px-3 py-1.5 text-small ${
            !inheriting ? 'border-foreground bg-foreground text-background' : 'border-border'
          }`}
        >
          {t('eventTypes.customise')}
        </button>
      </div>

      {inheriting ? (
        <p className="text-caption text-muted-foreground">
          {eventType
            ? t('eventTypes.follows', {
                type: eventTypeName(eventType),
                summary: rosterDefaultSummary(eventType.rosterDefault, positions),
              })
            : t('eventTypes.followsDefault')}
        </p>
      ) : (
        <RosterRequirementEditor
          idPrefix="event-override"
          value={value}
          positions={positions}
          disabled={disabled}
          onChange={onChange}
        />
      )}
    </fieldset>
  )
}
