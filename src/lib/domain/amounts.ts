/**
 * Millimetre arithmetic. Amounts have 0.1 mm precision; sums are computed in
 * tenths of a millimetre so that, e.g., 0.3 + 0.7 is exactly 1.
 */

/** Rounds an amount to 0.1 mm. */
export function roundMm(mm: number): number {
  return Math.round(mm * 10) / 10
}

/** Sums amounts exactly at 0.1 mm precision. */
export function sumMm(amounts: Iterable<number>): number {
  let tenths = 0
  for (const mm of amounts) tenths += Math.round(mm * 10)
  return tenths / 10
}
