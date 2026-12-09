import { useMembers } from '@shared/api/members'
import { MemberRosterView } from './MemberRosterView'

export function MemberRoster() {
  const { data: members, isLoading, error, refetch } = useMembers()
  return <MemberRosterView members={members} isLoading={isLoading} isError={!!error} onRetry={() => void refetch()} />
}
