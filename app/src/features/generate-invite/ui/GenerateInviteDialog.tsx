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

export function GenerateInviteDialog({ trigger }: { trigger: ReactNode }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const clipboard = useCopyToClipboard()
  const [justExpired, setJustExpired] = useState(false)
  const activeInvitation = useActiveInvitation({ enabled: open })
  const createInvitation = useCreateInvitation()
  const rotateInvitation = useRotateInvitation()
  const expireInvitation = useExpireInvitations()

  const invitation = activeInvitation.data
  const link = invitation ? `${window.location.origin}/invite/${invitation.token}` : null

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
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
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('generateInvite.title')}</DialogTitle>
        </DialogHeader>
        <GenerateInviteContent
          isLoading={activeInvitation.isPending}
          isError={activeInvitation.isError}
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
