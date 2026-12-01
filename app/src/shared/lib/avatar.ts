const AVATAR_PALETTE = [
  'var(--color-blue)',
  'var(--color-green)',
  'var(--color-gold)',
  'var(--color-red)',
  'var(--color-purple)',
  'var(--color-orange)',
]

export function avatarColor(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length]
}

export function avatarInitials(name: string): string {
  const words = name.split(' ').filter(Boolean)
  const initials = words.length === 1 ? words[0].slice(0, 2) : words.map((w) => w[0]).slice(0, 2).join('')
  return initials.toUpperCase()
}
