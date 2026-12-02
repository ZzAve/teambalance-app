export function validatePositionLabel(value: string): string | null {
  if (value.trim().length === 0) return 'A label is required.'
  return null
}
