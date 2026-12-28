import type { ClaimPreview } from '@shared/api/invitations'

export type InviteState = 'loading' | 'loadError' | 'joining' | 'confirm' | 'form' | 'sent' | 'invalid' | 'alreadyMember'

/** What /invite/:token knows about its link: a claim, a team link (null), too many requests, or nothing yet. */
type Preview = ClaimPreview | 'throttled' | null | undefined

export function inviteState({
  isLoadingSession,
  refusal,
  signedIn,
  sent,
  accepting,
  preview,
  isPreviewError,
}: {
  isLoadingSession: boolean
  refusal: 'invalid' | 'alreadyMember' | null
  signedIn: boolean
  /** This tab asked for a magic link. */
  sent: boolean
  accepting: boolean
  preview: Preview
  isPreviewError: boolean
}): InviteState {
  if (isLoadingSession) return 'loading'
  if (refusal) return refusal
  if (!signedIn && sent) return 'sent'
  if (signedIn && (accepting || sent || preview === null)) return 'joining'
  if (preview === undefined) return isPreviewError ? 'loadError' : 'loading'
  if (!signedIn) return 'form'
  // Signed in, a claim link is never applied without a button, so a throttled preview cannot be passed over.
  return preview === 'throttled' ? 'loadError' : 'confirm'
}
