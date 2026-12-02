import type { FeedMatch } from '@shared/api/match-feed'

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function isHome(match: FeedMatch, teamName: string): boolean {
  return sameName(match.homeTeam, teamName)
}

export function opponentOf(match: FeedMatch, teamName: string): string {
  return isHome(match, teamName) ? match.awayTeam : match.homeTeam
}

const SEEDED_MATCH_TYPE_ID = 'c0000000-0000-0000-0000-000000000002'

export function matchEventTypeId(types: { id: string; name: string; archived: boolean }[]): string | undefined {
  const active = types.filter((type) => !type.archived)
  return (
    active.find((type) => type.id === SEEDED_MATCH_TYPE_ID) ?? active.find((type) => /match|wedstrijd/i.test(type.name))
  )?.id
}

export function eventValuesFor(match: FeedMatch) {
  return {
    title: `${match.homeTeam} - ${match.awayTeam}`,
    startTime: match.startTime,
    location: match.address ?? match.venue,
    references: [{ title: 'Nevobo', url: match.link }],
  }
}
