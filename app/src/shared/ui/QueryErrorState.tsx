import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle } from 'lucide-react'
import { cn } from '@shared/lib/utils'
import { Button } from '@shared/ui/button'

interface QueryErrorStateProps {
  title: string
  description?: string
  onRetry: () => void
  retryLabel?: string
  /**
   * A compact row in place of the data, for a section inside a page (a settings card, a sheet).
   * The default is the centred state that stands in for a whole page or list.
   */
  inline?: boolean
  className?: string
  /** Extra actions rendered beside Retry — e.g. a Back link. */
  children?: ReactNode
}

/** A load failure, with its retry, where the data would have been — distinct from an empty state. */
export function QueryErrorState({
  title,
  description,
  onRetry,
  retryLabel,
  inline = false,
  className,
  children,
}: QueryErrorStateProps) {
  const { t } = useTranslation()
  const retry = (
    <Button type="button" variant={inline ? 'outline' : 'default'} size={inline ? 'sm' : 'default'} onClick={onRetry}>
      {retryLabel ?? t('shell.retry')}
    </Button>
  )
  if (inline) {
    return (
      <div
        role="alert"
        className={cn('mt-4 flex items-center justify-between gap-3 rounded-lg bg-red/10 px-3 py-2', className)}
      >
        <div className="min-w-0">
          <p className="text-small font-medium text-red-ink">{title}</p>
          {description && <p className="text-small text-muted-foreground">{description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {retry}
          {children}
        </div>
      </div>
    )
  }
  return (
    <div role="alert" className={cn('mt-10 flex flex-col items-center gap-4 text-center', className)}>
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red/10 text-red-ink">
        <AlertTriangle size={22} />
      </div>
      <div>
        <p className="text-lead font-semibold leading-tight">{title}</p>
        {description && <p className="mt-1 text-small text-muted-foreground">{description}</p>}
      </div>
      <div className="flex items-center gap-2">
        {retry}
        {children}
      </div>
    </div>
  )
}
