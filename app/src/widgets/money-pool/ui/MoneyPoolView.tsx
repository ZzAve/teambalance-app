import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { i18n } from '@shared/i18n/i18n'
import type { Member } from '@shared/api/members'
import type { MoneyPoolState, Payment } from '@shared/api/money-pool'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { LoadingRows } from '@shared/ui/LoadingRows'
import { Skeleton } from '@shared/ui/skeleton'
import { ConnectedMoneyPool } from './ConnectedMoneyPool'
import { MemberExpenses } from './MemberExpenses'
import { MoneyPoolNotice } from './MoneyPoolNotice'
import { NotConnectedMoneyPool } from './NotConnectedMoneyPool'

interface MoneyPoolViewProps {
  state: MoneyPoolState | undefined
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  isAdmin: boolean
  balance: number | undefined
  payments: Payment[] | undefined
  beerPrice?: number
  beerCount?: number
  canTopUp?: boolean
  topUp?: ReactNode
  recordExpense?: ReactNode
  editExpense?: (expense: Payment) => ReactNode
  receipt?: (expense: Payment) => ReactNode
  claim?: (payment: Payment) => ReactNode
  connectAvailable?: boolean
  accountPending?: boolean
  seasonSet?: boolean
  today: string
  members: Member[] | undefined
  youId?: string
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return <QueryErrorState title={t('money.loadFailed')} onRetry={onRetry} />
}

/** Shaped like the connected pool: the balance card, then the payment rows. */
function MoneyPoolSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className="space-y-2 rounded-lg bg-card p-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <LoadingRows className="mt-0" count={4} />
    </div>
  )
}

export function MoneyPoolView({
  state,
  isLoading,
  isError,
  onRetry,
  isAdmin,
  balance,
  payments,
  beerPrice,
  beerCount,
  canTopUp,
  topUp,
  recordExpense,
  editExpense,
  receipt,
  claim,
  connectAvailable,
  accountPending,
  seasonSet,
  today,
  members,
  youId,
}: MoneyPoolViewProps) {
  const { t } = useTranslation()
  if (isLoading) return <MoneyPoolSkeleton />
  if (isError || state === undefined) return <LoadError onRetry={onRetry} />
  if (state === 'Off') {
    // The route redirects an Off team away, but a stale session can still land here.
    return <MoneyPoolNotice title={t('money.off')} />
  }

  if (state === 'Connected') {
    const linkHint = isAdmin && <p className="text-small text-muted-foreground">{t('money.linkHint')}</p>
    return balance === undefined ? <LoadError onRetry={onRetry} /> : (
        <ConnectedMoneyPool
          balance={balance}
          payments={payments ?? []}
          beerPrice={beerPrice}
          beerCount={beerCount}
          topUp={canTopUp ? topUp : linkHint}
          recordExpense={recordExpense}
          editExpense={editExpense}
          receipt={receipt}
          claim={claim}
          seasonSet={seasonSet}
          today={today}
          members={members}
          youId={youId}
        />
      )
  }

  // Without a working Bunq connection the pool lists the out-of-pocket expenses alone, and offers no top-up (ADR-0048).
  const expenses = payments ?? []
  return (
    <div className="flex flex-col gap-6">
      {state === 'NotConnected' ? (
        isAdmin && <NotConnectedMoneyPool connectAvailable={connectAvailable} accountPending={accountPending} />
      ) : (
        <MoneyPoolNotice
          title={t('money.unavailable')}
          body={state === 'Rejected' ? rejectedBody(isAdmin, connectAvailable) : t('money.unreachable')}
        />
      )}
      {recordExpense && (
        <div className="flex flex-col gap-3">
          {recordExpense}
          {expenses.length === 0 && <p className="text-center text-small text-muted-foreground">{t('money.noExpenses')}</p>}
        </div>
      )}
      {expenses.length > 0 && (
        <MemberExpenses
          payments={expenses}
          bankPaymentsMissing={state !== 'NotConnected'}
          editExpense={editExpense}
          receipt={receipt}
          seasonSet={seasonSet}
          today={today}
          members={members}
          youId={youId}
        />
      )}
    </div>
  )
}

function rejectedBody(isAdmin: boolean, connectAvailable?: boolean) {
  if (!isAdmin) return i18n.t('money.rejected.member')
  return connectAvailable === false ? i18n.t('money.rejected.reconnect') : i18n.t('money.rejected.reconnectInSettings')
}
