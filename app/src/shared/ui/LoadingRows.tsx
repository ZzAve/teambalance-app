import { useTranslation } from 'react-i18next'
import { cn } from '@shared/lib/utils'
import { Skeleton } from '@shared/ui/skeleton'

interface LoadingRowsProps {
  /** What is loading, read out by screen readers. Defaults to "Loading…". */
  label?: string
  /** `rows`: a card of list rows. `faces`: a roster grid of avatars with a first name under each. */
  shape?: 'rows' | 'faces'
  count?: number
  className?: string
}

/** The loading state shaped like the list it stands in for, so the page does not jump when data lands. */
export function LoadingRows({ label, shape = 'rows', count = 3, className }: LoadingRowsProps) {
  const { t } = useTranslation()
  const items = Array.from({ length: count }, (_, i) => i)
  return (
    <div role="status" aria-busy="true" className={cn('mt-4', className)}>
      <span className="sr-only">{label ?? t('account.loading')}</span>
      {shape === 'faces' ? (
        <div className="grid grid-cols-4 gap-x-2 gap-y-4">
          {items.map((i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <Skeleton className="size-16 rounded-full" />
              <Skeleton className="h-3 w-10" />
            </div>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card">
          {items.map((i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
