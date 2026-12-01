import type { Payment } from '@shared/api/money-pool'
import { countsAsIncoming } from '@entities/payment/lib/payment-attribution'

export interface BalancePoint {
  date: string
  balance: number
}

export function balanceTimeline(balanceNow: number, payments: Payment[]): BalancePoint[] {
  const points: BalancePoint[] = []
  let balance = balanceNow
  const bankPayments = payments.filter((p) => !p.outOfPocket)
  for (const p of bankPayments) {
    points.push({ date: p.date, balance })
    balance -= p.direction === 'In' ? p.amount : -p.amount
  }
  const oldest = bankPayments.at(-1)
  if (oldest) points.push({ date: oldest.date, balance })
  return points.reverse()
}

export function potTotals(payments: Payment[]): { incoming: number; outgoing: number } {
  let incoming = 0
  let outgoing = 0
  for (const p of payments) {
    if (countsAsIncoming(p)) incoming += p.amount
    if (p.direction === 'Out') outgoing += p.amount
  }
  return { incoming, outgoing }
}
