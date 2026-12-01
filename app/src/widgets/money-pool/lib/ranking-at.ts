import type { Payment } from '@shared/api/money-pool'
import { isAttributedTopUp } from '@entities/payment/lib/payment-attribution'
import { periodPayments, rankTotals, type Topper, type TopperPeriod } from './toppers'

export interface PlaybackFrame {
  date: string
  ranking: Topper[]
}

export function playbackFrames(payments: Payment[], period: TopperPeriod, today: string, nameOf: (memberId: string) => string, memberIds: readonly string[] = []): PlaybackFrame[] {
  const attributed = periodPayments(payments, period, today)
    .filter(isAttributedTopUp)
    .reverse() // the API sends newest first
  const totals = new Map<string, number>()
  const frames: PlaybackFrame[] = []
  attributed.forEach((p, i) => {
    totals.set(p.memberId, (totals.get(p.memberId) ?? 0) + p.amount)
    if (attributed[i + 1]?.date !== p.date) frames.push({ date: p.date, ranking: rankTotals(totals, nameOf, memberIds) })
  })
  return frames
}

export function playbackSteps(frameCount: number, reducedMotion: boolean): number[] {
  const all = Array.from({ length: frameCount }, (_, i) => i)
  if (!reducedMotion || frameCount <= 3) return all
  return [0, Math.floor((frameCount - 1) / 2), frameCount - 1]
}
