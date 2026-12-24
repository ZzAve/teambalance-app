import { useTranslation } from 'react-i18next'
import { useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@shared/ui/dialog'
import {
  useActiveInvitation,
  useCreateInvitation,
  useExpireInvitations,
  useRotateInvitation,
} from '@shared/api/invitations'
import { canShare, useCopyToClipboard } from '@shared/lib/copy-to-clipboard'
import { GenerateInviteContent } from './GenerateInviteContent'

/**
 * Opening the dialog *reads* the team's current link and never writes. It used to mint one whenever
 * it had no link in memory — which, after a page refresh, was always — so every reopen left another
 * live link behind that no screen could show or revoke (ADR-0025). Minting is now an explicit click.
 *
 * The Dialog wrapper stays here: Radix unmounts the content on close, so no extra reset is needed.
 * `trigger` is the element that opens it (the Team page's "Invite people" row); it must take a ref.
 * Without one, `open` / `onOpenChange` control it (the Roster's "+ Add" sheet).
 */
export function GenerateInviteDialog({
  trigger,
  open: controlledOpen,
  onOpenChange,
  onCloseAutoFocus,
}: {
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Where focus goes on close, for a controlled dialog that has no trigger to return it to. */
  onCloseAutoFocus?: (event: Event) => void
}) {
  const { t } = useTranslation()
  const [ownOpen, setOwnOpen] = useState(false)
  const open = controlledOpen ?? ownOpen
  const clipboard = useCopyToClipboard()
  const [justExpired, setJustExpired] = useState(false)
  const activeInvitation = useActiveInvitation({ enabled: open })
  const createInvitation = useCreateInvitation()
  const rotateInvitation = useRotateInvitation()
  const expireInvitation = useExpireInvitations()

  const invitation = activeInvitation.data
  const link = invitation ? `${window.location.origin}/invite/${invitation.token}` : null

  const handleOpenChange = (next: boolean) => {
    setOwnOpen(next)
    onOpenChange?.(next)
    if (!next) {
      clipboard.reset()
      setJustExpired(false)
    }
  }

  const adoptNewLink = () => {
    setJustExpired(false)
    clipboard.reset()
  }

  const handleGenerate = () => createInvitation.mutate(undefined, { onSuccess: adoptNewLink })

  const handleRotate = () => rotateInvitation.mutate(undefined, { onSuccess: adoptNewLink })

  const handleExpire = () => {
    expireInvitation.mutate(undefined, {
      onSuccess: () => {
        setJustExpired(true)
        clipboard.reset()
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t('generateInvite.title')}</DialogTitle>
        </DialogHeader>
        <GenerateInviteContent
          isLoading={activeInvitation.isPending}
          isError={activeInvitation.isError}
          onRetry={() => void activeInvitation.refetch()}
          link={link}
          copied={clipboard.copiedKey !== null}
          copyFailed={clipboard.failedKey !== null}
          justExpired={justExpired}
          isGenerating={createInvitation.isPending}
          isRotating={rotateInvitation.isPending}
          isExpiring={expireInvitation.isPending}
          actionError={
            createInvitation.isError || rotateInvitation.isError || expireInvitation.isError
          }
          canShare={canShare()}
          onCopy={() => link && clipboard.share({ title: t('generateInvite.title'), url: link })}
          onGenerate={handleGenerate}
          onRotate={handleRotate}
          onExpire={handleExpire}
        />
      </DialogContent>
    </Dialog>
  )
}
