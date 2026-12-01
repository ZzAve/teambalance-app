import { useCurrentUser } from '@shared/api/auth'
import { useBunqConnection } from '@shared/api/bunq-connection'
import { useMembers } from '@shared/api/members'
import { useSeason } from '@shared/api/season'
import { useMoneyPool } from '@shared/api/money-pool'
import { ClaimPayment } from '@features/claim-payment/ui/ClaimPayment'
import { EditExpense } from '@features/record-expense/ui/EditExpense'
import { RecordExpense } from '@features/record-expense/ui/RecordExpense'
import { claimVariant } from '@features/claim-payment/lib/claim-variant'
import { ReceiptButton } from '@features/attach-receipt/ui/ReceiptButton'
import { TopUp } from '@features/top-up/ui/TopUp'
import { paymentsFollowSeason } from '../lib/season-period'
import { MoneyPoolView } from './MoneyPoolView'

export function MoneyPool() {
  const { data, isLoading, isError } = useMoneyPool()
  const { data: season } = useSeason()
  const { data: members } = useMembers()
  const user = useCurrentUser()
  const isAdmin = user?.role === 'ADMIN'
  const { data: connection } = useBunqConnection(isAdmin && (data?.state === 'NotConnected' || data?.state === 'Rejected'))

  // The 'sv-SE' locale formats a local date as YYYY-MM-DD, the ISO form the season start uses.
  const today = new Date().toLocaleDateString('sv-SE')

  return (
    <MoneyPoolView
      state={data?.state}
      isLoading={isLoading}
      isError={isError}
      isAdmin={isAdmin}
      balance={data?.balance}
      payments={data?.payments}
      beerPrice={data?.beerPrice}
      beerCount={data?.beerCount}
      seasonSet={season && paymentsFollowSeason(season.start, today)}
      today={today}
      members={members}
      youId={user?.actAs ? undefined : user?.id}
      canTopUp={data?.canTopUp}
      connectAvailable={connection?.connectAvailable}
      accountPending={connection?.connected === true && !connection.accountPicked}
      topUp={user?.actAs ? null : <TopUp />}
      recordExpense={<RecordExpense today={today} />}
      editExpense={(expense) =>
        (isAdmin || (!user?.actAs && expense.memberId === user?.id)) && <EditExpense expense={expense} today={today} />
      }
      receipt={(expense) => (
        <ReceiptButton
          paymentId={expense.id}
          // The server writes no receipt as null, which the generated type calls undefined.
          receiptVersion={expense.receiptVersion ?? undefined}
          name={expense.name}
          amount={expense.amount}
        />
      )}
      claim={(payment) => {
        const variant = claimVariant(user, payment)
        return variant && <ClaimPayment payment={payment} variant={variant} />
      }}
    />
  )
}
