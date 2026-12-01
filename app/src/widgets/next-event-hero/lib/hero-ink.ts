const MIN_WHITE_CONTRAST = 3

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function heroInk(color: string | undefined): 'light' | 'dark' {
  if (!color) return 'light'
  const whiteContrast = 1.05 / (luminance(color) + 0.05)
  return whiteContrast >= MIN_WHITE_CONTRAST ? 'light' : 'dark'
}
