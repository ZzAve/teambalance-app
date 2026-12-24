import { useClaimLink, useCreateClaimLink, useRevokeClaimLink } from '@shared/api/invitations'
import { useCopyToClipboard } from '@shared/lib/copy-to-clipboard'
import { ClaimLinkCardView } from './ClaimLinkCardView'

export function ClaimLinkCard({ memberId, name }: { memberId: string; name: string }) {
  const link = useClaimLink(memberId)
  // Two instances of one mutation, so the card knows which button is busy.
  const create = useCreateClaimLink(memberId)
  const remint = useCreateClaimLink(memberId)
  const revoke = useRevokeClaimLink(memberId)
  const { copiedKey, failedKey, share, reset } = useCopyToClipboard()
  const actions = [create, remint, revoke]
  const start = () => {
    reset()
    actions.forEach((action) => action.reset())
  }
  const shareLink = (token: string) => void share({ url: `${window.location.origin}/invite/${token}` })

  return (
    <ClaimLinkCardView
      name={name}
      isLoading={link.isPending}
      isError={link.isError && link.data === undefined}
      onRetry={() => void link.refetch()}
      expiresAt={link.data?.expiresAt ?? null}
      copied={copiedKey !== null}
      remade={remint.isSuccess}
      shareFailed={failedKey !== null}
      isSharing={create.isPending}
      isRemaking={remint.isPending}
      isRevoking={revoke.isPending}
      actionError={actions.some((action) => action.isError)}
      onShare={() => {
        start()
        // With a live link the share follows the tap directly, which some browsers require.
        if (link.data) shareLink(link.data.token)
        else create.mutate(undefined, { onSuccess: (invitation) => shareLink(invitation.token) })
      }}
      onRemint={() => {
        start()
        remint.mutate()
      }}
      onRevoke={() => {
        start()
        revoke.mutate()
      }}
    />
  )
}
