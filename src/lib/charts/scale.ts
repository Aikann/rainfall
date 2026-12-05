/** Helpers for the bar charts' vertical scale. */

/** A "nice" top for the axis (1, 2, 2.5 or 5 × 10ⁿ) at or above `max`; at least `minimum`. */
export function niceMax(max: number, minimum = 5): number {
  const target = Math.max(max, minimum)
  const magnitude = 10 ** Math.floor(Math.log10(target))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * magnitude >= target) return step * magnitude
  }
  return 10 * magnitude
}

/** Height of a bar as a percentage of the chart (0–100). */
export function barPercent(value: number, top: number): number {
  return top <= 0 ? 0 : Math.min(100, (value / top) * 100)
}
