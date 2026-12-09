import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { CalendarRange, Settings, UserPlus } from 'lucide-react'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { CARD, NavRow, NavRowContent, ROW_INTERACTIVE } from '@shared/ui/settings-list'
import { PageHeader } from '@widgets/page-header/ui/PageHeader'

interface TeamPageViewProps {
  /** Only admins get the "Invite people" and "Team settings" rows. */
  isAdmin: boolean
  /**
   * Wraps the "Invite people" row in whatever opens the invite link: the live dialog in the route,
   * a spy in a story. Called with the row as the trigger.
   */
  invite?: (trigger: ReactNode) => ReactNode
  /** The Team's Roster — the live container in the route, the prop-only View in a story. */
  roster: ReactNode
  /** The Team's Substitutes (ADR-0033) as faces under the Roster: they are not Members. */
  substitutes: ReactNode
  /** The Bulletin Board (ADR-0050), above the roster. */
  bulletin?: ReactNode
}

export function TeamPageView({ isAdmin, invite, roster, substitutes, bulletin }: TeamPageViewProps) {
  const { t } = useTranslation()
  const routes = useTeamRoutes()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('nav.team')} />
      {bulletin}
      {isAdmin && invite && (
        <div className={CARD}>
          {invite(
            <button type="button" className={ROW_INTERACTIVE}>
              <NavRowContent icon={<UserPlus size={18} strokeWidth={1.9} />} title={t('teamPage.invite')} hint={t('teamPage.inviteHint')} />
            </button>,
          )}
        </div>
      )}
      {roster}
      {substitutes}
      {/* The side nav links the Season from `lg`; on a phone this row is its only way in. */}
      <div className={`${CARD} lg:hidden`}>
        <NavRow
          to={routes.season}
          icon={<CalendarRange size={18} strokeWidth={1.9} />}
          title={t('season.title')}
          hint={t('teamPage.seasonHint')}
        />
      </div>
      {isAdmin && (
        <div className={CARD}>
          <NavRow
            to={routes.teamSettings}
            icon={<Settings size={18} strokeWidth={1.9} />}
            title={t('teamPage.settings')}
            hint={t('teamPage.settingsHint')}
          />
        </div>
      )}
    </div>
  )
}
