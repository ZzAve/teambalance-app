import { authMeQueryOptions } from './auth'
import { LOGIN_PATH } from './auth-redirect'
import { browserSessionStorage, markSkipPasskeyAutoStart } from './last-sign-in-method'
import { queryClient } from './query-client'

export function clearSession() {
  markSkipPasskeyAutoStart(browserSessionStorage())
  queryClient.setQueryData(authMeQueryOptions.queryKey, null)
  window.location.assign(LOGIN_PATH)
}

export function hasClearableSession(): boolean {
  return queryClient.getQueryData(authMeQueryOptions.queryKey) !== null
}
