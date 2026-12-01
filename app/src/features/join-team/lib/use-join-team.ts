import { useNavigate } from '@tanstack/react-router'
import { ApiError } from '@shared/api/api-error'
import { useAcceptInvitation } from '@shared/api/invitations'
import { useTranslation } from 'react-i18next'

export function useJoinTeam() {
  const navigate = useNavigate()
  const acceptInvitation = useAcceptInvitation()
  const { t } = useTranslation()

  const join = (token: string) => {
    acceptInvitation.mutate(token, {
      onSuccess: () => navigate({ to: '/' }),
    })
  }

  const errorMessage = acceptInvitation.isError
    ? acceptInvitation.error instanceof ApiError && [401, 404].includes(acceptInvitation.error.status)
      ? t('invite.join.invalidOrExpired')
      : t('invite.join.genericError')
    : null

  return { join, isPending: acceptInvitation.isPending, errorMessage }
}
