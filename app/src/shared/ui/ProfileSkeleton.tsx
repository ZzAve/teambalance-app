import { useTranslation } from 'react-i18next'
import { Skeleton } from '@shared/ui/skeleton'
import { CARD, ROW } from '@shared/ui/settings-list'

/**
 * The loading state of a member or substitute page, shaped like the loaded page — face, name,
 * position, then the settings card — so nothing jumps when the data lands.
 */
export function ProfileSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">{t('account.loading')}</span>
      <div className="flex flex-col items-center gap-2">
        <Skeleton className="size-28 rounded-full" />
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className={`${CARD} divide-y divide-border`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={ROW}>
            <Skeleton className="size-4 shrink-0 rounded" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  )
}
