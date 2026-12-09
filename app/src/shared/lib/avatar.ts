// Deterministic, UUID-keyed avatar colour so a person keeps the same colour across every listing
// and through display-name changes. The palette is CSS-var tokens (resolved globally via
// design-tokens/tokens.css), so no avatar fill hex lives in component code.
// Each fill comes with the ink for its initials, at least 4.5:1 in both themes (avatar.test.ts).
// Blue, red and green take their -dark step: the plain hue is under 4.5:1 with white in dark mode
// (blue, red) or in both themes (green). Gold and orange are light fills and take the dark ink.
const AVATAR_PALETTE = [
  { bg: 'var(--color-blue-dark)', ink: '#FFFFFF' },
  { bg: 'var(--color-green-dark)', ink: '#FFFFFF' },
  { bg: 'var(--color-gold)', ink: 'var(--color-gold-foreground)' },
  { bg: 'var(--color-red-dark)', ink: '#FFFFFF' },
  { bg: 'var(--color-purple)', ink: '#FFFFFF' },
  { bg: 'var(--color-orange)', ink: 'var(--color-gold-foreground)' },
] as const

export type AvatarColor = (typeof AVATAR_PALETTE)[number]

export function avatarColor(userId: string): AvatarColor {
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
