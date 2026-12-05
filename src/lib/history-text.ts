/** French sentences of the history screens, kept pure for testing. */
import type { Comparison } from './domain'
import { formatAmount } from './format'

/** `+12 mm`, `−3,5 mm`, `autant` (typographic minus). */
export function formatDifference(mm: number): string {
  if (mm === 0) return 'autant'
  return `${mm > 0 ? '+' : '−'}${formatAmount(Math.abs(mm))} mm`
}

/**
 * The comparison line under a total: "+12 mm par rapport à novembre 2025",
 * "Autant qu’en novembre 2025", or "Pas de relevé en novembre 2025".
 * `previousName` is the previous period after "en"/"à": `novembre 2025`.
 */
export function comparisonSentence(comparison: Comparison, previousName: string): string | null {
  if (comparison.previous.totalMm === null) return `Pas de relevé en ${previousName}`
  if (comparison.differenceMm === null) return null
  if (comparison.differenceMm === 0) return `Autant qu’en ${previousName}`
  return `${formatDifference(comparison.differenceMm)} par rapport à ${previousName}`
}
