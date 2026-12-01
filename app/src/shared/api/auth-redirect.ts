import { IS_DEMO_BUILD } from '@shared/lib/demo-build'

/** Where a lapsed session goes: the demo build has no magic-link screen to land on, only the persona picker. */
export function loginPathFor(demo: boolean) {
  return demo ? '/demo' : '/login'
}

export const LOGIN_PATH = loginPathFor(IS_DEMO_BUILD)

/** Backend `code` (GlobalExceptionHandler) for a request that resolved to no tenant. */
export const NO_TEAM_MEMBERSHIP_CODE = 'NO_TEAM_MEMBERSHIP'

const TENANT_RESOLVING_PATHS = ['/select-team', '/onboarding', '/create-team', '/account', '/account/sign-in']

export function shouldRedirectToLogin(params: {
  status: number
  code: string | undefined
  currentPath: string
}): boolean {
  const { status, code, currentPath } = params
  const path = currentPath.replace(/\/$/, '') || '/'
  if (path === LOGIN_PATH) return false
  if (TENANT_RESOLVING_PATHS.includes(path)) return false
  return status === 403 && code === NO_TEAM_MEMBERSHIP_CODE
}

let redirecting = false

/** Full-page redirect to login (a session bounce, so a hard nav is fine). Guarded against loops. */
export function redirectToLogin() {
  if (redirecting || window.location.pathname === LOGIN_PATH) return
  redirecting = true
  window.location.assign(LOGIN_PATH)
}
