import { useEffect, useRef, useState } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { useWakeNotice } from '@shared/lib/use-wake-notice'
import { UpdateToast } from '@shared/ui/UpdateToast'
import { WakeToast } from '@shared/ui/WakeToast'
import { applyDeferredUpdate, applyUpdate, onUpdatePrompt, setDirty } from './sw-registration'

export function SwUpdateManager() {
  const [showPrompt, setShowPrompt] = useState(false)

  const pendingMutations = useIsMutating()
  useEffect(() => {
    setDirty(pendingMutations > 0)
  }, [pendingMutations])

  const wake = useWakeNotice()
  const routePending = useRouterState({ select: (s) => s.matches.some((m) => m.status === 'pending') })

  useEffect(() => onUpdatePrompt(setShowPrompt), [])

  const href = useRouterState({ select: (s) => s.location.href })
  const didMountRef = useRef(false)
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true
      return
    }
    applyDeferredUpdate()
  }, [href])

  return (
    <>
      <UpdateToast show={showPrompt} onReload={applyUpdate} />
      <WakeToast show={wake.show && !showPrompt && !routePending} elapsedMs={wake.elapsedMs} />
    </>
  )
}
