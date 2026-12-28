import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Trans, useTranslation } from 'react-i18next'
import type { ClaimPreview } from '@shared/api/invitations'
import { MemberFace } from '@entities/member/ui/MemberFace'
import { Button } from '@shared/ui/button'
import { FormError } from '@shared/ui/FormError'
import { Input } from '@shared/ui/input'
import { Label } from '@shared/ui/label'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { Skeleton } from '@shared/ui/skeleton'
import type { InviteState } from '../model/invite-state'

interface InvitePageViewProps {
  state: InviteState
  /** Set for a Member Claim Link: the page then names the Team and the Member. Absent for a team Invite Link. */
  claim?: ClaimPreview
  /** The address the magic link went to, for the sent state. */
  email: string
  isSending: boolean
  sendFailed: boolean
  onSubmit: (email: string) => void
  /** A signed-in Account takes the Member of a claim link. */
  onConfirm: () => void
  /** Where an Account that was refused goes. */
  teamHref: string
  onRetry: () => void
  /** Shown under the sent message (the dev build's magic-link shortcut). */
  sentExtra?: ReactNode
}

const EMAIL = /^[^\s@]+@[^\s@]+$/

export function InvitePageView({ state, claim, email, isSending, sendFailed, onSubmit, onConfirm, teamHref, onRetry, sentExtra }: InvitePageViewProps) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [touched, setTouched] = useState(false)
  // A claim link says what is wrong under the field; the team invite keeps the browser's own check.
  const invalidEmail = !!claim && !EMAIL.test(value.trim())
  const showEmailError = touched && invalidEmail
  const names = claim ? { team: claim.teamName, name: claim.displayName } : undefined

  if (state === 'loading') {
    return (
      <div role="status" aria-busy="true" className="mx-auto mt-16 flex max-w-sm flex-col items-center gap-4">
        <span className="sr-only">{t('invite.loading')}</span>
        <Skeleton className="size-28 rounded-full" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  }

  if (state === 'loadError') {
    return <QueryErrorState title={t('claimPage.loadFailed')} onRetry={onRetry} />
  }

  if (state === 'joining') {
    return (
      <div className="mx-auto mt-16 max-w-sm text-center">
        <p role="status" className="text-small text-muted-foreground">
          {names ? t('claimPage.joining', names) : t('invite.joining')}
        </p>
      </div>
    )
  }

  if (state === 'invalid' || state === 'alreadyMember') {
    const refused = state === 'alreadyMember'
    return (
      <div className="mx-auto mt-16 max-w-sm text-center">
        <h1 className="font-display text-title font-bold">
          {refused ? t('claimPage.alreadyMemberTitle') : t('invite.invalidTitle')}
        </h1>
        <p className="mt-3 text-small text-muted-foreground">{refused ? t('claimPage.alreadyMember') : t('invite.invalid')}</p>
        {/* Logging in does not help with a dead link, so that way out is the quiet one. */}
        <Button asChild variant={refused ? 'outline' : 'link'} className={refused ? 'mt-6' : 'mt-4 text-muted-foreground'}>
          <Link to={refused ? teamHref : '/login'}>{refused ? t('claimPage.goToTeam') : t('auth.verify.backToLogin')}</Link>
        </Button>
      </div>
    )
  }

  if (state === 'sent') {
    return (
      <div className="mx-auto mt-16 max-w-sm text-center">
        <h1 className="font-display text-title font-bold">{t('auth.login.checkEmail')}</h1>
        <p className="mt-3 text-small text-muted-foreground">
          <Trans
            i18nKey={names ? 'claimPage.sent' : 'invite.sent'}
            values={{ email, ...names }}
            components={{ b: <span className="font-medium text-foreground" /> }}
          />
        </p>
        {sentExtra}
      </div>
    )
  }

  const header = claim && (
    <>
      <div className="mb-4 flex justify-center">
        <MemberFace userId={claim.memberId} name={claim.displayName} shirtNumber={claim.shirtNumber} size="lg" />
      </div>
      <h1 className="font-display text-center text-title font-bold">{t('claimPage.title', names)}</h1>
      {claim.position && <p className="mt-1 text-center text-small text-muted-foreground">{claim.position}</p>}
    </>
  )

  if (state === 'confirm') {
    return (
      <div className="mx-auto mt-16 flex max-w-sm flex-col">
        {header}
        <p className="mt-2 text-center text-small text-muted-foreground">{t('claimPage.confirmIntro')}</p>
        <Button type="button" className="mt-6" onClick={onConfirm}>
          {t('claimPage.confirm', names)}
        </Button>
      </div>
    )
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (invalidEmail) {
      setTouched(true)
      return
    }
    onSubmit(value.trim())
  }

  return (
    <div className="mx-auto mt-16 max-w-sm">
      {claim ? header : <h1 className="font-display text-center text-title font-bold">{t('invite.title')}</h1>}
      <p className="mt-2 text-center text-small text-muted-foreground">{claim ? t('claimPage.intro') : t('invite.intro')}</p>
      <form onSubmit={handleSubmit} noValidate={!!claim} className="mt-6 flex flex-col gap-4">
        <div>
          <Label htmlFor="email">{t('account.email')}</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={showEmailError || undefined}
            aria-describedby={showEmailError ? 'email-error' : undefined}
            placeholder={t('auth.login.emailPlaceholder')}
          />
          {showEmailError && (
            <p id="email-error" role="alert" className="mt-1 text-small text-red-ink">
              {t('claimPage.emailInvalid')}
            </p>
          )}
        </div>
        <Button type="submit" disabled={isSending}>
          {isSending ? t('auth.login.sending') : t('auth.login.send')}
        </Button>
        {sendFailed && (
          <div className="text-center">
            <FormError>{t('errors.generic')}</FormError>
          </div>
        )}
      </form>
    </div>
  )
}
