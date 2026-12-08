import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Position } from '@shared/api/positions'
import { PositionPicker } from '@entities/position/ui/PositionPicker'
import { Button } from '@shared/ui/button'
import { Input } from '@shared/ui/input'
import { Label } from '@shared/ui/label'
import { parseShirtNumber } from '../lib/parse-shirt-number'
import { validateDisplayName } from '../lib/validate-display-name'
import { validatePosition } from '../lib/validate-position'
import { useTranslation } from 'react-i18next'

interface EditProfileFormProps {
  currentName: string
  /** The team's position vocabulary. Empty → the picker is hidden and position is left untouched. */
  positions: Position[]
  currentPositionId: string | null
  /** Shows the Shirt Number field (ADR-0038). Off where the form edits only name and position. */
  withShirtNumber?: boolean
  currentShirtNumber?: number | null
  isSaving: boolean
  onSubmit: (name: string, positionId: string | null, shirtNumber: number | null) => void
  /** Renders a Cancel button beside Save when given. */
  onCancel?: () => void
  /** Backend error discriminator surfaced by the container (e.g. "NAME_TAKEN"). */
  errorCode?: string
}

export function EditProfileForm({
  currentName,
  positions,
  currentPositionId,
  withShirtNumber = false,
  currentShirtNumber = null,
  isSaving,
  onSubmit,
  onCancel,
  errorCode,
}: EditProfileFormProps) {
  const [name, setName] = useState(currentName)
  const [positionId, setPositionId] = useState<string | null>(currentPositionId)
  const [shirtNumberText, setShirtNumberText] = useState(currentShirtNumber?.toString() ?? '')
  const [touched, setTouched] = useState(false)

  const nameError = validateDisplayName(name)
  const { t } = useTranslation()
  const positionError = validatePosition(positions, positionId)
  const shirtNumber = parseShirtNumber(shirtNumberText)
  const validationError = nameError ?? positionError ?? shirtNumber.error

  const id = useId()
  const nameErrorId = `${id}-name-error`
  const positionErrorId = `${id}-position-error`
  const shirtErrorId = `${id}-shirt-error`
  const nameInput = useRef<HTMLInputElement>(null)
  const shirtInput = useRef<HTMLInputElement>(null)
  const showNameError = (touched && !!nameError) || errorCode === 'NAME_TAKEN'
  const showPositionError = touched && !!positionError
  const showShirtError = (touched && !!shirtNumber.error) || errorCode === 'NUMBER_TAKEN'

  // A refusal from the server lands on its field, so the user is already where the fix goes.
  useEffect(() => {
    if (errorCode === 'NAME_TAKEN') nameInput.current?.focus()
    if (errorCode === 'NUMBER_TAKEN') shirtInput.current?.focus()
  }, [errorCode])

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (validationError) {
      setTouched(true)
      if (nameError) nameInput.current?.focus()
      else if (shirtNumber.error) shirtInput.current?.focus()
      return
    }
    onSubmit(name.trim(), positionId, withShirtNumber ? shirtNumber.value : currentShirtNumber)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <Label htmlFor="displayName">{t('profileForm.displayName')}</Label>
        <Input
          id="displayName"
          name="displayName"
          ref={nameInput}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setTouched(true)
          }}
          aria-invalid={showNameError || undefined}
          aria-describedby={showNameError ? nameErrorId : undefined}
          placeholder={t('profileForm.namePlaceholder')}
        />
        {showNameError && (
          <p id={nameErrorId} className="mt-1 text-small text-red-ink">
            {touched && nameError ? nameError : t('profileForm.nameTaken')}
          </p>
        )}
      </div>

      {positions.length > 0 && (
        <div>
          <Label htmlFor="position">{t('profileForm.position')}</Label>
          <PositionPicker
            aria-label={t('profileForm.position')}
            aria-describedby={showPositionError ? positionErrorId : undefined}
            positions={positions}
            value={positionId}
            onChange={(id) => {
              setPositionId(id)
              setTouched(true)
            }}
          />
          {showPositionError && (
            <p id={positionErrorId} className="mt-1 text-small text-red-ink">
              {positionError}
            </p>
          )}
        </div>
      )}

      {withShirtNumber && (
        <div>
          <Label htmlFor="shirtNumber">{t('profileForm.shirtNumber')}</Label>
          <Input
            id="shirtNumber"
            name="shirtNumber"
            ref={shirtInput}
            inputMode="numeric"
            value={shirtNumberText}
            onChange={(e) => {
              setShirtNumberText(e.target.value)
              setTouched(true)
            }}
            aria-invalid={showShirtError || undefined}
            aria-describedby={showShirtError ? shirtErrorId : undefined}
            placeholder={t('profileForm.shirtNone')}
            className="w-24"
          />
          {showShirtError && (
            <p id={shirtErrorId} className="mt-1 text-small text-red-ink">
              {touched && shirtNumber.error ? shirtNumber.error : t('profileForm.numberTaken')}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={isSaving || !!validationError}>
          {isSaving ? t('profileForm.saving') : t('profileForm.save')}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  )
}
