import { describe, expect, it } from 'vitest'
import type { Comparison } from './domain'
import { comparisonSentence, formatDifference } from './history-text'

const period = (totalMm: number | null) => ({ from: '', to: '', totalMm, rainyDays: null })
const comparison = (current: number | null, previous: number | null): Comparison => ({
  current: period(current),
  previous: period(previous),
  differenceMm: current !== null && previous !== null ? current - previous : null,
})

describe('history sentences', () => {
  it('signs differences', () => {
    expect(formatDifference(12)).toBe('+12 mm')
    expect(formatDifference(-3.5)).toBe('−3,5 mm')
    expect(formatDifference(0)).toBe('autant')
  })

  it('compares with the previous period', () => {
    expect(comparisonSentence(comparison(20, 8), 'novembre 2025')).toBe(
      '+12 mm par rapport à novembre 2025',
    )
    expect(comparisonSentence(comparison(8, 8), 'novembre 2025')).toBe('Autant qu’en novembre 2025')
    expect(comparisonSentence(comparison(8, null), 'novembre 2025')).toBe(
      'Pas de relevé en novembre 2025',
    )
    expect(comparisonSentence(comparison(null, 8), 'novembre 2025')).toBeNull()
  })
})
