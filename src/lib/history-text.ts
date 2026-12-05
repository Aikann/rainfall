/** French sentences of the history screens, kept pure for testing. */
import type { Comparison } from './domain'
import { formatAmount } from './format'

/** How a period compares with the previous one, for the tone of the comparison. */
export type ComparisonTone = 'more' | 'less' | 'same' | 'unknown'

export type ComparisonText = { text: string; tone: ComparisonTone }

/**
 * The comparison under a total: "12 mm de moins qu’en novembre 2025",
 * "3,5 mm de plus qu’en 2025 à la même date", "Autant qu’en novembre 2025",
 * or "Pas de relevé en novembre 2025". `previousName` follows "en":
 * `novembre 2025`. `null` when the current period itself is unknown.
 */
export function comparisonText(
  comparison: Comparison,
  previousName: string,
): ComparisonText | null {
  if (comparison.previous.totalMm === null) {
    return { text: `Pas de relevé en ${previousName}`, tone: 'unknown' }
  }
  const mm = comparison.differenceMm
  if (mm === null) return null
  if (mm === 0) return { text: `Autant qu’en ${previousName}`, tone: 'same' }
  const amount = `${formatAmount(Math.abs(mm))} mm`
  return mm > 0
    ? { text: `${amount} de plus qu’en ${previousName}`, tone: 'more' }
    : { text: `${amount} de moins qu’en ${previousName}`, tone: 'less' }
}
