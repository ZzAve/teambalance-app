import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  BunqConnectUnavailableError,
  isBunqGrantRejected,
  startBunqConnection,
  useBunqAccounts,
  useBunqConnection,
} from '@shared/api/bunq-connection'
import type { ConnectBunqResult } from '../lib/bunq-result'
import { BunqAccounts } from './BunqAccounts'
import { ConnectBunqView } from './ConnectBunqView'

export function ConnectBunq({
  result: resultInUrl,
  onResultShown,
}: {
  result?: ConnectBunqResult
  /** Called once the result from the URL has been shown; the caller takes it out of the URL. Pass a stable function. */
  onResultShown?: () => void
}) {
  const { t } = useTranslation()
  const [result] = useState(resultInUrl)
  const { data: status } = useBunqConnection()
  const accountsRead = useBunqAccounts(false)
  const connect = useMutation({ mutationFn: startBunqConnection })
  const [disconnected, setDisconnected] = useState(false)
  const section = useRef<HTMLDivElement>(null)
  const available = status?.connectAvailable === true
  const connected = status?.connected === true

  const [wasConnected, setWasConnected] = useState(connected)
  if (connected !== wasConnected) {
    setWasConnected(connected)
    if (connected) setDisconnected(false)
  }

  useEffect(() => {
    if (result && available) section.current?.scrollIntoView({ block: 'start' })
  }, [result, available])

  // Coming back to this page from Bunq with the browser's back button can restore it from the
  // back/forward cache with the finished request still in state, which would keep "Opening Bunq…" up.
  const { reset } = connect
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [reset])

  if (!status?.connectAvailable) return null

  return (
    <div ref={section} className="scroll-mt-[var(--header-height)]">
      <ConnectBunqView
        connected={status.connected}
        accountPicked={status.accountPicked}
        rejected={isBunqGrantRejected(accountsRead.error)}
        checking={accountsRead.isPending}
        disconnected={disconnected}
        accounts={<BunqAccounts onDisconnected={() => setDisconnected(true)} />}
        result={result}
        focusResult
        onResultShown={onResultShown}
        isConnecting={connect.isPending || connect.isSuccess}
        error={connect.error && t(errorKey(connect.error))}
        // The navigation is a mutate callback, as in the top-up: a response that arrives after the
        // component went away must not navigate.
        onConnect={() => connect.mutate(undefined, { onSuccess: (url) => window.location.assign(url) })}
      />
    </div>
  )
}

function errorKey(error: Error) {
  return error instanceof BunqConnectUnavailableError ? 'connectBunq.error.unavailable' : 'connectBunq.error.openFailed'
}
