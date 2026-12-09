/** Shared by the Next Up hero and the event date chit. Every hero text is small somewhere (13px meta, 12px tag), so all of it must clear the 4.5:1 floor. */
const MIN_CONTRAST = 4.5
const WHITE = '#FFFFFF'
const DARK_INK = '#1D1B17'
/** The brand green, the ground when the event type has no colour. Green does not move in dark mode. */
const BRAND_GREEN = '#249E6C'

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
}

function toHex(rgb: number[]): string {
  return '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase()
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (lighter + 0.05) / (darker + 0.05)
}

/** `amount` of black mixed in, the same sRGB mix `color-mix(in srgb, … , black)` makes. */
function darken(hex: string, amount: number): string {
  return toHex(channels(hex).map((c) => c * (1 - amount)))
}

export interface HeroColors {
  /** The text and icon colour on the whole card. */
  ink: string
  /** What the tints (tag, unchosen answers, lineup toggle, glow) mix in: away from the ink, so a
   *  tint only ever raises the text's contrast. */
  wash: string
  /** The gradient's two stops; `from` is the lighter, so it is the one the ink is measured on. */
  from: string
  to: string
}

/**
 * The hero's ground and ink for an event type colour. White ink sits on the colour darkened by 20%
 * (the brand green becomes green-dark, #1D7F57), which every palette colour with white ink clears
 * 4.5:1 on. A colour too light for that (gold, orange) keeps its own hue under dark ink, and its
 * gradient darkens by only 10% so the ink still clears 4.5:1 at the far corner.
 */
export function heroColors(color: string | undefined): HeroColors {
  const base = (color ?? BRAND_GREEN).toUpperCase()
  const dark = darken(base, 0.2)
  if (contrast(WHITE, dark) >= MIN_CONTRAST) {
    return { ink: WHITE, wash: '#000000', from: dark, to: darken(dark, 0.2) }
  }
  return { ink: DARK_INK, wash: WHITE, from: base, to: darken(base, 0.1) }
}

/** The share of the event type colour in its text colour; the rest is the theme's foreground. */
export const TYPE_INK_SHARE = 55

/**
 * Text in an event type's colour on a card, readable in both themes: the colour mixed toward the
 * theme foreground (near-black in light, cream in dark), which clears 4.5:1 for every palette colour
 * on its own 8% tint (hero-ink.test).
 */
export function typeInk(color: string): string {
  return `color-mix(in srgb, ${color} ${TYPE_INK_SHARE}%, var(--color-foreground))`
}
