/** Data of the bar charts (pure, shared by the chart and the screens). */

/**
 * A value: an amount in mm (0 draws no bar), or a day/month without its
 * own amount: `unknown` (no reading, dotted), `multi-day` (inside a
 * multi-day reading, light band), `future` (nothing drawn), `null` (no
 * value at all, e.g. no estimate yet: nothing drawn).
 */
export type ChartValue = number | 'unknown' | 'multi-day' | 'future' | null

export type ChartSeries = {
  /** Column name in the table read by screen readers. */
  name: string
  color: string
  /** Marks the series' bars (`data-series`), e.g. for tests. */
  id?: string
  /**
   * `bar` (default): one bar per group, side by side with the other bars.
   * `mark`: a horizontal line across the whole group, at the value's height.
   */
  kind?: 'bar' | 'mark'
}

export type ChartGroup = {
  /** Axis label (`J`, `15`…); empty to leave a tick unlabelled. */
  label: string
  /** Full name for screen readers (`janvier`, `15 novembre`). */
  longLabel: string
  /** One value per series. */
  values: ChartValue[]
}
