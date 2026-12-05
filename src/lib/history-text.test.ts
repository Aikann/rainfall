import { describe, expect, it } from 'vitest'
import type { Comparison } from './domain'
import { comparisonText } from './history-text'

const period = (totalMm: number | null) => ({ from: '', to: '', totalMm, rainyDays: null })
const comparison = (current: number | null, previous: number | null): Comparison => ({
  current: period(current),
  previous: period(previous),
  differenceMm: current !== null && previous !== null ? current - previous : null,
})

describe('history comparison', () => {
  it('says how much more or less it rained', () => {
    expect(comparisonText(comparison(20, 8), 'novembre 2025')).toEqual({
      text: '12 mm de plus qu’en novembre 2025',
      tone: 'more',
    })
    expect(comparisonText(comparison(5, 8.5), '2025 à la même date')).toEqual({
      text: '3,5 mm de moins qu’en 2025 à la même date',
      tone: 'less',
    })
    expect(comparisonText(comparison(8, 8), 'novembre 2025')).toEqual({
      text: 'Autant qu’en novembre 2025',
      tone: 'same',
    })
  })

  it('never invents a figure for an unknown period', () => {
    expect(comparisonText(comparison(8, null), 'novembre 2025')).toEqual({
      text: 'Pas de relevé en novembre 2025',
      tone: 'unknown',
    })
    expect(comparisonText(comparison(null, 8), 'novembre 2025')).toBeNull()
  })
})
