import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiErrorOf } from './api-error'
import { api } from './wirespec-client'
import { resetCacheForNewTenant } from './session-cache'

export type { Invitation } from './generated/model/Invitation'
export type { AcceptedInvitation } from './generated/model/AcceptedInvitation'
export type { ClaimPreview } from './generated/model/ClaimPreview'

const ACTIVE_INVITATION_KEY = ['invitations', 'active']

/**
 * The team's current invite link, or null if it has none (ADR-0025).
 *
 * This is what makes the link survive a page refresh: before it existed the dialog had only its own
 * in-memory state, so a reload lost the link with no way to read it back — and the dialog covered
 * that by minting a new one on open, quietly leaving another live link behind each time.
 *
 * Admin-only; `enabled` keeps it from firing for members who will only ever get a 403.
 */
export function useActiveInvitation({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: ACTIVE_INVITATION_KEY,
    enabled,
    queryFn: async () => {
      const res = await api.getActiveInvitation()
      if (res.status === 403) throw apiErrorOf(res, 'You are not allowed to manage the invite link.')
      return res.status === 200 ? res.body : null
    },
  })
}

function useInvitationMutation<T>(mutationFn: () => Promise<T>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ACTIVE_INVITATION_KEY }),
  })
}

/**
 * Mints the team's invite link — idempotent server-side, so calling it when a link already exists
 * returns that one rather than adding a second (ADR-0025).
 */
export function useCreateInvitation() {
  return useInvitationMutation(async () => {
    const res = await api.createInvitation()
    return res.body
  })
}

// The admin handover link is its own credential, tracked under its own key so its reads and mutations
// never cross-invalidate the shareable USER link above (ADR-0024 §5).
const ACTIVE_ADMIN_INVITATION_KEY = ['invitations', 'admin', 'active']

export function useActiveAdminInvitation({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: ACTIVE_ADMIN_INVITATION_KEY,
    enabled,
    queryFn: async () => {
      const res = await api.getActiveAdminInvitation()
      if (res.status === 403) throw apiErrorOf(res, 'You are not allowed to manage the invite link.')
      return res.status === 200 ? res.body : null
    },
  })
}

function useAdminInvitationMutation<T>(mutationFn: () => Promise<T>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ACTIVE_ADMIN_INVITATION_KEY }),
  })
}

/**
 * Mints the single-use, ADMIN-granting handover link (ADR-0024 §5) — how a memberless team gets its
 * first Admin. Idempotent server-side while unspent, so calling it again returns the same live link
 * rather than adding a second Admin credential. Distinct from {@link useCreateInvitation}, whose link
 * grants User and stays reusable; this one is spent on first accept.
 */
export function useCreateAdminInvitation() {
  return useAdminInvitationMutation(async () => {
    const res = await api.createAdminInvitation()
    if (res.status === 403) throw apiErrorOf(res, 'You are not allowed to manage the invite link.')
    return res.body
  })
}

/** Revoke-and-reissue the admin handover link (in case it leaked before it reached the right person). */
export function useRotateAdminInvitation() {
  return useAdminInvitationMutation(async () => {
    const res = await api.rotateAdminInvitation()
    if (res.status === 403) throw apiErrorOf(res, 'You are not allowed to manage the invite link.')
    return res.body
  })
}

/** Revoke the admin handover link without a replacement. */
export function useExpireAdminInvitations() {
  return useAdminInvitationMutation(async () => {
    await api.expireAdminInvitations()
  })
}

export function useRotateInvitation() {
  return useInvitationMutation(async () => {
    const res = await api.rotateInvitation()
    return res.body
  })
}

export function useExpireInvitations() {
  return useInvitationMutation(async () => {
    await api.expireInvitations()
  })
}

export const acceptInvitationMutationOptions = {
  // Accepting makes the joined Team Active (ADR-0023 §4), and so does a refused claim for a member the account has.
  onSuccess: resetCacheForNewTenant,
  onError: (error: Error) =>
    error instanceof ApiError && error.code === 'ALREADY_MEMBER' ? resetCacheForNewTenant() : undefined,
  mutationFn: async (token: string) => {
    const res = await api.acceptInvitation({ token })
    if (res.status === 404 || res.status === 401) throw apiErrorOf(res, 'invite link invalid or expired')
    if (res.status === 403) throw apiErrorOf(res, 'You cannot accept this invitation.')
    // A claim link, and this account already has a member in the team (`code: ALREADY_MEMBER`).
    if (res.status === 409) throw apiErrorOf(res, 'This account already has a member in the team.')
    return res.body
  },
}

export function useAcceptInvitation() {
  return useMutation(acceptInvitationMutationOptions)
}

/**
 * What a claim link shows before sign-in, null when the token is no live claim link, or 'throttled' when too many
 * requests came from this address to tell.
 */
export function claimPreviewQueryOptions(token: string) {
  return queryOptions({
    queryKey: ['invitations', 'claim-preview', token],
    staleTime: (query) => (query.state.data === 'throttled' ? 0 : Infinity),
    queryFn: async () => {
      try {
        const res = await api.getClaimPreview({ token })
        return res.status === 200 ? res.body : null
      } catch (error) {
        // An API from before the endpoint answers 401: a team invite must keep working against it.
        if (error instanceof ApiError && error.status === 401) return null
        if (error instanceof ApiError && error.status === 429) return 'throttled' as const
        throw error
      }
    },
  })
}

export function useClaimPreview(token: string) {
  return useQuery(claimPreviewQueryOptions(token))
}

const claimLinkKey = (memberId: string) => ['invitations', 'claim', memberId]

/** The Member's live claim link, or null. Admin-only. */
export function useClaimLink(memberId: string) {
  return useQuery({
    queryKey: claimLinkKey(memberId),
    queryFn: async () => {
      const res = await api.getClaimLink({ memberId })
      if (res.status === 204) return null
      if (res.status !== 200) throw apiErrorOf(res)
      return res.body
    },
  })
}

/** A new claim link for the Member; the live one stops working. */
export function useCreateClaimLink(memberId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await api.createClaimLink({ memberId })
      if (res.status !== 201) throw apiErrorOf(res)
      return res.body
    },
    onSuccess: (invitation) => queryClient.setQueryData(claimLinkKey(memberId), invitation),
    // Claimed or removed since the page loaded: read the Roster again.
    onError: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}

export function useRevokeClaimLink(memberId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await api.revokeClaimLink({ memberId })
      if (res.status !== 204) throw apiErrorOf(res)
    },
    onSuccess: () => queryClient.setQueryData(claimLinkKey(memberId), null),
  })
}
