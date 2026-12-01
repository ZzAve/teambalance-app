import { test as setup } from '@playwright/test'
import { authenticateViaApi, STORAGE_STATE, STORAGE_STATE_LOGOUT } from './helpers'

setup('authenticate as the seeded e2e user', async ({ request }) => {
  await authenticateViaApi(request)
  await request.storageState({ path: STORAGE_STATE })
})

setup('mint a disposable session for the logout spec', async ({ request }) => {
  await authenticateViaApi(request)
  await request.storageState({ path: STORAGE_STATE_LOGOUT })
})
