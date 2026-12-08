import { describe, expect, it } from 'vitest'
import { contrast, heroColors, TYPE_INK_SHARE, typeInk } from './hero-ink'

// The palette an admin picks event type colours from (features/manage-event-types).
const PALETTE = {
  blue: '#225C9C',
  green: '#249E6C',
  gold: '#F4B400',
  purple: '#7B5EA7',
  orange: '#E87C3E',
  red: '#D93025',
}

describe('heroColors', () => {
  it.each(['blue', 'green', 'purple', 'red'] as const)('puts white on a darkened %s', (name) => {
    expect(heroColors(PALETTE[name]).ink).toBe('#FFFFFF')
  })

  it.each(['gold', 'orange'] as const)('puts dark ink on %s', (name) => {
    expect(heroColors(PALETTE[name]).ink).toBe('#1D1B17')
  })

  it('grounds a colourless type on green-dark', () => {
    expect(heroColors(undefined).from).toBe('#1D7E56')
  })

  it('reads the hex case-insensitively', () => {
    expect(heroColors('#f4b400')).toEqual(heroColors('#F4B400'))
  })

  // All hero text is measured on both gradient stops: the tints mix in `wash`, away from the ink,
  // so they only raise the contrast. Hero colours do not change with the theme.
  it.each([...Object.entries(PALETTE), ['none', undefined] as const])('%s: the ink clears 4.5:1 across the gradient', (_name, color) => {
    const { ink, from, to } = heroColors(color)
    expect(contrast(ink, from)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ink, to)).toBeGreaterThanOrEqual(4.5)
  })
})

// `share` of a, the rest b: the sRGB mix `color-mix(in srgb, a share%, b)` makes.
function mix(a: string, b: string, share: number): string {
  const ch = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const [x, y] = [ch(a), ch(b)]
  return '#' + x.map((c, i) => Math.round(c * share + y[i] * (1 - share)).toString(16).padStart(2, '0')).join('')
}

// --color-foreground and --color-card per theme (app/styles/global.css); light foreground is
// hsl(222.2 84% 4.9%).
const THEMES = {
  light: { foreground: '#020817', card: '#FEFDFB' },
  dark: { foreground: '#EDE9E1', card: '#1D1B17' },
}

describe('heroColors on the date chit', () => {
  it.each([...Object.entries(PALETTE), ['fallback grey', '#888888'] as const])('%s: the ink clears 4.5:1 on the chit', (_name, color) => {
    const { ink, from } = heroColors(color)
    expect(contrast(ink, from)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('typeInk', () => {
  it('mixes the type colour toward the theme foreground', () => {
    expect(typeInk('#225C9C')).toBe(`color-mix(in srgb, #225C9C ${TYPE_INK_SHARE}%, var(--color-foreground))`)
  })

  // The badge: 12px text on the type colour at 8% (alpha 0x14) over the card.
  const cases = Object.entries(THEMES).flatMap(([theme, t]) =>
    [...Object.entries(PALETTE), ['fallback grey', '#888888']].map(([name, color]) => [theme, name, color, t] as const),
  )
  it.each(cases)('%s %s: clears 4.5:1 on its tint', (_theme, _name, color, { foreground, card }) => {
    const ink = mix(color, foreground, TYPE_INK_SHARE / 100)
    const tint = mix(color, card, 0x14 / 255)
    expect(contrast(ink, tint)).toBeGreaterThanOrEqual(4.5)
  })
})
