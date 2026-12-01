import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiErrorOf } from './api-error'
import { authMeQueryOptions } from './auth'
import type { MoneyPoolSettings } from './generated/model/MoneyPoolSettings'
import { topUpUrlOf } from './top-up-link'
import { api } from './wirespec-client'

export type { MoneyPool } from './generated/model/MoneyPool'
export type { MoneyPoolState } from './generated/model/MoneyPoolState'
export type { MoneyPoolSettings } from './generated/model/MoneyPoolSettings'
export type { Payment } from './generated/model/Payment'

export function nullsToUndefined<T extends object>(body: T): T {
  return Object.fromEntries(Object.entries(body).map(([key, value]) => [key, value ?? undefined])) as T
}

const REFRESHING_REFETCH_MS = 3_000

export const moneyPoolQueryOptions = queryOptions({
  queryKey: ['money-pool'],
  queryFn: async () => {
    const res = await api.getMoneyPool()
    return nullsToUndefined(res.body)
  },
  refetchInterval: (query) => (query.state.data?.refreshing ? REFRESHING_REFETCH_MS : false),
})

export function useMoneyPool() {
  return useQuery(moneyPoolQueryOptions)
}

export const moneyPoolSettingsQueryOptions = queryOptions({
  queryKey: ['money-pool', 'settings'],
  queryFn: async () => {
    const res = await api.getMoneyPoolSettings()
    if (res.status === 403) throw apiErrorOf(res, 'You are not allowed to see the money pool settings.')
    return nullsToUndefined(res.body)
  },
})

export function useMoneyPoolSettings() {
  return useQuery(moneyPoolSettingsQueryOptions)
}

export function useSetMoneyPoolSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (settings: MoneyPoolSettings) => {
      const res = await api.putMoneyPoolSettings({ body: settings })
      if (res.status === 403) throw apiErrorOf(res, 'You are not allowed to change the money pool settings.')
      return res.body
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['money-pool'] }),
        queryClient.invalidateQueries({ queryKey: authMeQueryOptions.queryKey }),
      ]),
  })
}

// The bunq.me payment link for a top-up of `amount` whole euros (1–500). Needs no Bunq Connection;
// a TopUpUnavailableError means the pool is off or no link is set.
export async function fetchTopUpLink(amount: number): Promise<string> {
  return topUpUrlOf(await api.getTopUpLink({ amount }))
}
