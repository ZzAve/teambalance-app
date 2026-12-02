import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiErrorOf } from './api-error'
import { api } from './wirespec-client'

export type { Season } from './generated/model/Season'

// A season bound is an ISO date string ("2026-09-01") or undefined (unbounded on that side).
export interface SeasonInput {
  start?: string
  end?: string
}

export function useSeason() {
  return useQuery({
    queryKey: ['season'],
    queryFn: async () => {
      const res = await api.getSeason()
      return res.body
    },
  })
}

export function useSetSeason() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ start, end }: SeasonInput) => {
      const res = await api.setSeason({ body: { start: start || undefined, end: end || undefined } })
      if (res.status === 403) throw apiErrorOf(res, 'You are not allowed to change the season.')
      return res.body
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['season'] }),
  })
}
