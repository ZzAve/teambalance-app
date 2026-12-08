import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// This is the lowest layer that proves the CSS fix landed — jsdom doesn't evaluate @media queries
// against a real UA, so we assert on the text of the block itself rather than computed style.
const cssPath = join(dirname(fileURLToPath(import.meta.url)), 'global.css')
const css = readFileSync(cssPath, 'utf-8')

describe('global.css prefers-reduced-motion', () => {
  it('defines a reduced-motion media block covering every animation system', () => {
    const match = css.match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/)
    expect(match).not.toBeNull()

    const block = match![0]
    expect(block).toContain('.card-enter')
    expect(block).toContain('.att-bounce')
    expect(block).toContain('view-transition')
  })
})

describe('global.css list motion', () => {
  it('keeps every .list-motion rule inside the no-preference block', () => {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '')
    const block = stripped.match(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/)
    expect(block).not.toBeNull()

    const outside = stripped.replace(block![0], '')
    expect(block![0]).toContain('.list-motion')
    expect(outside).not.toContain('.list-motion')
  })
})

describe('global.css button cursor', () => {
  it('gives every enabled button the pointer, in the base layer so utilities still override it', () => {
    const match = css.match(/@layer base \{[\s\S]*?\n\}/)
    expect(match).not.toBeNull()
    expect(match![0]).toMatch(/button:not\(:disabled\)[\s\S]*cursor: pointer/)
  })
})

// Error text sits straight on the page background and on cards. Plain red is 4.42:1 on the light
// background, under the 4.5:1 that 13px text needs, and one flat red cannot serve both themes, so
// red-ink carries the per-theme value (like gold-ink). A visual diff does not fail on contrast.
describe('global.css ink tokens', () => {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '')

  function declarationsOf(header: string): Map<string, string> {
    const opening = new RegExp(`\\r?\\n${header.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{\\r?\\n`).exec(stripped)
    if (!opening) throw new Error(`global.css has no "${header} {" block`)
    const start = opening.index
    const end = stripped.indexOf('\n}', start)
    const block = stripped.slice(start, end)
    return new Map([...block.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.trim()]))
  }

  const theme = { light: declarationsOf('@theme'), dark: declarationsOf('.dark') }

  function resolve(mode: 'light' | 'dark', name: string): string {
    const value = theme[mode].get(name) ?? theme.light.get(name)
    if (value === undefined) throw new Error(`${name} is not declared for ${mode}`)
    const alias = value.match(/^var\((--[\w-]+)\)$/)
    return alias ? resolve(mode, alias[1]) : value
  }

  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const channel = parseInt(hex.slice(i, i + 2), 16) / 255
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }

  function contrast(foreground: string, background: string): number {
    const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
    return (lighter + 0.05) / (darker + 0.05)
  }

  it.each(
    ['--color-red-ink', '--color-green-ink', '--color-gold-ink', '--color-orange-ink'].flatMap((ink) =>
      (['light', 'dark'] as const).flatMap((mode) => (['background', 'card'] as const).map((surface) => [ink, mode, surface] as const)),
    ),
  )('%s, %s: clears 4.5:1 on --color-%s', (ink, mode, surface) => {
    const ratio = contrast(resolve(mode, ink), resolve(mode, `--color-${surface}`))
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })

  // Status chips paint the ink on a tint of its own hue over the card (e.g. bg-green/15 text-green-ink).
  function over(fg: string, bg: string, alpha: number): string {
    const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
    return '#' + [1, 3, 5].map((i) => Math.round(channel(fg, i) * alpha + channel(bg, i) * (1 - alpha)).toString(16).padStart(2, '0')).join('')
  }

  it.each(
    ([['--color-green-ink', '--color-green', 0.15], ['--color-gold-ink', '--color-gold', 0.2], ['--color-red-ink', '--color-red', 0.15]] as const).flatMap(
      ([ink, hue, alpha]) => (['light', 'dark'] as const).map((mode) => [ink, mode, hue, alpha] as const),
    ),
  )('%s, %s: clears 4.5:1 on its %s tint chip', (ink, mode, hue, alpha) => {
    const ground = over(resolve(mode, hue), resolve(mode, '--color-card'), alpha)
    expect(contrast(resolve(mode, ink), ground)).toBeGreaterThanOrEqual(4.5)
  })

  // A field's outline is the only thing that marks it as a field (WCAG 1.4.11: 3:1).
  it.each((['light', 'dark'] as const).flatMap((mode) => (['background', 'card'] as const).map((surface) => [mode, surface] as const)))(
    '--color-input, %s: clears 3:1 on --color-%s',
    (mode, surface) => {
      expect(contrast(resolve(mode, '--color-input'), resolve(mode, `--color-${surface}`))).toBeGreaterThanOrEqual(3)
    },
  )

  // The active Going / Maybe / Can't buttons: label on a solid fill.
  it.each(
    ([['#FFFFFF', '--color-green-dark'], ['--color-gold-foreground', '--color-gold'], ['#FFFFFF', '--color-red-dark']] as const).flatMap(
      ([ink, fill]) => (['light', 'dark'] as const).map((mode) => [ink, fill, mode] as const),
    ),
  )('active attendance: %s on %s, %s, clears 4.5:1', (ink, fill, mode) => {
    const fg = ink.startsWith('#') ? ink : resolve(mode, ink)
    expect(contrast(fg, resolve(mode, fill))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('global.css focus fallback', () => {
  it('gives raw buttons and links a focus-visible outline in the base layer', () => {
    const match = css.match(/@layer base \{[\s\S]*?\n\}/)
    expect(match![0]).toMatch(/button[\s\S]*:focus-visible \{\s*outline: 2px solid var\(--color-ring\)/)
  })
})
