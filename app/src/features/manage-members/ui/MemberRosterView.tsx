import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import type { Member } from '@shared/api/members'
import { MemberFace } from '@entities/member/ui/MemberFace'
import { LoadingRows } from '@shared/ui/LoadingRows'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { sortByShirtNumber } from '../lib/roster'
import { SectionHeading } from '@shared/ui/SectionHeading'

interface MemberRosterViewProps {
  members?: Member[]
  isLoading?: boolean
  isError?: boolean
  onRetry: () => void
}

export function MemberRosterView({ members = [], isLoading, isError, onRetry }: MemberRosterViewProps) {
  const { t } = useTranslation()
  const routes = useTeamRoutes()

  return (
    <div>
      <SectionHeading>{t('members.heading')}</SectionHeading>

      {isLoading && <LoadingRows shape="faces" count={8} />}
      {isError && <QueryErrorState title={t('members.loadFailed')} onRetry={onRetry} />}

      {!isLoading && !isError && (
        // A team with no members is the state a memberless team sits in until its first Admin
        // accepts the handover link (ADR-0024 §5).
        members.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-6 text-center text-small text-muted-foreground">
            {t('members.empty')}
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4">
            {sortByShirtNumber(members).map((member) => (
              <li key={member.userId}>
                <Link
                  to={routes.member(member.userId)}
                  aria-label={member.displayName}
                  className="flex flex-col items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <MemberFace
                    userId={member.userId}
                    name={member.displayName}
                    shirtNumber={member.shirtNumber}
                    photoVersion={member.photoVersion}
                    size="md"
                  />
                  <span className="w-full truncate text-center text-caption font-medium">
                    {member.displayName.split(' ')[0]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  )
}
