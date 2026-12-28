import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ApiError } from '@shared/api/api-error'
import { claimPreviewQueryOptions, useAcceptInvitation } from '@shared/api/invitations'
import { useTranslation } from 'react-i18next'

/**
 * Thin wiring over useAcceptInvitation for /onboarding/join. Accepting sets the Active Team server
 * side (ADR-0023 §4), so `/` lands them in the Team they joined.
 *
 * useAcceptInvitation throws one ApiError (status 404, or 401) for invalid and expired alike — the accept
 * endpoint returns 404 for both deliberately, so there is no oracle.
 */
export function useJoinTeam() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const acceptInvitation = useAcceptInvitation()
  const { t } = useTranslation()

  const join = async (token: string) => {
    // A claim link is confirmed on its own page, which names the Member; so is one we could not tell apart.
    const preview = await queryClient.fetchQuery(claimPreviewQueryOptions(token)).catch(() => undefined)
    if (preview !== null) return navigate({ to: '/invite/$token', params: { token } })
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
