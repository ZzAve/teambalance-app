import type { Payment } from '@shared/api/money-pool'
import { countsAsIncoming, isAttributedTopUp } from '@entities/payment/lib/payment-attribution'

export type TopperPeriod = 'season' | 'last30'

export interface Topper {
  memberId: string
  total: number
  rank: number
}

export function rankTotals(totals: Map<string, number>, nameOf: (memberId: string) => string, memberIds: readonly string[] = []): Topper[] {
  const all = new Map(totals)
  for (const id of memberIds) if (!all.has(id)) all.set(id, 0)
  const sorted = [...all].sort(([ia, ta], [ib, tb]) => tb - ta || nameOf(ia).localeCompare(nameOf(ib)))
  const ranked: Topper[] = []
  sorted.forEach(([memberId, total], i) => {
    const previous = ranked[i - 1]
    ranked.push({ memberId, total, rank: previous?.total === total ? previous.rank : i + 1 })
  })
  return ranked
}

function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
}

export function periodPayments(payments: Payment[], period: TopperPeriod, today: string): Payment[] {
  if (period === 'season') return payments
  const from = daysBefore(today, 30)
  return payments.filter((p) => p.date >= from)
}

export function toppedUpTotal(payments: Payment[]): number {
  return payments.reduce((sum, p) => (isAttributedTopUp(p) ? sum + p.amount : sum), 0)
}

export function toppers(payments: Payment[], period: TopperPeriod, today: string, nameOf: (memberId: string) => string, memberIds: readonly string[] = []) {
  const totals = new Map<string, number>()
  let incoming = 0
  for (const p of periodPayments(payments, period, today)) {
    if (!countsAsIncoming(p)) continue
    incoming += p.amount
    if (p.memberId) totals.set(p.memberId, (totals.get(p.memberId) ?? 0) + p.amount)
  }
  const toppedUp = [...totals.values()].reduce((a, b) => a + b, 0)
  return { ranking: rankTotals(totals, nameOf, memberIds), toppedUp, unmatched: incoming - toppedUp }
}

export function splitPodium(ranking: Topper[]): { podium: Topper[]; rest: Topper[] } {
  const tiedBeyondThird = ranking[3] && ranking[3].total > 0 ? ranking[3].rank : undefined
  const podium = ranking.slice(0, 3).filter((r) => r.total > 0 && r.rank !== tiedBeyondThird)
  return { podium, rest: ranking.slice(podium.length) }
}
