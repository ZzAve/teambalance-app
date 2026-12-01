export function paymentsFollowSeason(seasonStart: string | null | undefined, today: string): boolean {
  return !!seasonStart && seasonStart <= today
}
