import { createFileRoute } from '@tanstack/react-router'
import { useAuthMe, useLogout } from '@shared/api/auth'
import { clearSession } from '@shared/api/clear-session'
import { accountSections, personKey } from '@features/account/lib/account-sections'
import { AccountView } from '@features/account/ui/AccountView'
import { PageHeader } from '@widgets/page-header/ui/PageHeader'
import { useTranslation } from 'react-i18next'

export const Route = createFileRoute('/account/')({
  component: AccountPage,
})

/**
 * Thin container: reads the session and wires logout. It fetches no member data, so no load or
 * error can stand between the caller and Log out. The rows are covered by AccountView's stories,
 * this seam by e2e.
 */
function AccountPage() {
  const { data: user } = useAuthMe()
  const logout = useLogout()
  const { t } = useTranslation()

  if (!user) return null

  return (
    <>
      <PageHeader title={t('account.title')} />
      <AccountView
        sections={accountSections(user)}
        userId={personKey(user)}
        displayName={user.displayName}
        email={user.email}
        personalPhotoVersion={user.personalPhotoVersion ?? null}
        activeTeamName={user.activeTeam?.name ?? null}
        activeTeamSlug={user.activeTeam?.slug ?? null}
        onLogout={() => logout.mutate(undefined, { onSuccess: () => clearSession() })}
      />
    </>
  )
}
