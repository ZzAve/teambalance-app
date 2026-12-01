import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@shared/ui/button'

interface QueryErrorStateProps {
  title: string
  description?: string
  onRetry: () => void
  retryLabel?: string
  /** Extra actions rendered beside Retry — e.g. a Back link. */
  children?: ReactNode
}

export function QueryErrorState({
  title,
  description,
  onRetry,
  retryLabel,
  children,
}: QueryErrorStateProps) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="mt-10 flex flex-col items-center gap-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red/10 text-red">
        <AlertTriangle size={22} />
      </div>
      <div>
        <p className="font-display text-lead font-semibold">{title}</p>
        {description && <p className="mt-1 text-small text-muted-foreground">{description}</p>}
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={onRetry}>{retryLabel ?? t('shell.retry')}</Button>
        {children}
      </div>
    </div>
  )
}
