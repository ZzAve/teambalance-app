import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CreationCode } from '@shared/api/creation-codes'
import { Button } from '@shared/ui/button'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { LoadingRows } from '@shared/ui/LoadingRows'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { creationCodeStatusLabel, deriveCreationCodeStatus, type CreationCodeStatus } from '../lib/creation-code-status'
import { SectionHeading } from '@shared/ui/SectionHeading'

interface ManageCreationCodesViewProps {
  codes?: CreationCode[]
  isLoading?: boolean
  isError?: boolean
  onRetry: () => void
  isForbidden?: boolean
  isSaving?: boolean
  errorCode?: string | null
  now?: Date
  onCreate: () => void
  onRevoke: (code: CreationCode) => void
}

const STATUS_STYLES: Record<CreationCodeStatus, string> = {
  active: 'bg-green/12 text-green-ink',
  expired: 'bg-muted text-muted-foreground',
  consumed: 'bg-blue/10 text-blue',
}

export function ManageCreationCodesView({
  codes = [],
  isLoading,
  isError,
  onRetry,
  isForbidden,
  isSaving,
  errorCode,
  now = new Date(),
  onCreate,
  onRevoke,
}: ManageCreationCodesViewProps) {
  const { t } = useTranslation()
  const [confirmTarget, setConfirmTarget] = useState<CreationCode | null>(null)

  return (
    <div>
      <SectionHeading>{t('account.creationCodes')}</SectionHeading>
      <p className="mt-1 text-small text-muted-foreground">
        {t('creationCodes.intro')}
      </p>

      {isLoading && <LoadingRows />}
      {isForbidden && (
        <p className="mt-4 text-small text-muted-foreground">{t('creationCodes.forbidden')}</p>
      )}
      {isError && !isForbidden && (
        <QueryErrorState inline title={t('creationCodes.loadFailed')} onRetry={onRetry} />
      )}

      {!isLoading && !isError && !isForbidden && (
        <div className="mt-4 flex flex-col gap-3">
          <div>
            <Button disabled={isSaving} onClick={onCreate}>
              {t('creationCodes.generate')}
            </Button>
          </div>

          {errorCode === 'CONSUMED' && (
            <p className="text-small text-red-ink">{t('creationCodes.consumed')}</p>
          )}

          {codes.length === 0 ? (
            <p className="text-small text-muted-foreground">{t('creationCodes.empty')}</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {codes.map((code) => (
                <CreationCodeRow
                  key={code.code}
                  code={code}
                  status={deriveCreationCodeStatus(code, now)}
                  isSaving={isSaving}
                  onRequestRevoke={setConfirmTarget}
                />
              ))}
            </ul>
          )}

          <ConfirmDialog
            open={confirmTarget !== null}
            title={t('creationCodes.revokeTitle')}
            description={t('creationCodes.revokeDescription', { code: confirmTarget?.code })}
            confirmLabel={t('creationCodes.revoke')}
            onConfirm={() => {
              if (confirmTarget) onRevoke(confirmTarget)
              setConfirmTarget(null)
            }}
            onCancel={() => setConfirmTarget(null)}
          />
        </div>
      )}
    </div>
  )
}

interface CreationCodeRowProps {
  code: CreationCode
  status: CreationCodeStatus
  isSaving?: boolean
  onRequestRevoke: (code: CreationCode) => void
}

function CreationCodeRow({ code, status, isSaving, onRequestRevoke }: CreationCodeRowProps) {
  const { t } = useTranslation()
  return (
    <li className="flex items-center gap-3 p-3">
      {/* Status stacked under the code rather than beside it, as TeamsView/PlatformTeamsView stack
          name over slug: beside it, the badge started wherever the code's own width happened to end. */}
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-small font-medium tracking-wide">{code.code}</p>
        {code.requestedTeamName && (
          <p className="truncate text-caption text-muted-foreground">
            {t('creationCodes.requestedFor', { team: code.requestedTeamName, email: code.requestedBy })}
          </p>
        )}
        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-caption font-semibold ${STATUS_STYLES[status]}`}>
          {creationCodeStatusLabel(status)}
        </span>
      </div>
      {/* A consumed code is an audit record (backend 409s). A hand-made code is deleted on revoke; a code
          minted for a team request is expired instead, so once expired there is nothing left to revoke. */}
      {status !== 'consumed' && !(code.requestedTeamName && status === 'expired') && (
        <Button variant="destructive" size="sm" disabled={isSaving} onClick={() => onRequestRevoke(code)}>
          {t('creationCodes.revoke')}
        </Button>
      )}
    </li>
  )
}
