/** Helpers for the bar charts' vertical scale. */
import type { ChartGroup } from './types'

export type Scale = {
  /** Top of the axis, in mm. */
  top: number
  /** Values of the horizontal guide lines, bottom to top; the last one is `top`. */
  ticks: number[]
}

const MAX_TICKS = 3

/**
 * A readable vertical scale: 2 or 3 guide lines at round values (1, 2 or 5
 * × 10ⁿ apart), the top one at or above `max` (and at least `minimum`).
 */
export function niceScale(max: number, minimum = 5): Scale {
  const target = Number.isFinite(max) ? Math.max(max, minimum) : minimum
  let magnitude = 10 ** Math.floor(Math.log10(target / MAX_TICKS))
  for (;;) {
    for (const unit of [1, 2, 5]) {
      const step = unit * magnitude
      const count = Math.ceil(target / step - 1e-9)
      if (count <= MAX_TICKS) {
        const ticks = Array.from({ length: count }, (_, i) => Number(((i + 1) * step).toFixed(6)))
        return { top: ticks[ticks.length - 1], ticks }
      }
    }
    magnitude *= 10
  }
}

/** Highest amount of a chart, every series included (bars and marks). */
export function chartMax(groups: readonly Pick<ChartGroup, 'values'>[]): number {
  return Math.max(0, ...groups.flatMap((g) => g.values.map((v) => (typeof v === 'number' ? v : 0))))
}

/** Height of a bar as a percentage of the chart (0–100). */
export function barPercent(value: number, top: number): number {
  return top <= 0 ? 0 : Math.min(100, (value / top) * 100)
}
