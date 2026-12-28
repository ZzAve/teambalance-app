import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { avatarColor, avatarInitials } from './avatar'

const HERE = dirname(fileURLToPath(import.meta.url))
const tokensCss = readFileSync(join(HERE, '../../../../design-tokens/tokens.css'), 'utf-8')
const globalCss = readFileSync(join(HERE, '../../app/styles/global.css'), 'utf-8')

const PALETTE = [
  'var(--color-blue-dark)',
  'var(--color-green-dark)',
  'var(--color-gold)',
  'var(--color-red-dark)',
  'var(--color-purple)',
  'var(--color-orange)',
]

// The tokens' hex per theme: light from design-tokens/tokens.css, dark from the `.dark` block in
// app/styles/global.css (tokens it does not override keep the light value).
const TOKENS: Record<string, { light: string; dark: string }> = {
  'var(--color-blue-dark)': { light: '#1A4A7D', dark: '#2D6FB5' },
  'var(--color-green-dark)': { light: '#1D7F57', dark: '#1D7F57' },
  'var(--color-gold)': { light: '#F4B400', dark: '#F4B400' },
  'var(--color-red-dark)': { light: '#B71C1C', dark: '#D93025' },
  'var(--color-purple)': { light: '#7B5EA7', dark: '#7B5EA7' },
  'var(--color-orange)': { light: '#E87C3E', dark: '#E87C3E' },
  'var(--color-gold-foreground)': { light: '#1D1B17', dark: '#1D1B17' },
  '#FFFFFF': { light: '#FFFFFF', dark: '#FFFFFF' },
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (lighter + 0.05) / (darker + 0.05)
}

// Enough UUID-like keys to hit every palette entry.
const SAMPLE_IDS = Array.from({ length: 60 }, (_, i) => `00000000-0000-0000-0000-${i.toString().padStart(12, '0')}`)

describe('avatarColor', () => {
  it('returns the same colour for the same UUID across repeated calls', () => {
    const uuid = 'f47ac10b-58cc-4372-a567-0e02b2c3d479'
    expect(avatarColor(uuid)).toBe(avatarColor(uuid))
  })

  it('always returns one of the six palette tokens', () => {
    const uuids = [
      'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
      '00000000-0000-0000-0000-000000000000',
      'ffffffff-ffff-ffff-ffff-ffffffffffff',
      '123e4567-e89b-12d3-a456-426614174000',
    ]
    for (const uuid of uuids) {
      expect(PALETTE).toContain(avatarColor(uuid).bg)
    }
  })

  it('handles distinct sample UUIDs without throwing', () => {
    expect(() => avatarColor('6ba7b810-9dad-11d1-80b4-00c04fd430c8')).not.toThrow()
    expect(() => avatarColor('123e4567-e89b-12d3-a456-426614174000')).not.toThrow()
  })
})

describe('avatar initials contrast', () => {
  const pairs = [...new Map(SAMPLE_IDS.map((id) => avatarColor(id)).map((pair) => [pair.bg, pair])).values()]

  it('reaches every palette entry', () => {
    expect(pairs.map((pair) => pair.bg).sort()).toEqual([...PALETTE].sort())
  })

  it.each(pairs.flatMap((pair) => (['light', 'dark'] as const).map((mode) => [pair.ink, pair.bg, mode] as const)))(
    '%s on %s, %s, clears 4.5:1',
    (ink, bg, mode) => {
      expect(contrast(TOKENS[ink][mode], TOKENS[bg][mode])).toBeGreaterThanOrEqual(4.5)
    },
  )
})

// The "no account" badge (ADR-0051), with a ring in the page colour around it. Its values are read from the
// stylesheets, so this fails when a token changes there.
describe('no-account badge contrast', () => {
  const token = (css: string, name: string) => css.match(new RegExp(`--color-${name}: (#[0-9A-Fa-f]{6});`))![1]
  const dark = globalCss.slice(globalCss.indexOf('\n.dark {'))
  const theme = {
    light: { badge: () => token(tokensCss, 'no-account'), glyph: () => token(tokensCss, 'no-account-foreground'), page: () => token(tokensCss, 'background') },
    dark: { badge: () => token(dark, 'no-account'), glyph: () => token(dark, 'no-account-foreground'), page: () => token(dark, 'background') },
  }

  it.each(['light', 'dark'] as const)('%s: the badge clears 3:1 on the page, its glyph 4.5:1 on the badge', (mode) => {
    const { badge, glyph, page } = theme[mode]
    expect(contrast(badge(), page())).toBeGreaterThanOrEqual(3)
    expect(contrast(glyph(), badge())).toBeGreaterThanOrEqual(4.5)
  })

  // No single colour reaches 3:1 on both gold and dark blue, so on each fill the badge or its ring has to.
  it.each(PALETTE.flatMap((fill) => (['light', 'dark'] as const).map((mode) => [fill, mode] as const)))(
    'on %s, %s, the badge or its ring clears 3:1',
    (fill, mode) => {
      const { badge, page } = theme[mode]
      const behind = TOKENS[fill][mode]
      expect(Math.max(contrast(badge(), behind), contrast(page(), behind))).toBeGreaterThanOrEqual(3)
    },
  )
})

describe('avatarInitials', () => {
  it('takes the first character of the first two words, uppercased', () => {
    expect(avatarInitials('jane doe')).toBe('JD')
  })

  it('takes the first two letters of a single word', () => {
    expect(avatarInitials('madonna')).toBe('MA')
  })
})
