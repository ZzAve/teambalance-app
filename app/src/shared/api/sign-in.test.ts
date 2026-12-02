import { afterEach, expect, it } from 'vitest'
import { browserPreferenceStorage } from '@shared/preferences/preferences'
import { readLastSignInMethod } from './last-sign-in-method'
import { queryClient } from './query-client'
import { currentTenantGeneration } from './session-cache'
import { startSignedInSession } from './sign-in'

afterEach(() => {
  queryClient.clear()
  localStorage.clear()
})

// Passkey, demo and magic-link sign-in all go through this, so the previous user's cached reads never
// show for the next one.
it('drops every cached read and records the sign-in method', async () => {
  queryClient.setQueryData(['events'], 'previous user')
  const generation = currentTenantGeneration()

  await startSignedInSession('passkey')

  expect(queryClient.getQueryData(['events'])).toBeUndefined()
  expect(currentTenantGeneration()).toBe(generation + 1)
  expect(readLastSignInMethod(browserPreferenceStorage())).toBe('passkey')
})

it('leaves the last sign-in method alone for a demo guest', async () => {
  queryClient.setQueryData(['events'], 'previous user')

  await startSignedInSession()

  expect(queryClient.getQueryData(['events'])).toBeUndefined()
  expect(readLastSignInMethod(browserPreferenceStorage())).toBeNull()
})
