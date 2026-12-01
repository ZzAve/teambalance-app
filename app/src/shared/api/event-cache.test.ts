import { afterEach, expect, it } from 'vitest'
import { queryClient } from './query-client'
import { patchCachedEvents, rollBack } from './event-cache'
import { resetCacheForNewTenant } from './session-cache'

afterEach(() => queryClient.clear())

it('restores the snapshot when the write fails in the same team', async () => {
  queryClient.setQueryData(['events', 'e1'], { id: 'e1', title: 'A' })
  const context = await patchCachedEvents<{ id: string; title: string }>(queryClient, (e) => ({ ...e, title: 'patched' }))

  rollBack(queryClient, context)

  expect(queryClient.getQueryData(['events', 'e1'])).toEqual({ id: 'e1', title: 'A' })
})

it("does not write the previous team's snapshot into the keys after a team switch", async () => {
  // The keys carry no team, so team A's ['events', 'e1'] and team B's are the same entry.
  queryClient.setQueryData(['events', 'e1'], { id: 'e1', title: 'team A' })
  const context = await patchCachedEvents<{ id: string; title: string }>(queryClient, (e) => ({ ...e, title: 'patched' }))

  await resetCacheForNewTenant()
  queryClient.setQueryData(['events', 'e1'], { id: 'e1', title: 'team B' })
  rollBack(queryClient, context)

  expect(queryClient.getQueryData(['events', 'e1'])).toEqual({ id: 'e1', title: 'team B' })
})
