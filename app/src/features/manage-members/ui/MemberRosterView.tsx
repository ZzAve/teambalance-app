import { useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Link2, Plus, UserPlus } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import type { Member } from '@shared/api/members'
import { MemberFace } from '@entities/member/ui/MemberFace'
import { LoadingRows } from '@shared/ui/LoadingRows'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { sortByShirtNumber } from '../lib/roster'
import { SectionHeading } from '@shared/ui/SectionHeading'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@shared/ui/sheet'
import { CARD, ICON, ROW_INTERACTIVE } from '@shared/ui/settings-list'

interface MemberRosterViewProps {
  members?: Member[]
  isLoading?: boolean
  isError?: boolean
  onRetry: () => void
  /** Ends the Roster with the "+ Add" face (Admins). */
  canAdd?: boolean
  onShareInvite?: () => void
  onAddByName?: () => void
  /** So the container can return focus to the face after what it opened closes. */
  addButtonRef?: Ref<HTMLButtonElement>
}

export function MemberRosterView({
  members = [],
  isLoading,
  isError,
  onRetry,
  canAdd,
  onShareInvite,
  onAddByName,
  addButtonRef,
}: MemberRosterViewProps) {
  const { t } = useTranslation()
  const routes = useTeamRoutes()

  return (
    <div>
      <SectionHeading>{t('members.heading')}</SectionHeading>

      {isLoading && <LoadingRows shape="faces" count={8} />}
      {isError && <QueryErrorState title={t('members.loadFailed')} onRetry={onRetry} />}

      {!isLoading && !isError && (
        <>
          {/* A team with no members is the state a memberless team sits in until its first Admin
              accepts the handover link (ADR-0024 §5). */}
          {members.length === 0 && (
            <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-6 text-center text-small text-muted-foreground">
              {t('members.empty')}
            </p>
          )}
          {(members.length > 0 || canAdd) && (
            <ul className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4">
              {sortByShirtNumber(members).map((member) => (
                <li key={member.userId}>
                  <Link
                    to={routes.member(member.userId)}
                    aria-label={
                      member.hasAccount === false
                        ? t('member.noAccountName', { name: member.displayName })
                        : member.displayName
                    }
                    className={FACE_CONTROL}
                  >
                    <MemberFace
                      userId={member.userId}
                      name={member.displayName}
                      shirtNumber={member.shirtNumber}
                      photoVersion={member.photoVersion}
                      hasAccount={member.hasAccount}
                      size="md"
                    />
                    <span className="w-full truncate text-center text-caption font-medium">
                      {member.displayName.split(' ')[0]}
                    </span>
                  </Link>
                </li>
              ))}
              {canAdd && (
                <li>
                  <AddFace buttonRef={addButtonRef} onShareInvite={onShareInvite} onAddByName={onAddByName} />
                </li>
              )}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

const FACE_CONTROL =
  'flex w-full flex-col items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

/** The face-sized "+" that ends the Roster, with its two ways to get someone on it. */
function AddFace({
  buttonRef,
  onShareInvite,
  onAddByName,
}: {
  buttonRef?: Ref<HTMLButtonElement>
  onShareInvite?: () => void
  onAddByName?: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const choose = (action?: () => void) => () => {
    setOpen(false)
    action?.()
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button ref={buttonRef} type="button" className={FACE_CONTROL}>
          <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-input text-muted-foreground">
            <Plus size={24} aria-hidden="true" />
          </span>
          <span className="text-caption font-medium">{t('members.add')}</span>
        </button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>{t('members.addTitle')}</SheetTitle>
        </SheetHeader>
        <div className={`${CARD} divide-y divide-border`}>
          <button type="button" className={ROW_INTERACTIVE} onClick={choose(onShareInvite)}>
            <Link2 size={18} className={ICON} aria-hidden="true" />
            <span className="font-medium">{t('members.shareInvite')}</span>
          </button>
          <button type="button" className={ROW_INTERACTIVE} onClick={choose(onAddByName)}>
            <UserPlus size={18} className={ICON} aria-hidden="true" />
            <span className="font-medium">{t('members.addByName')}</span>
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
