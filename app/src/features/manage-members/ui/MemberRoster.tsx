import { useMembers } from '@shared/api/members'
import { MemberRosterView } from './MemberRosterView'

export function MemberRoster() {
  const { data: members, isLoading, error } = useMembers()
  return <MemberRosterView members={members} isLoading={isLoading} isError={!!error} />
}
