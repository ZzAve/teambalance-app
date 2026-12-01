import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from './api-error'
import { api } from './wirespec-client'
import type { PositionKind } from './generated/model/PositionKind'

export type { Position } from './generated/model/Position'
export type { PositionKind } from './generated/model/PositionKind'
export type { PositionUsage } from './generated/model/PositionUsage'

export class PositionError extends ApiError {
  declare readonly code: 'POSITION_LABEL_TAKEN' | 'FORBIDDEN' | 'NOT_FOUND'
  constructor(code: PositionError['code'], message: string, status: number) {
    super(status, code, message)
    this.name = 'PositionError'
  }
}

export function usePositions(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['positions'],
    queryFn: async () => {
      const res = await api.listPositions()
      return res.body?.positions ?? []
    },
    enabled: options?.enabled,
  })
}

export function usePositionUsage(id: string | null) {
  return useQuery({
    queryKey: ['positions', id, 'usage'],
    queryFn: async () => {
      const res = await api.getPositionUsage({ id: id as string })
      return res.body ?? undefined
    },
    enabled: id !== null,
  })
}

export function useCreatePosition() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ label }: { label: string }) => {
      const res = await api.createPosition({ body: { label } })
      if (res.status === 409) throw new PositionError('POSITION_LABEL_TAKEN', 'That position already exists.', res.status)
      if (res.status === 403) throw new PositionError('FORBIDDEN', 'You are not allowed to make this change.', res.status)
      return res.body
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['positions'] }),
  })
}

export function useRenamePosition() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, label }: { id: string; label: string }) => {
      const res = await api.renamePosition({ id, body: { label } })
      if (res.status === 409) throw new PositionError('POSITION_LABEL_TAKEN', 'That position already exists.', res.status)
      if (res.status === 403) throw new PositionError('FORBIDDEN', 'You are not allowed to make this change.', res.status)
      if (res.status === 404) throw new PositionError('NOT_FOUND', 'Position not found.', res.status)
      return res.body
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['positions'] })
      queryClient.invalidateQueries({ queryKey: ['substitutes'] })
    },
  })
}

export function useSetPositionKind() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, kind }: { id: string; kind: PositionKind }) => {
      const res = await api.setPositionKind({ id, body: { kind } })
      if (res.status === 403) throw new PositionError('FORBIDDEN', 'You are not allowed to make this change.', res.status)
      if (res.status === 404) throw new PositionError('NOT_FOUND', 'Position not found.', res.status)
      return res.body
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['positions'] })
      queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

export function useDeletePosition() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const res = await api.deletePosition({ id })
      if (res.status === 403) throw new PositionError('FORBIDDEN', 'You are not allowed to remove this position.', res.status)
      if (res.status === 404) throw new PositionError('NOT_FOUND', 'Position not found.', res.status)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['positions'] })
      queryClient.invalidateQueries({ queryKey: ['members'] })
      queryClient.invalidateQueries({ queryKey: ['substitutes'] })
    },
  })
}
