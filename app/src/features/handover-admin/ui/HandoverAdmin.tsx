import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import {
  useActiveAdminInvitation,
  useCreateAdminInvitation,
  useExpireAdminInvitations,
  useRotateAdminInvitation,
} from '@shared/api/invitations'
import { canShare, useCopyToClipboard } from '@shared/lib/copy-to-clipboard'
import { HandoverAdminView } from './HandoverAdminView'

export function HandoverAdmin() {
  const { t } = useTranslation()
  const clipboard = useCopyToClipboard()
  const [justRevoked, setJustRevoked] = useState(false)
  const activeInvitation = useActiveAdminInvitation({ enabled: true })
  const createInvitation = useCreateAdminInvitation()
  const rotateInvitation = useRotateAdminInvitation()
  const expireInvitation = useExpireAdminInvitations()

  const invitation = activeInvitation.data
  const link = invitation ? `${window.location.origin}/invite/${invitation.token}` : null

  const adoptNewLink = () => {
    setJustRevoked(false)
    clipboard.reset()
  }

  const handleCreate = () => createInvitation.mutate(undefined, { onSuccess: adoptNewLink })
  const handleRotate = () => rotateInvitation.mutate(undefined, { onSuccess: adoptNewLink })
  const handleRevoke = () =>
    expireInvitation.mutate(undefined, {
      onSuccess: () => {
        setJustRevoked(true)
        clipboard.reset()
      },
    })

  return (
    <HandoverAdminView
      isLoading={activeInvitation.isPending}
      isError={activeInvitation.isError}
      link={link}
      copied={clipboard.copiedKey !== null}
      copyFailed={clipboard.failedKey !== null}
      justRevoked={justRevoked}
      isCreating={createInvitation.isPending}
      isRotating={rotateInvitation.isPending}
      isRevoking={expireInvitation.isPending}
      actionError={createInvitation.isError || rotateInvitation.isError || expireInvitation.isError}
      canShare={canShare()}
      onCopy={() => link && clipboard.share({ title: t('handover.heading'), url: link })}
      onCreate={handleCreate}
      onRotate={handleRotate}
      onRevoke={handleRevoke}
    />
  )
}
