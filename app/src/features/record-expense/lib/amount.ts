/** The server's limit: € 10,000. */
export const MAX_EXPENSE_CENTS = 1_000_000

const EUROS = /^\d+([.,]\d{1,2})?$/

export function parseExpenseAmount(text: string): number | null {
  const trimmed = text.trim()
  if (!EUROS.test(trimmed)) return null
  const cents = Math.round(Number(trimmed.replace(',', '.')) * 100)
  return cents >= 1 && cents <= MAX_EXPENSE_CENTS ? cents : null
}

export function formatExpenseAmount(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}
