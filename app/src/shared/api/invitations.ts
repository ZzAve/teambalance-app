import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiErrorOf } from './api-error'
import { api } from './wirespec-client'
import { resetCacheForNewTenant } from './session-cache'

export type { Invitation } from './generated/model/Invitation'
export type { AcceptedInvitation } from './generated/model/AcceptedInvitation'

const ACTIVE_INVITATION_KEY = ['invitations', 'active']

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
  onSuccess: resetCacheForNewTenant,
  mutationFn: async (token: string) => {
    const res = await api.acceptInvitation({ token })
    if (res.status === 404 || res.status === 401) throw apiErrorOf(res, 'invite link invalid or expired')
    if (res.status === 403) throw apiErrorOf(res, 'You cannot accept this invitation.')
    return res.body
  },
}

export function useAcceptInvitation() {
  return useMutation(acceptInvitationMutationOptions)
}
