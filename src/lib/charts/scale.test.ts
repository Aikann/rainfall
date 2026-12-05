import { describe, expect, it } from 'vitest'
import { barPercent, chartMax, niceScale } from './scale'

describe('chart scale', () => {
  it('draws 2 or 3 guide lines at round values, the top one above the highest bar', () => {
    expect(niceScale(18.5)).toEqual({ top: 20, ticks: [10, 20] })
    expect(niceScale(21)).toEqual({ top: 30, ticks: [10, 20, 30] })
    expect(niceScale(3)).toEqual({ top: 6, ticks: [2, 4, 6] })
    expect(niceScale(0)).toEqual({ top: 6, ticks: [2, 4, 6] })
    expect(niceScale(112)).toEqual({ top: 150, ticks: [50, 100, 150] })
    expect(niceScale(9.5)).toEqual({ top: 10, ticks: [5, 10] })
    expect(niceScale(40)).toEqual({ top: 40, ticks: [20, 40] })
    expect(niceScale(NaN)).toEqual({ top: 6, ticks: [2, 4, 6] })
    expect(niceScale(Infinity)).toEqual({ top: 6, ticks: [2, 4, 6] })
  })

  it('turns values into bar heights', () => {
    expect(barPercent(10, 20)).toBe(50)
    expect(barPercent(30, 20)).toBe(100)
    expect(barPercent(1, 0)).toBe(0)
  })

  it('fits every series, estimates included', () => {
    expect(chartMax([{ values: [3, 'unknown', 7.5] }, { values: ['future', null, 2] }])).toBe(7.5)
    expect(chartMax([{ values: ['unknown', null] }])).toBe(0)
    expect(chartMax([])).toBe(0)
  })
})
