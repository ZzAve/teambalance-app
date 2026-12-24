import { queryOptions, useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from './wirespec-client'
import { ApiError } from './api-error'
import type { Role } from './generated/model/Role'
import { i18n } from '@shared/i18n/i18n'

export type { Member } from './generated/model/Member'
export type { Role } from './generated/model/Role'

export class MemberUpdateError extends ApiError {
  declare readonly code: 'NAME_TAKEN' | 'NUMBER_TAKEN' | 'FORBIDDEN' | 'NOT_FOUND' | 'LAST_ADMIN' | 'NO_ACCOUNT' | 'CANNOT_UNLINK_SELF'
  constructor(code: MemberUpdateError['code'], message: string, status: number) {
    super(status, code, message)
    this.name = 'MemberUpdateError'
  }
}

export const currentMemberQueryOptions = queryOptions({
  queryKey: ['members', 'me'],
  queryFn: async () => {
    const res = await api.getCurrentMember()
    return res.body ?? undefined
  },
})

// `enabled` lets a caller hold the fetch off when there is no tenant to resolve it against — the
// Account container passes `enabled: !!activeTeam`, because a teamless member-profile fetch 403s
// NO_TEAM_MEMBERSHIP, which the fetch handler turns into a forced logout (ADR-0027 consequences).
export function useCurrentMember(options?: { enabled?: boolean }) {
  return useQuery({ ...currentMemberQueryOptions, enabled: options?.enabled })
}

export function useMembers(enabled = true) {
  return useQuery({
    queryKey: ['members'],
    queryFn: async () => {
      const res = await api.listMembers()
      if (res.status === 403) throw new MemberUpdateError('FORBIDDEN', 'You are not allowed to view members.', res.status)
      return res.body.members
    },
    enabled,
  })
}

export function useAddMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      displayName,
      positionId,
      shirtNumber,
    }: {
      displayName: string
      positionId: string | null
      shirtNumber: number | null
    }) => {
      const res = await api.addMember({
        body: { displayName, positionId: positionId ?? undefined, shirtNumber: shirtNumber ?? undefined },
      })
      if (res.status === 409) {
        const code = (res.body as { code?: string } | undefined)?.code
        if (code === 'NUMBER_TAKEN') throw new MemberUpdateError('NUMBER_TAKEN', i18n.t('profileForm.numberTaken'), res.status)
        throw new MemberUpdateError('NAME_TAKEN', i18n.t('profileForm.nameTaken'), res.status)
      }
      if (res.status === 403) throw new MemberUpdateError('FORBIDDEN', i18n.t('errors.notAllowed'), res.status)
      if (res.status !== 201) throw new ApiError(res.status, 'ADD_MEMBER_FAILED', i18n.t('errors.saveFailed'))
      return res.body
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}

interface UpdateMemberInput {
  userId: string
  displayName: string
  role: Role
  /** The member's position, or null to leave them Unassigned. Callers pass the current value to
   *  preserve it on a name/role-only change. */
  positionId: string | null
  /** The member's Shirt Number, or null for none. Like positionId, pass the current value to keep it. */
  shirtNumber: number | null
}

export function updateMemberMutationOptions(queryClient: QueryClient) {
  return {
    mutationFn: async ({ userId, displayName, role, positionId, shirtNumber }: UpdateMemberInput) => {
      const res = await api.updateMember({
        userId,
        body: { displayName, role, positionId: positionId ?? undefined, shirtNumber: shirtNumber ?? undefined },
      })
      // A 409 is a name or Shirt Number collision, or the last-admin guard (demote). The contract
      // types the body as undefined, but the handler still sends a { code } discriminator we can
      // read at runtime to tell them apart.
      if (res.status === 409) {
        const code = (res.body as { code?: string } | undefined)?.code
        if (code === 'LAST_ADMIN') throw new MemberUpdateError('LAST_ADMIN', i18n.t('errors.member.lastAdmin'), res.status)
        if (code === 'NO_ACCOUNT') throw new MemberUpdateError('NO_ACCOUNT', i18n.t('errors.member.noAccount'), res.status)
        if (code === 'NUMBER_TAKEN') throw new MemberUpdateError('NUMBER_TAKEN', i18n.t('profileForm.numberTaken'), res.status)
        throw new MemberUpdateError('NAME_TAKEN', i18n.t('profileForm.nameTaken'), res.status)
      }
      if (res.status === 403) throw new MemberUpdateError('FORBIDDEN', i18n.t('errors.notAllowed'), res.status)
      if (res.status === 404) throw new MemberUpdateError('NOT_FOUND', i18n.t('errors.member.notFound'), res.status)
      return res.body
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  }
}

export function useUpdateMember() {
  return useMutation(updateMemberMutationOptions(useQueryClient()))
}

// The request carries a role, but the backend ignores it (onboarding never changes role); we send the
// member's current role to satisfy the contract.
export function useCompleteOnboarding() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      displayName,
      role,
      positionId,
      shirtNumber,
    }: {
      displayName: string
      role: Role
      positionId: string | null
      shirtNumber: number | null
    }) => {
      const res = await api.completeOnboarding({
        body: { displayName, role, positionId: positionId ?? undefined, shirtNumber: shirtNumber ?? undefined },
      })
      if (res.status === 409) {
        const code = (res.body as { code?: string } | undefined)?.code
        if (code === 'NUMBER_TAKEN') throw new MemberUpdateError('NUMBER_TAKEN', i18n.t('profileForm.numberTaken'), res.status)
        throw new MemberUpdateError('NAME_TAKEN', i18n.t('profileForm.nameTaken'), res.status)
      }
      return res.body ?? undefined
    },
    // Write the now-onboarded member straight into the cache before invalidating, so the root
    // onboarding gate reads the fresh state on the very next navigation (ensureQueryData returns
    // the cached value immediately, even while a background refetch runs) — otherwise it would see
    // the stale onboarded=false and bounce back to /get-started.
    onSuccess: (updated) => {
      queryClient.setQueryData(currentMemberQueryOptions.queryKey, updated)
      queryClient.invalidateQueries({ queryKey: ['members'] })
    },
  })
}

export function useRemoveMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId }: { userId: string }) => {
      const res = await api.removeMember({ userId })
      if (res.status === 409) throw new MemberUpdateError('LAST_ADMIN', i18n.t('errors.member.lastAdmin'), res.status)
      if (res.status === 403) throw new MemberUpdateError('FORBIDDEN', i18n.t('errors.member.removeNotAllowed'), res.status)
      if (res.status === 404) throw new MemberUpdateError('NOT_FOUND', i18n.t('errors.member.notFound'), res.status)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}

export function useUnlinkMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId }: { userId: string }) => {
      const res = await api.unlinkMember({ memberId: userId })
      if (res.status === 409) {
        const code = (res.body as { code?: string } | undefined)?.code
        if (code === 'CANNOT_UNLINK_SELF') throw new MemberUpdateError(code, i18n.t('errors.member.unlinkSelf'), res.status)
        if (code === 'NO_ACCOUNT') throw new MemberUpdateError(code, i18n.t('errors.member.nothingToUnlink'), res.status)
        throw new MemberUpdateError('LAST_ADMIN', i18n.t('errors.member.lastAdmin'), res.status)
      }
      if (res.status === 403) throw new MemberUpdateError('FORBIDDEN', i18n.t('errors.member.unlinkNotAllowed'), res.status)
      if (res.status === 404) throw new MemberUpdateError('NOT_FOUND', i18n.t('errors.member.notFound'), res.status)
    },
    // Also after a refusal: it means this Roster is out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}
