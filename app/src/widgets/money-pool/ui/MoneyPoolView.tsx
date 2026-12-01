import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { i18n } from '@shared/i18n/i18n'
import type { Member } from '@shared/api/members'
import type { MoneyPoolState, Payment } from '@shared/api/money-pool'
import { ConnectedMoneyPool } from './ConnectedMoneyPool'
import { MemberExpenses } from './MemberExpenses'
import { MoneyPoolNotice } from './MoneyPoolNotice'
import { NotConnectedMoneyPool } from './NotConnectedMoneyPool'

interface MoneyPoolViewProps {
  state: MoneyPoolState | undefined
  isLoading: boolean
  isError: boolean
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

function LoadError() {
  const { t } = useTranslation()
  return (
    <p role="alert" className="rounded-lg bg-card p-4 text-small text-red-ink">
      {t('money.loadFailed')}
    </p>
  )
}

export function MoneyPoolView({
  state,
  isLoading,
  isError,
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
  if (isLoading) return <p role="status" className="text-small text-muted-foreground">{t('account.loading')}</p>
  if (isError || state === undefined) return <LoadError />
  if (state === 'Off') {
    // The route redirects an Off team away, but a stale session can still land here.
    return <MoneyPoolNotice title={t('money.off')} />
  }

  if (state === 'Connected') {
    const linkHint = isAdmin && <p className="text-small text-muted-foreground">{t('money.linkHint')}</p>
    return balance === undefined ? <LoadError /> : (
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
