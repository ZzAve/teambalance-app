import type { Member, Role } from '@shared/api/members'

export function toggleRole(role: Role): Role {
  return role === 'ADMIN' ? 'USER' : 'ADMIN'
}

export function sortByShirtNumber(members: Member[]): Member[] {
  const key = (m: Member) => m.shirtNumber ?? Number.MAX_SAFE_INTEGER
  return [...members].sort((a, b) => key(a) - key(b))
}
