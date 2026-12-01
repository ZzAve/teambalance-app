import type { TeamRef } from '@shared/api/teams'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@shared/ui/select'
import { useTranslation } from 'react-i18next'

interface TeamSwitcherViewProps {
  teams: TeamRef[]
  activeTeam: TeamRef | null
  onSelect: (slug: string) => void
}

export function TeamSwitcherView({ teams, activeTeam, onSelect }: TeamSwitcherViewProps) {
  const { t } = useTranslation()
  if (!activeTeam) return null

  if (teams.length < 2) {
    return (
      <div className="flex items-center gap-2 rounded-full bg-blue/8 px-3 py-1.5 text-caption font-semibold text-blue">
        <span className="h-1.5 w-1.5 rounded-full bg-green" />
        {activeTeam.name}
      </div>
    )
  }

  return (
    <Select
      value={activeTeam.id}
      onValueChange={(id) => {
        const team = teams.find((t) => t.id === id)
        if (team) onSelect(team.slug)
      }}
    >
      <SelectTrigger
        aria-label={t('header.switchTeam', { team: activeTeam.name })}
        className="h-auto w-auto gap-2 rounded-full border-0 bg-blue/8 px-3 py-1.5 text-caption font-semibold text-blue transition-colors hover:bg-blue/15"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-green" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {teams.map((team) => (
          <SelectItem key={team.id} value={team.id}>
            {team.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
