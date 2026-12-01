import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from './api-error'
import { api } from './wirespec-client'

export type { CreationCode } from './generated/model/CreationCode'

export class CreationCodeError extends ApiError {
  declare readonly code: 'FORBIDDEN' | 'CONSUMED' | 'NOT_FOUND'
  constructor(code: CreationCodeError['code'], message: string, status: number) {
    super(status, code, message)
    this.name = 'CreationCodeError'
  }
}

export function useCreationCodes() {
  return useQuery({
    queryKey: ['creation-codes'],
    queryFn: async () => {
      const res = await api.listCreationCodes()
      if (res.status === 403) throw new CreationCodeError('FORBIDDEN', 'You do not have access to creation codes.', res.status)
      return res.body?.codes ?? []
    },
  })
}

export function useCreateCreationCode() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ expiresAt }: { expiresAt?: string | null } = {}) => {
      const res = await api.createCreationCode({ body: { expiresAt: expiresAt ?? undefined } })
      if (res.status === 403) throw new CreationCodeError('FORBIDDEN', 'You do not have access to creation codes.', res.status)
      return res.body
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['creation-codes'] }),
  })
}

export function useRevokeCreationCode() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ code }: { code: string }) => {
      const res = await api.revokeCreationCode({ code })
      if (res.status === 409) throw new CreationCodeError('CONSUMED', 'That code was already used and cannot be revoked.', res.status)
      if (res.status === 403) throw new CreationCodeError('FORBIDDEN', 'You do not have access to creation codes.', res.status)
      if (res.status === 404) throw new CreationCodeError('NOT_FOUND', 'That code no longer exists.', res.status)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['creation-codes'] }),
  })
}
