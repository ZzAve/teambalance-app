import { queryOptions, useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { applyUserLanguage } from '@shared/i18n/language'
import { apiErrorOf } from './api-error'
import { api } from './wirespec-client'
import type { AuthenticatedUser } from './generated/model/AuthenticatedUser'
import { i18n } from '@shared/i18n/i18n'

export type { AuthenticatedUser } from './generated/model/AuthenticatedUser'

/** Rejection reason for a magic-link request whose Invite Link is no longer live. */
export const INVITE_UNAVAILABLE = 'invite-unavailable'

export function useRequestMagicLink() {
  return useMutation({
    mutationFn: async ({ email, inviteToken }: { email: string; inviteToken?: string }) => {
      const language = i18n.language === 'nl' ? 'NL' : 'EN'
      const res = await api.requestMagicLink({ body: { email, inviteToken, language } })
      if (res.status === 404) throw apiErrorOf(res, INVITE_UNAVAILABLE)
    },
  })
}

export function useVerifyMagicLink() {
  return useMutation({
    mutationFn: async (token: string) => {
      const res = await api.verifyMagicLink({ body: { token } })
      if (res.status === 401) throw apiErrorOf(res, 'Invalid or expired link')
      return res.body
    },
  })
}

/**
 * Ends the server session. Rejects unless the server confirms it (204): callers clear the client
 * session on success, and a refused logout (a CSRF 403, a 5xx) leaves the server session valid.
 */
export async function logOut() {
  const res = await api.logout()
  if (res.status !== 204) throw apiErrorOf(res, `Logout failed with status ${res.status}`)
}

export function useLogout() {
  return useMutation({
    mutationFn: logOut,
    onError: () => toast.error(i18n.t('errors.logoutFailed')),
  })
}

export const authMeQueryOptions = queryOptions({
  queryKey: ['auth', 'me'],
  queryFn: async () => {
    const res = await api.getAuthMe()
    if (res.status === 401) return null
    const user = res.body as AuthenticatedUser | undefined
    if (!user || typeof user !== 'object' || !Array.isArray(user.teams)) {
      throw new Error(`Unconfirmed session: /me returned status ${res.status} without a usable body`)
    }
    applyUserLanguage(user.language)
    return user
  },
})

export function useAuthMe() {
  return useQuery(authMeQueryOptions)
}

export function useCurrentUser() {
  const { data } = useAuthMe()
  return data ?? null
}
