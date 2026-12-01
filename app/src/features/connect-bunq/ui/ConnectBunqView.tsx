import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@shared/ui/button'
import type { ConnectBunqResult } from '../lib/bunq-result'

interface ConnectBunqViewProps {
  /** The team already has a Bunq connection; connecting again replaces it. */
  connected: boolean
  /** The Admin picked the account the Money page reads. Only meaningful while connected. */
  accountPicked?: boolean
  /** Bunq refuses the stored access: the status stays empty instead of claiming it is connected. Only meaningful while connected. */
  rejected?: boolean
  /** The accounts read has not answered yet, so it is not known whether the stored access still works. */
  checking?: boolean
  /** The Admin just disconnected: the status says so and takes focus, since the controls they used are gone. */
  disconnected?: boolean
  /** The account picker and Disconnect, supplied by the ConnectBunq container so this View stays prop-only. Shown while connected. */
  accounts?: ReactNode
  result?: ConnectBunqResult
  /** Move focus to the result on mount: the page was opened by Bunq's return, at the top of a long page. */
  focusResult?: boolean
  /** Called once the result has been shown and focused, so the container can take it out of the URL. Pass a stable function. */
  onResultShown?: () => void
  /** The start request is in flight, or the browser is on its way to Bunq. */
  isConnecting?: boolean
  /** The start request failed, shown inline. */
  error?: string | null
  onConnect: () => void
}

const ERROR_CLASS = 'rounded-lg bg-card p-3 text-small text-red-ink'

export function ConnectBunqView({
  connected,
  accountPicked,
  rejected,
  checking,
  disconnected,
  accounts,
  result: tripResult,
  focusResult,
  onResultShown,
  isConnecting,
  error,
  onConnect,
}: ConnectBunqViewProps) {
  const result = disconnected ? undefined : tripResult
  const { t } = useTranslation()
  const hintId = useId()
  const formId = useId()
  const [acknowledged, setAcknowledged] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const resultRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (focusResult && result) resultRef.current?.focus({ preventScroll: true })
  }, [focusResult, result])

  useEffect(() => {
    if (focusResult && result) onResultShown?.()
  }, [focusResult, result, onResultShown])

  useEffect(() => {
    if (disconnected && !connected) resultRef.current?.focus()
  }, [disconnected, connected])

  const failed = result === 'error'
  const statusKey = failed ? undefined : statusOf(result, connected, accountPicked, rejected, checking, disconnected)
  const showForm = !connected || reconnecting || !!isConnecting
  const ticked = acknowledged || !!isConnecting

  return (
    <div className="flex flex-col gap-4">
      <div>
        {!connected && (
          <p className="mt-1 text-small text-muted-foreground">
            {t('connectBunq.intro')}
          </p>
        )}
      </div>

      <p
        ref={failed ? undefined : resultRef}
        role="status"
        tabIndex={-1}
        className="text-small font-semibold outline-none empty:sr-only"
      >
        {statusKey && t(statusKey)}
      </p>
      {failed && (
        <p ref={resultRef} role="alert" tabIndex={-1} className={`${ERROR_CLASS} outline-none`}>
          {t('connectBunq.failed')}
        </p>
      )}

      {connected && accounts}
      {connected && (
        <Button
          variant="link"
          size="sm"
          className="self-start px-0 underline"
          aria-expanded={showForm}
          aria-controls={showForm ? formId : undefined}
          disabled={isConnecting}
          onClick={() => {
            if (reconnecting) setAcknowledged(false)
            setReconnecting(!reconnecting)
          }}
        >
          {t('connectBunq.differentLogin')}
        </Button>
      )}

      {showForm && (
        <div id={formId} className="flex flex-col gap-4">
          <label className="flex min-h-11 items-start gap-3 py-2 text-small leading-relaxed">
            <input
              type="checkbox"
              checked={ticked}
              disabled={isConnecting}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-primary"
            />
            <span>{t('connectBunq.consent')}</span>
          </label>

          {error && (
            <p role="alert" className={ERROR_CLASS}>
              {error}
            </p>
          )}

          <div className="flex flex-col items-start gap-2">
            <Button
              disabled={!acknowledged || isConnecting}
              aria-describedby={ticked ? undefined : hintId}
              onClick={onConnect}
            >
              {isConnecting ? t('connectBunq.opening') : connected ? t('connectBunq.connectAgain') : t('connectBunq.title')}
            </Button>
            {!ticked && (
              <p id={hintId} className="text-caption text-muted-foreground">
                {t('connectBunq.tickHint')}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

type StatusKey =
  | 'connectBunq.declined'
  | 'connectBunq.disconnected'
  | 'connectBunq.connected'
  | 'connectBunq.connectedPick'

function statusOf(
  result: ConnectBunqResult | undefined,
  connected: boolean,
  accountPicked?: boolean,
  rejected?: boolean,
  checking?: boolean,
  disconnected?: boolean,
): StatusKey | undefined {
  if (result === 'declined') return 'connectBunq.declined'
  if (connected && rejected) return undefined
  if (connected && checking && !result) return undefined
  if (connected) return accountPicked ? 'connectBunq.connected' : 'connectBunq.connectedPick'
  return disconnected ? 'connectBunq.disconnected' : undefined
}
