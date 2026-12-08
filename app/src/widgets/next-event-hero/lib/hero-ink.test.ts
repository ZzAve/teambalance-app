import { describe, expect, it } from 'vitest'
import { contrast, heroColors } from './hero-ink'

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
