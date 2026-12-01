import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Member } from '@shared/api/members'
import type { Payment } from '@shared/api/money-pool'
import { Button } from '@shared/ui/button'
import { formatEuro } from '@entities/payment/lib/format-euro'
import { formatPaymentWeekday } from '../lib/format'
import { MemberAvatar } from './MemberAvatar'

interface PaymentListViewProps {
  payments: Payment[]
  members: Member[] | undefined
  youId?: string
  receipt?: (expense: Payment) => ReactNode
  claim?: (payment: Payment) => ReactNode
  editExpense?: (expense: Payment) => ReactNode
}

const PAYMENTS_SHOWN = 15

export function PaymentListView({ payments, members, youId, receipt, claim, editExpense }: PaymentListViewProps) {
  const { t } = useTranslation()
  const [showAll, setShowAll] = useState(false)
  const memberById = useMemo(() => new Map((members ?? []).map((m) => [m.userId, m])), [members])
  const shown = showAll ? payments : payments.slice(0, PAYMENTS_SHOWN)

  return (
    <section aria-label={t('money.payments')}>
      <h3 className="font-display mb-2 text-body font-bold">{t('money.payments')}</h3>
      {payments.length === 0 ? (
        <p className="text-small text-muted-foreground">{t('money.noPayments')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg bg-card">
          {shown.map((payment) => (
            <PaymentRow key={payment.id} payment={payment} member={payment.memberId ? memberById.get(payment.memberId) : undefined} youId={youId} receipt={receipt} claim={claim} editExpense={editExpense} />
          ))}
        </ul>
      )}
      {payments.length > PAYMENTS_SHOWN && (
        <Button variant="ghost" size="sm" className="mt-2 w-full" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? t('money.showFewer') : t('money.showAll', { count: payments.length })}
        </Button>
      )}
    </section>
  )
}

function PaymentRow({
  payment,
  member,
  youId,
  receipt,
  claim,
  editExpense,
}: Pick<PaymentListViewProps, 'youId' | 'receipt' | 'claim' | 'editExpense'> & { payment: Payment; member: Member | undefined }) {
  const { t } = useTranslation()
  const isIncoming = payment.direction === 'In'
  const memberName = member && (member.userId === youId ? t('money.toppers.self', { name: member.displayName }) : member.displayName)
  const who = payment.outOfPocket
    ? memberName
      ? t('money.paidBy', { name: memberName })
      : t('money.paidOutOfPocket')
    : member?.displayName !== payment.name && memberName
  const amountLabel = payment.outOfPocket ? t('money.outOfPocket') : isIncoming ? t('money.incoming') : t('money.outgoing')
  return (
    // The row is focusable so focus can land on it after a claim removes its button.
    <li tabIndex={-1} className="flex items-center gap-3 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      {payment.memberId ? (
        <span aria-hidden="true" className="shrink-0">
          <MemberAvatar memberId={payment.memberId} member={member} name={member?.displayName ?? payment.name} />
        </span>
      ) : (
        <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-full ${isIncoming ? 'bg-green/15 text-green-ink' : 'bg-orange/15 text-orange-ink'}`}>
          {isIncoming ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-small font-semibold">{payment.name}</span>
        <span className="block break-words text-caption text-muted-foreground">{[who, formatPaymentWeekday(payment.date)].filter(Boolean).join(' · ')}</span>
      </span>
      <span className={`text-small font-semibold tabular-nums ${payment.outOfPocket ? '' : isIncoming ? 'text-green-ink' : 'text-orange-ink'}`}>
        <span className="sr-only">{`${amountLabel} `}</span>
        {!payment.outOfPocket && <span aria-hidden="true">{isIncoming ? '+' : '−'}</span>}
        {formatEuro(payment.amount)}
      </span>
      {/* An incoming payment without a claim control keeps the receipt's width free, so the amounts stay in one column. */}
      {(receipt || claim) && (isIncoming ? (claim?.(payment) ?? <span className="w-10 shrink-0" aria-hidden="true" />) : receipt?.(payment))}
      {payment.outOfPocket && editExpense?.(payment)}
    </li>
  )
}
