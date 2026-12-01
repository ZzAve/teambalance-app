const AMOUNT = /(?<![\d.,/-])(\d{1,5})\s?[.,]\s?(\d{2})(?![.,/-]?\d)(?!\s?%)/g

const FINAL_TOTAL = /te betalen|totaal te|eindtotaal|grand total|amount due|total due|balance due|total payable|total amount|tota+l.{0,12}(incl|round|afgerond)|net+ tota+l/
const TOTAL = /tota+l|totaa+l/
const CARD_PAYMENT = /\bpin\b|pinnen|pinbetaling|betaald|maestro|v ?pay|mastercard|\bvisa\b|debit|credit card|bankpas|\bkaart\b/
const NOT_THE_TOTAL = /sub ?tota|excl|btw|b\.t\.w|\bvat\b|\bgst\b|\btax\b|korting|discount|saving|bespaar|voordeel|\bqty\b|quantity|items?\b|artikelen|aantal|wisselgeld|\bchange\b|contant|\bcash\b|retour|punten|points/

function wordsOf(line: string): string {
  return line.toLowerCase().replace(/0/g, 'o').replace(/[1|!]/g, 'l')
}

function amountsIn(line: string): number[] {
  return [...line.matchAll(AMOUNT)].map((m) => Number(m[1]) * 100 + Number(m[2]))
}

function rankOf(line: string): number {
  const words = wordsOf(line)
  if (FINAL_TOTAL.test(words) && !/excl/.test(words)) return 3
  if (NOT_THE_TOTAL.test(words)) return 0
  if (TOTAL.test(words)) return 2
  return CARD_PAYMENT.test(words) ? 1 : 0
}

export function receiptTotal(text: string): number | null {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const timesSeen = new Map<number, number>()
  for (const cents of lines.flatMap(amountsIn)) timesSeen.set(cents, (timesSeen.get(cents) ?? 0) + 1)
  const repeated = (cents: number) => (timesSeen.get(cents) ?? 0) > 1

  let best: { rank: number; cents: number } | undefined
  lines.forEach((line, i) => {
    const rank = rankOf(line)
    if (rank === 0) return
    const cents = amountsIn(line).at(-1) ?? amountsIn(lines[i + 1] ?? '').at(0)
    if (!cents) return
    const better =
      !best || rank > best.rank || (rank === best.rank && (repeated(cents) !== repeated(best.cents) ? repeated(cents) : cents > best.cents))
    if (better) best = { rank, cents }
  })
  if (best) return best.cents

  const repeatedAmounts = [...timesSeen.keys()].filter((cents) => cents > 0 && repeated(cents))
  return repeatedAmounts.length > 0 ? Math.max(...repeatedAmounts) : null
}
