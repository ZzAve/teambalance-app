import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { GenerateInviteDialog } from '@features/generate-invite/ui/GenerateInviteDialog'
import { useCurrentUser } from '@shared/api/auth'
import { useMembers } from '@shared/api/members'
import { useTeamRoutes } from '@shared/lib/team-routes'
import { MemberRosterView } from './MemberRosterView'

export function MemberRoster() {
  const { data: members, isLoading, error, refetch } = useMembers()
  const isAdmin = useCurrentUser()?.role === 'ADMIN'
  const routes = useTeamRoutes()
  const navigate = useNavigate()
  const [inviting, setInviting] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)

  return (
    <>
      <MemberRosterView
        members={members}
        isLoading={isLoading}
        isError={!!error}
        onRetry={() => void refetch()}
        canAdd={isAdmin}
        onShareInvite={() => setInviting(true)}
        onAddByName={() => void navigate({ to: routes.addMember })}
        addButtonRef={addButton}
      />
      {isAdmin && (
        <GenerateInviteDialog
          open={inviting}
          onOpenChange={setInviting}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            addButton.current?.focus()
          }}
        />
      )}
    </>
  )
}
