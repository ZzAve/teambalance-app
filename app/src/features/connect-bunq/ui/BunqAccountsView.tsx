import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BunqAccount } from '@shared/api/bunq-connection'
import { Button } from '@shared/ui/button'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'

interface BunqAccountsViewProps {
  /** The accounts the team's Bunq access covers; undefined until they are read. */
  accounts?: BunqAccount[]
  /** The account the Money page reads; undefined until the Admin picks one. */
  selectedAccountId?: string
  isLoading?: boolean
  /** The accounts could not be read. */
  isError?: boolean
  /** A pick or a disconnect is in flight. */
  isSaving?: boolean
  /** The last pick went through: announced, and focus moves to the announcement. */
  saved?: boolean
  /** The stored access cannot be used any more (422): the Admin has to connect again. */
  rejected?: boolean
  /** A pick or a disconnect failed, shown inline. */
  error?: string | null
  onPick: (accountId: string) => void
  onDisconnect: () => void
}

const RADIO_CLASS = [
  'size-5 shrink-0 appearance-none rounded-full border-2 border-muted-foreground bg-transparent',
  'checked:border-primary checked:bg-primary',
  'checked:bg-[radial-gradient(circle,var(--color-primary-foreground)_0_32%,transparent_36%)]',
  'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
].join(' ')

const ERROR_CLASS = 'rounded-lg bg-card p-3 text-small text-red-ink'

export function BunqAccountsView({
  accounts,
  selectedAccountId,
  isLoading,
  isError,
  isSaving,
  saved,
  rejected,
  error,
  onPick,
  onDisconnect,
}: BunqAccountsViewProps) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const disconnectButton = useRef<HTMLButtonElement>(null)
  const dismissed = useRef(false)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const rejectedRef = useRef<HTMLParagraphElement>(null)
  const acted = useRef(false)

  useEffect(() => {
    if (rejected && acted.current) rejectedRef.current?.focus()
  }, [rejected])

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  return (
    <div className="flex flex-col gap-4">
      {isLoading && (
        <p role="status" className="text-small text-muted-foreground">
          {t('bunq.accountsLoading')}
        </p>
      )}
      {rejected ? (
        <p ref={rejectedRef} role="alert" tabIndex={-1} className={`${ERROR_CLASS} outline-none`}>
          {t('bunq.rejected')}
        </p>
      ) : (
        isError && (
          <p role="alert" className={ERROR_CLASS}>
            {t('bunq.accountsLoadFailed')}
          </p>
        )
      )}
      {accounts && !isLoading && !isError && (
        <AccountPicker
          accounts={accounts}
          selectedAccountId={selectedAccountId}
          isSaving={isSaving}
          saved={saved}
          onPick={(accountId) => {
            acted.current = true
            onPick(accountId)
          }}
        />
      )}
      {error && (
        <p ref={errorRef} role="alert" tabIndex={-1} className={`${ERROR_CLASS} outline-none`}>
          {error}
        </p>
      )}

      <div>
        <Button ref={disconnectButton} variant="outline" size="sm" disabled={isSaving} onClick={() => setConfirming(true)}>
          {t('bunq.disconnect')}
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('bunq.disconnectTitle')}
        description={t('bunq.disconnectDescription')}
        confirmLabel={t('bunq.disconnect')}
        onConfirm={() => {
          dismissed.current = false
          acted.current = true
          setConfirming(false)
          onDisconnect()
        }}
        onCancel={() => {
          dismissed.current = true
          setConfirming(false)
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (dismissed.current) disconnectButton.current?.focus()
        }}
      />
    </div>
  )
}

type AccountPickerProps = Pick<BunqAccountsViewProps, 'selectedAccountId' | 'isSaving' | 'saved' | 'onPick'> & {
  accounts: BunqAccount[]
}

function AccountPicker({ accounts, selectedAccountId, isSaving, saved, onPick }: AccountPickerProps) {
  const { t } = useTranslation()
  const groupName = useId()
  const [choice, setChoice] = useState(selectedAccountId)
  const savedRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (saved) savedRef.current?.focus()
  }, [saved])

  const picked = accounts.find((account) => account.id === selectedAccountId)

  if (accounts.length === 0) {
    return <p className="text-small text-muted-foreground">{t('bunq.noAccounts')}</p>
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-1" disabled={isSaving}>
      <legend className="text-small font-semibold">{t('bunq.chooseAccount')}</legend>
      {accounts.map((account) => (
        <label key={account.id} className="flex min-h-11 items-center gap-3 py-2 text-small">
          <input
            type="radio"
            name={groupName}
            value={account.id}
            checked={choice === account.id}
            onChange={() => setChoice(account.id)}
            className={RADIO_CLASS}
          />
          <span className="min-w-0 break-words">{account.name}</span>
        </label>
      ))}
      <div className="mt-2">
        <Button
          size="sm"
          disabled={isSaving || choice === undefined || choice === selectedAccountId}
          onClick={() => choice && onPick(choice)}
        >
          {isSaving ? t('moneySettings.saving') : t('bunq.useAccount')}
        </Button>
      </div>
      <p ref={savedRef} role="status" tabIndex={-1} className="mt-3 break-words text-small outline-none empty:sr-only">
        {saved && picked ? t('bunq.accountPicked', { name: picked.name }) : ''}
      </p>
    </fieldset>
  )
}
