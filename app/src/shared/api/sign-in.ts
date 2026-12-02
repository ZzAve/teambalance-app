import { browserPreferenceStorage } from '@shared/preferences/preferences'
import { writeLastSignInMethod, type SignInMethod } from './last-sign-in-method'
import { resetCacheForNewTenant } from './session-cache'

/**
 * The step every sign-in (passkey, magic link, demo) takes once the session exists. A different user
 * may have used this tab before, so every cached read goes, /me included. A demo guest passes no
 * method: the device's last real sign-in stays what it was.
 */
export function startSignedInSession(method?: SignInMethod): Promise<void> {
  if (method) writeLastSignInMethod(browserPreferenceStorage(), method)
  return resetCacheForNewTenant()
}
