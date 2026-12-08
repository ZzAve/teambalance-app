import { useState } from 'react'
import type { Member } from '@shared/api/members'
import type { Position } from '@shared/api/positions'
import { EditProfileForm } from '@features/edit-profile/ui/EditProfileForm'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { Skeleton } from '@shared/ui/skeleton'
import { useTranslation } from 'react-i18next'

interface GetStartedViewProps {
  member?: Member
  positions: Position[]
  isLoading: boolean
  isError: boolean
  isSaving: boolean
  /** Backend error discriminator from onboarding (NAME_TAKEN, NUMBER_TAKEN), shown inline. */
  errorCode?: string
  /** The member has a Personal Photo, so the copy can be offered (ADR-0038). */
  hasPersonalPhoto: boolean
  onSubmit: (name: string, positionId: string | null, shirtNumber: number | null, usePersonalPhoto: boolean) => void
  /** Loads the member again after a failed load. */
  onRetry: () => void
}

export function GetStartedView({
  member,
  positions,
  isLoading,
  isError,
  isSaving,
  errorCode,
  hasPersonalPhoto,
  onSubmit,
  onRetry,
}: GetStartedViewProps) {
  const { t } = useTranslation()
  const [usePersonalPhoto, setUsePersonalPhoto] = useState(true)

  return (
    <div className="mx-auto mt-10 max-w-sm">
      {/* Joining the team was step 1; this profile is the last one before the team's events. */}
      <div className="mb-4">
        <p className="text-caption font-semibold text-muted-foreground">{t('getStarted.step', { step: 2, total: 2 })}</p>
        <div aria-hidden="true" className="mt-1.5 flex gap-1.5">
          <span className="h-1 flex-1 rounded-full bg-blue" />
          <span className="h-1 flex-1 rounded-full bg-blue" />
        </div>
      </div>
      <h1 className="font-display text-title font-bold">{t('getStarted.welcome')}</h1>
      <p className="mt-2 text-small text-muted-foreground">
        {t('getStarted.intro')}
      </p>

      {isLoading && (
        <div role="status" aria-label={t('account.loading')} className="mt-6 flex flex-col gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-11 w-full" />
            </div>
          ))}
          <Skeleton className="h-11 w-full" />
        </div>
      )}
      {isError && <QueryErrorState title={t('account.loadFailed')} onRetry={onRetry} />}

      {member && (
        <div className="mt-6 flex flex-col gap-4">
          {hasPersonalPhoto && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small">
              <input
                type="checkbox"
                className="size-4 accent-green"
                checked={usePersonalPhoto}
                onChange={(e) => setUsePersonalPhoto(e.target.checked)}
              />
              {t('getStarted.usePersonalPhoto')}
            </label>
          )}
          <EditProfileForm
            currentName={member.displayName}
            positions={positions}
            currentPositionId={member.position?.id ?? null}
            withShirtNumber
            currentShirtNumber={member.shirtNumber ?? null}
            isSaving={isSaving}
            errorCode={errorCode}
            onSubmit={(name, positionId, shirtNumber) =>
              onSubmit(name, positionId, shirtNumber, hasPersonalPhoto && usePersonalPhoto)
            }
          />
        </div>
      )}
    </div>
  )
}
