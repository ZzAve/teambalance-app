export function parseInviteToken(input: string): string {
  const trimmed = input.trim()
  const marker = '/invite/'
  const idx = trimmed.indexOf(marker)
  const raw = idx === -1 ? trimmed : trimmed.slice(idx + marker.length)
  return raw.split(/[?#]/)[0].replace(/\/+$/, '').trim()
}
