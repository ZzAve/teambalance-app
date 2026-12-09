import { useTranslation } from 'react-i18next'
import {
  useActiveAdminInvitation,
  useCreateAdminInvitation,
  useExpireAdminInvitations,
  useRotateAdminInvitation,
} from '@shared/api/invitations'
import { canShare, useCopyToClipboard } from '@shared/lib/copy-to-clipboard'
import { useHandoverActions } from '../lib/handover-action-state'
import { HandoverAdminView } from './HandoverAdminView'

export function HandoverAdmin() {
  const { t } = useTranslation()
  const clipboard = useCopyToClipboard()
  const { state: action, run } = useHandoverActions(clipboard.reset)
  const activeInvitation = useActiveAdminInvitation({ enabled: true })
  const createInvitation = useCreateAdminInvitation()
  const rotateInvitation = useRotateAdminInvitation()
  const expireInvitation = useExpireAdminInvitations()

  const invitation = activeInvitation.data
  const link = invitation ? `${window.location.origin}/invite/${invitation.token}` : null

  const handleCreate = () => run('creating', (options) => createInvitation.mutate(undefined, options))
  const handleRotate = () => run('rotating', (options) => rotateInvitation.mutate(undefined, options))
  const handleRevoke = () => run('revoking', (options) => expireInvitation.mutate(undefined, options))

  return (
    <HandoverAdminView
      isLoading={activeInvitation.isPending}
      isError={activeInvitation.isError}
      onRetry={() => void activeInvitation.refetch()}
      link={link}
      copied={clipboard.copiedKey !== null}
      copyFailed={clipboard.failedKey !== null}
      justRevoked={action.justRevoked}
      isCreating={action.pending.kind === 'creating'}
      isRotating={action.pending.kind === 'rotating'}
      isRevoking={action.pending.kind === 'revoking'}
      actionError={action.error}
      canShare={canShare()}
      onCopy={() => link && clipboard.share({ title: t('handover.heading'), url: link })}
      onCreate={handleCreate}
      onRotate={handleRotate}
      onRevoke={handleRevoke}
    />
  )
}
