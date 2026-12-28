import { useTranslation } from 'react-i18next'
import type { AttendanceChange } from '@shared/api/attendances'
import { formatLocale } from '@shared/i18n/i18n'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { Skeleton } from '@shared/ui/skeleton'
import { historyEntryLabel } from '../lib/attendance-history'
import { ATTENDANCE_WORDS, type AttendanceState } from '../lib/attendance-words'

const DOT: Record<AttendanceState, string> = {
  ATTENDING: 'bg-green',
  MAYBE: 'bg-gold',
  ABSENT: 'bg-red',
  NOT_RESPONDED: 'bg-muted-foreground/40',
}

interface AttendanceHistoryViewProps {
  /** Newest first. */
  changes?: AttendanceChange[]
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  viewerId: string | null
}

export function AttendanceHistoryView({ changes, isLoading, isError, onRetry, viewerId }: AttendanceHistoryViewProps) {
  const { t, i18n } = useTranslation()

  if (isLoading)
    return (
      <div role="status" aria-label={t('history.loading')} className="mt-3 space-y-3">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-10 w-1/2" />
      </div>
    )
  // A failed refetch keeps the entries already on screen.
  if (isError && !changes)
    return <QueryErrorState inline className="mt-3" title={t('history.loadFailed')} onRetry={() => onRetry?.()} />
  if (!changes?.length) return <p className="mt-3 text-small text-muted-foreground">{t('history.empty')}</p>

  return (
    <ol className="ml-1.5 mt-3 border-l-2 border-border/60">
      {changes.map((change) => (
        <li key={change.changedAt} className="relative pb-4 pl-5 last:pb-0">
          <span aria-hidden className={`absolute -left-[7px] top-1 size-3 rounded-full ${DOT[change.state]}`} />
          <p className="text-small font-semibold">{ATTENDANCE_WORDS[change.state].word}</p>
          <p className="text-caption text-muted-foreground">
            {new Date(change.changedAt).toLocaleString(formatLocale(i18n.language), {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
            {' · '}
            {historyEntryLabel(change, viewerId)}
          </p>
        </li>
      ))}
    </ol>
  )
}
