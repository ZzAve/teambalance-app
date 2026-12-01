import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { PlatformTeams } from '@features/act-as/ui/PlatformTeams'
import { CreateMemberlessTeam } from '@features/create-memberless-team/ui/CreateMemberlessTeam'

export const Route = createFileRoute('/admin/teams')({
  component: PlatformTeamsPage,
})

function PlatformTeamsPage() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-8">
      <CreateMemberlessTeam />
      <PlatformTeams />
      <Link to="/admin/creation-codes" className="text-small font-semibold text-blue hover:underline">
        {t('account.creationCodes')}
      </Link>
    </div>
  )
}
