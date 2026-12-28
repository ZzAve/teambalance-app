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
  /** For a form that does something other than save the reader's own profile. */
  labels?: { namePlaceholder: string; submit: string; submitting: string }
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
  labels,
}: EditProfileFormProps) {
  const [name, setName] = useState(currentName)
  const [positionId, setPositionId] = useState<string | null>(currentPositionId)
  const [shirtNumberText, setShirtNumberText] = useState(currentShirtNumber?.toString() ?? '')
  // Field errors wait for the first blur or submit, then follow every keystroke.
  const [touched, setTouched] = useState({ name: false, position: false, shirt: false })
  // A server refusal stays until the user edits the field it is about. React Query clears the error
  // on the next submit, so a repeat refusal shows again.
  const [dismissedCode, setDismissedCode] = useState<string>()
  const [lastCode, setLastCode] = useState(errorCode)
  if (errorCode !== lastCode) {
    setLastCode(errorCode)
    setDismissedCode(undefined)
  }
  const serverError = errorCode === dismissedCode ? undefined : errorCode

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
  const showNameError = (touched.name && !!nameError) || serverError === 'NAME_TAKEN'
  const showPositionError = touched.position && !!positionError
  const showShirtError = (touched.shirt && !!shirtNumber.error) || serverError === 'NUMBER_TAKEN'

  // A refusal from the server lands on its field, so the user is already where the fix goes.
  useEffect(() => {
    if (errorCode === 'NAME_TAKEN') nameInput.current?.focus()
    if (errorCode === 'NUMBER_TAKEN') shirtInput.current?.focus()
  }, [errorCode])

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (validationError) {
      setTouched({ name: true, position: true, shirt: true })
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
            if (serverError === 'NAME_TAKEN') setDismissedCode(serverError)
          }}
          onBlur={() => setTouched((was) => ({ ...was, name: true }))}
          aria-invalid={showNameError || undefined}
          aria-describedby={showNameError ? nameErrorId : undefined}
          placeholder={labels?.namePlaceholder ?? t('profileForm.namePlaceholder')}
        />
        {showNameError && (
          <p id={nameErrorId} className="mt-1 text-small text-red-ink">
            {touched.name && nameError ? nameError : t('profileForm.nameTaken')}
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
              setTouched((was) => ({ ...was, position: true }))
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
              if (serverError === 'NUMBER_TAKEN') setDismissedCode(serverError)
            }}
            onBlur={() => setTouched((was) => ({ ...was, shirt: true }))}
            aria-invalid={showShirtError || undefined}
            aria-describedby={showShirtError ? shirtErrorId : undefined}
            placeholder={t('profileForm.shirtNone')}
            className="w-24"
          />
          {showShirtError && (
            <p id={shirtErrorId} className="mt-1 text-small text-red-ink">
              {touched.shirt && shirtNumber.error ? shirtNumber.error : t('profileForm.numberTaken')}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={isSaving || !!validationError}>
          {isSaving ? (labels?.submitting ?? t('profileForm.saving')) : (labels?.submit ?? t('profileForm.save'))}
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
