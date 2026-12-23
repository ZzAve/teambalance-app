import { MutationObserver } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { updateMemberMutationOptions } from './members'
import { queryClient } from './query-client'
import { api } from './wirespec-client'

vi.mock('./wirespec-client', () => ({ api: { updateMember: vi.fn() } }))

afterEach(() => {
  queryClient.clear()
  vi.mocked(api.updateMember).mockReset()
})

it('says that a Member without an Account cannot be an admin, not that the name is taken', async () => {
  vi.mocked(api.updateMember).mockResolvedValue({ status: 409, body: { code: 'NO_ACCOUNT' } } as never)

  const save = new MutationObserver(queryClient, updateMemberMutationOptions(queryClient)).mutate({
    userId: 'u1',
    displayName: 'Sanne',
    role: 'ADMIN',
    positionId: null,
    shirtNumber: null,
  })

  await expect(save).rejects.toMatchObject({
    code: 'NO_ACCOUNT',
    message: "This member has no account, so they can't be an admin.",
  })
})
