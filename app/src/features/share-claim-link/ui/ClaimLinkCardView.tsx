import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatLocale } from '@shared/i18n/i18n'
import { Button } from '@shared/ui/button'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { FormError } from '@shared/ui/FormError'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { CARD } from '@shared/ui/settings-list'
import { Skeleton } from '@shared/ui/skeleton'

interface ClaimLinkCardViewProps {
  /** The Accountless Member's name. */
  name: string
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  /** When the live claim link expires, or null when there is none. The URL itself is never shown. */
  expiresAt: string | null
  /** The browser had no share sheet, so the link went to the clipboard. */
  copied: boolean
  /** A new link replaced the live one. */
  remade: boolean
  /** Neither the share sheet nor the clipboard took the link. */
  shareFailed: boolean
  isSharing: boolean
  isRemaking: boolean
  isRevoking: boolean
  actionError: boolean
  /** Shares the live link, making one first when there is none. */
  onShare: () => void
  onRemint: () => void
  /** Called once the revoke is confirmed in the dialog. */
  onRevoke: () => void
}

export function ClaimLinkCardView({
  name,
  isLoading,
  isError,
  onRetry,
  expiresAt,
  copied,
  remade,
  shareFailed,
  isSharing,
  isRemaking,
  isRevoking,
  actionError,
  onShare,
  onRemint,
  onRevoke,
}: ClaimLinkCardViewProps) {
  const { t, i18n } = useTranslation()
  const [confirmingRevoke, setConfirmingRevoke] = useState(false)
  // One action at a time: a revoke racing a new link would leave the card disagreeing with the server.
  const busy = isSharing || isRemaking || isRevoking
  const card = useRef<HTMLDivElement>(null)
  const revokeButton = useRef<HTMLButtonElement>(null)

  if (isLoading) {
    return (
      <div role="status" aria-busy="true" className={`${CARD} flex flex-col gap-3 p-4`}>
        <span className="sr-only">{t('account.loading')}</span>
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  }
  if (isError) return <QueryErrorState inline className="mt-0" title={t('claimLink.loadFailed')} onRetry={onRetry} />

  return (
    <div ref={card} tabIndex={-1} className={`${CARD} flex flex-col gap-3 p-4`}>
      {expiresAt ? (
        <>
          <p className="text-small font-semibold text-green-ink">
            {t('claimLink.live', {
              date: new Date(expiresAt).toLocaleDateString(formatLocale(i18n.language), { day: 'numeric', month: 'long' }),
            })}
          </p>
          <p className="text-small text-muted-foreground">{t('claimLink.once', { name })}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onShare} disabled={busy}>
              {isSharing ? t('claimLink.sharing') : t('claimLink.shareAgain')}
            </Button>
            <Button type="button" variant="outline" onClick={onRemint} disabled={busy}>
              {isRemaking ? t('claimLink.making') : t('claimLink.remint')}
            </Button>
            <Button ref={revokeButton} type="button" variant="outline" className="text-red-ink" onClick={() => setConfirmingRevoke(true)} disabled={busy}>
              {isRevoking ? t('claimLink.revoking') : t('claimLink.revoke')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-small text-muted-foreground">{t('claimLink.intro', { name })}</p>
          <Button type="button" onClick={onShare} disabled={busy}>
            {isSharing ? t('claimLink.sharing') : t('claimLink.share')}
          </Button>
        </>
      )}
      {/* Always there, so what appears in it is announced; the negative margin takes back the gap while empty. */}
      <p role="status" className="text-small text-muted-foreground empty:-mt-3">
        {copied ? t('generateInvite.copied') : remade ? t('claimLink.remade') : null}
      </p>
      {shareFailed && <FormError>{t('claimLink.shareFailed')}</FormError>}
      {actionError && <FormError>{t('generateInvite.actionFailed')}</FormError>}
      <ConfirmDialog
        open={confirmingRevoke}
        title={t('claimLink.revokeTitle')}
        description={t('claimLink.revokeDescription', { name })}
        confirmLabel={t('generateInvite.revoke')}
        onConfirm={() => {
          setConfirmingRevoke(false)
          onRevoke()
        }}
        onCancel={() => setConfirmingRevoke(false)}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          // A confirmed revoke disables, then removes, the button that opened the dialog.
          const opener = revokeButton.current
          ;(opener && !opener.disabled ? opener : card.current)?.focus()
        }}
      />
    </div>
  )
}
