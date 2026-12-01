import { createFileRoute, redirect } from '@tanstack/react-router'
import { authMeQueryOptions } from '@shared/api/auth'
import { queryClient } from '@shared/api/query-client'
import { teamRoutes } from '@shared/lib/team-routes'
import { MoneyPageView } from '@pages/money/ui/MoneyPageView'
import { MoneyPool } from '@widgets/money-pool/ui/MoneyPool'

export const Route = createFileRoute('/t/$slug/money/')({
  beforeLoad: async ({ params }) => {
    const user = await queryClient.ensureQueryData(authMeQueryOptions).catch(() => null)
    if (user?.moneyPoolEnabled === false) throw redirect({ to: teamRoutes(params.slug).events })
  },
  component: MoneyPage,
})

function MoneyPage() {
  return <MoneyPageView pool={<MoneyPool />} />
}
