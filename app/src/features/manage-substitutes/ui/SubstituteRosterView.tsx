import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import type { Substitute } from '@shared/api/substitutes'
import { SubstituteFace } from '@entities/event/ui/SubstituteFace'
import { LoadingRows } from '@shared/ui/LoadingRows'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { SectionHeading } from '@shared/ui/SectionHeading'

interface SubstituteRosterViewProps {
  substitutes?: Substitute[]
  isLoading?: boolean
  isError?: boolean
  onRetry: () => void
}

export function SubstituteRosterView({ substitutes = [], isLoading, isError, onRetry }: SubstituteRosterViewProps) {
  const { t } = useTranslation()
  const routes = useTeamRoutes()

  return (
    <div>
      <SectionHeading>{t('manageSubstitutes.heading')}</SectionHeading>

      {isLoading && <LoadingRows shape="faces" count={4} />}
      {isError && <QueryErrorState title={t('manageSubstitutes.loadFailed')} onRetry={onRetry} />}

      {!isLoading && !isError && (
        substitutes.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-6 text-center text-small text-muted-foreground">
            {t('manageSubstitutes.empty')}
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4">
            {substitutes.map((substitute) => (
              <li key={substitute.id}>
                <Link
                  to={routes.substitute(substitute.id)}
                  aria-label={t('manageSubstitutes.faceLabel', { name: substitute.name })}
                  className="flex flex-col items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <SubstituteFace name={substitute.name} shirtNumber={substitute.shirtNumber} size="md" />
                  <span className="w-full truncate text-center text-caption font-medium">{substitute.name.split(' ')[0]}</span>
                  <span className="w-full truncate text-center text-caption text-muted-foreground">
                    {t('manageSubstitutes.substitute')}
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
