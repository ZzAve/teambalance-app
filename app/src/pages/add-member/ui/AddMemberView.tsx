import { useTranslation } from 'react-i18next'
import type { Position } from '@shared/api/positions'
import { PageHeader } from '@widgets/page-header/ui/PageHeader'
import { EditProfileForm } from '@features/edit-profile/ui/EditProfileForm'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { FormError } from '@shared/ui/FormError'
import { LoadingRows } from '@shared/ui/LoadingRows'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { CARD } from '@shared/ui/settings-list'

interface AddMemberViewProps {
  positions: Position[]
  /** The positions are loading or failed to load. No form then: it would save a Member without a position. */
  isLoading?: boolean
  isError?: boolean
  onRetry: () => void
  isSaving: boolean
  /** NAME_TAKEN or NUMBER_TAKEN land on their field. */
  errorCode?: string
  /** A failed save the form has no field for, shown above it. */
  errorMessage?: string
  onSubmit: (name: string, positionId: string | null, shirtNumber: number | null) => void
  onCancel: () => void
}

export function AddMemberView({
  positions,
  isLoading,
  isError,
  onRetry,
  isSaving,
  errorCode,
  errorMessage,
  onSubmit,
  onCancel,
}: AddMemberViewProps) {
  const { t } = useTranslation()
  const routes = useTeamRoutes()

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('addMember.title')} backTo={routes.team} backLabel={t('memberDetail.back')} />
      {isLoading && <LoadingRows count={3} className="mt-0" />}
      {isError && <QueryErrorState className="mt-0" title={t('positions.loadFailed')} onRetry={onRetry} />}
      {!isLoading && !isError && (
        <div className={`${CARD} flex flex-col gap-4 p-4`}>
          {errorMessage && <FormError>{errorMessage}</FormError>}
          <EditProfileForm
            currentName=""
            positions={positions}
            currentPositionId={null}
            withShirtNumber
            isSaving={isSaving}
            errorCode={errorCode}
            onSubmit={onSubmit}
            onCancel={onCancel}
            labels={{
              namePlaceholder: t('addMember.namePlaceholder'),
              submit: t('addMember.submit'),
              submitting: t('addMember.submitting'),
            }}
          />
        </div>
      )}
    </div>
  )
}
