import { useEffect, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { authMeQueryOptions, INVITE_UNAVAILABLE, useAuthMe, useRequestMagicLink } from '@shared/api/auth'
import { ApiError } from '@shared/api/api-error'
import { useAcceptInvitation, useClaimPreview } from '@shared/api/invitations'
import { teamRoutes } from '@shared/lib/team-routes'
import { DevMagicLink } from '@features/dev-magic-link/ui/DevMagicLink'
import { inviteState } from '@pages/invite/model/invite-state'
import { InvitePageView } from '@pages/invite/ui/InvitePageView'

export const Route = createFileRoute('/invite/$token')({
  component: InvitePage,
})

function InvitePage() {
  const { token } = Route.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // The root guard exempts /invite/*, so this route never goes through the beforeLoad session
  // probe — fetch it here instead. An already-authenticated visitor (re-clicking their own invite
  // link, or an existing member) accepts immediately rather than being asked to sign in again.
  const { data: user, isLoading: isLoadingSession } = useAuthMe()
  const preview = useClaimPreview(token)
  const requestMagicLink = useRequestMagicLink()
  const acceptInvitation = useAcceptInvitation()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<'invalid' | 'alreadyMember' | null>(null)
  const attempted = useRef(false)
  const { data: previewData } = preview
  const claim = typeof previewData === 'object' ? (previewData ?? undefined) : undefined

  // To the Team the link was for, which the server made active.
  const teamHref = teamRoutes(user?.activeTeam?.slug ?? null).events
  const goToTeam = async () => {
    const me = await queryClient.fetchQuery(authMeQueryOptions)
    await navigate({ to: teamRoutes(me?.activeTeam?.slug ?? null).events, replace: true })
  }

  const accept = () => {
    attempted.current = true
    acceptInvitation
      .mutateAsync(token)
      .then(goToTeam)
      .catch((error: unknown) =>
        setRefusal(error instanceof ApiError && error.code === 'ALREADY_MEMBER' ? 'alreadyMember' : 'invalid'),
      )
  }

  useEffect(() => {
    if (attempted.current || !user) return

    // Back in the tab that asked for the magic link: the sign-in has applied the invite by now, so accepting it
    // again would call a claim link invalid.
    if (sentTo && preview.data) {
      attempted.current = true
      void goToTeam()
      return
    }

    // Only a team link is accepted at once. A claim link waits for the button.
    if (preview.data === null) accept()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, token, preview.data])

  const state = inviteState({
    isLoadingSession,
    refusal,
    signedIn: !!user,
    sent: !!sentTo,
    accepting: !acceptInvitation.isIdle,
    preview: preview.data,
    isPreviewError: preview.isError,
  })

  return (
    <InvitePageView
      state={state}
      claim={claim}
      teamHref={teamHref}
      onConfirm={accept}
      email={sentTo ?? ''}
      isSending={requestMagicLink.isPending}
      sendFailed={requestMagicLink.isError}
      onRetry={() => void preview.refetch()}
      onSubmit={(email) =>
        // The invite rides along with the request, so the server remembers it against the magic-link
        // record and applies it on verification (#342). It used to be stashed in this browser's
        // localStorage, which never reached the browser that opened the email.
        requestMagicLink.mutate(
          { email, inviteToken: token },
          {
            onSuccess: () => setSentTo(email),
            // A dead link is refused before any email goes out, so say so here rather than letting them
            // wait for mail that will not come. Anything else — a dropped connection, a 500 — is
            // retryable and falls through to the form's try-again message instead.
            onError: (err) => {
              if (err.message === INVITE_UNAVAILABLE) setRefusal('invalid')
            },
          },
        )
      }
      sentExtra={import.meta.env.DEV && sentTo ? <DevMagicLink email={sentTo} /> : undefined}
    />
  )
}
