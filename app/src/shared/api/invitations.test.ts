import { MutationObserver } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiError } from './api-error'
import { acceptInvitationMutationOptions, claimPreviewQueryOptions } from './invitations'
import { queryClient } from './query-client'
import { api } from './wirespec-client'

vi.mock('./wirespec-client', () => ({ api: { acceptInvitation: vi.fn(), getClaimPreview: vi.fn() } }))

afterEach(() => {
  queryClient.clear()
  vi.mocked(api.acceptInvitation).mockReset()
  vi.mocked(api.getClaimPreview).mockReset()
})

it('resets the cache after an invitation is accepted', async () => {
  queryClient.setQueryData(['events'], [{ id: 'e1' }])
  vi.mocked(api.acceptInvitation).mockResolvedValue({ status: 200, body: { slug: 'second' } } as never)

  await new MutationObserver(queryClient, acceptInvitationMutationOptions).mutate('token')

  expect(queryClient.getQueryData(['events'])).toBeUndefined()
})

it('keeps the code of a refused claim, so the page can say the account already has a member', async () => {
  vi.mocked(api.acceptInvitation).mockResolvedValue({ status: 409, body: { code: 'ALREADY_MEMBER' } } as never)

  await expect(new MutationObserver(queryClient, acceptInvitationMutationOptions).mutate('token')).rejects.toMatchObject({
    code: 'ALREADY_MEMBER',
  })
})

const preview = () => queryClient.fetchQuery({ ...claimPreviewQueryOptions('token'), retry: false })

it('reads a token that is no claim link as no preview, also from an API without the endpoint (401)', async () => {
  vi.mocked(api.getClaimPreview).mockResolvedValueOnce({ status: 404 } as never)
  await expect(preview()).resolves.toBeNull()

  queryClient.clear()
  vi.mocked(api.getClaimPreview).mockRejectedValueOnce(new ApiError(401))
  await expect(preview()).resolves.toBeNull()
})

it('reads a throttled preview as unknown, not as a team link', async () => {
  vi.mocked(api.getClaimPreview).mockRejectedValueOnce(new ApiError(429))
  await expect(preview()).resolves.toBe('throttled')
})

it('resets the cache after a claim refused for a member the account already has, which switched team', async () => {
  queryClient.setQueryData(['events'], [{ id: 'e1' }])
  vi.mocked(api.acceptInvitation).mockResolvedValue({ status: 409, body: { code: 'ALREADY_MEMBER' } } as never)

  await new MutationObserver(queryClient, acceptInvitationMutationOptions).mutate('token').catch(() => {})

  expect(queryClient.getQueryData(['events'])).toBeUndefined()
})

it('fails the preview on any other answer', async () => {
  vi.mocked(api.getClaimPreview).mockRejectedValueOnce(new ApiError(500))
  await expect(preview()).rejects.toMatchObject({ status: 500 })
})
