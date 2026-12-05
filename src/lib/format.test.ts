import { describe, expect, it } from 'vitest'
import {
  clampAmount,
  formatAmount,
  formatLongDate,
  formatDateTime,
  formatDayCount,
  formatInterval,
  formatMoment,
  formatMomentAfterDe,
  formatMonthYear,
  formatTime,
  formatWeekdayAndDay,
  fromDatetimeLocal,
  toDatetimeLocal,
  parseAmount,
  roundAmount,
  stepAmount,
} from './format'

describe('formatAmount', () => {
  it('uses a decimal comma', () => {
    expect(formatAmount(6.5)).toBe('6,5')
    expect(formatAmount(0.1)).toBe('0,1')
  })

  it('drops a useless ",0"', () => {
    expect(formatAmount(14)).toBe('14')
    expect(formatAmount(0)).toBe('0')
  })

  it('shows at most one decimal', () => {
    expect(formatAmount(2.25)).toBe('2,3')
    expect(formatAmount(0.1 + 0.2)).toBe('0,3')
  })

  it('separates thousands with a narrow no-break space', () => {
    expect(formatAmount(1234.5)).toBe('1\u202f234,5')
  })
})

describe('parseAmount', () => {
  it('accepts a comma or a dot', () => {
    expect(parseAmount('6,5')).toBe(6.5)
    expect(parseAmount('6.5')).toBe(6.5)
  })

  it('accepts integers, leading or trailing separators and spaces', () => {
    expect(parseAmount('12')).toBe(12)
    expect(parseAmount(' 3 ')).toBe(3)
    expect(parseAmount('4,')).toBe(4)
    expect(parseAmount(',5')).toBe(0.5)
    expect(parseAmount('1 234,5')).toBe(1234.5)
  })

  it('rounds to one decimal', () => {
    expect(parseAmount('2,26')).toBe(2.3)
  })

  it('rejects anything that is not a non-negative number', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount(',')).toBeNull()
    expect(parseAmount('-1')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('1,2,3')).toBeNull()
    expect(parseAmount('1e3')).toBeNull()
  })
})

describe('stepAmount', () => {
  it('adds and removes half millimetres', () => {
    expect(stepAmount(6, 0.5)).toBe(6.5)
    expect(stepAmount(6.5, -0.5)).toBe(6)
  })

  it('never goes below zero', () => {
    expect(stepAmount(0, -0.5)).toBe(0)
    expect(stepAmount(0.3, -0.5)).toBe(0)
  })

  it('respects an upper bound', () => {
    expect(stepAmount(9.8, 0.5, 0, 10)).toBe(10)
  })

  it('does not accumulate float noise', () => {
    let value = 0
    for (let i = 0; i < 7; i++) value = stepAmount(value, 0.1)
    expect(value).toBe(0.7)
  })
})

describe('clampAmount and roundAmount', () => {
  it('clamp to the range and round to 0.1', () => {
    expect(clampAmount(-3)).toBe(0)
    expect(clampAmount(5.55)).toBe(5.6)
    expect(roundAmount(0.1 + 0.2)).toBe(0.3)
  })
})

describe('dates', () => {
  const date = new Date('2026-12-03T10:00:00Z')

  it('formats a long French date with a capital letter', () => {
    expect(formatLongDate(date, 'Europe/Paris')).toBe('Jeudi 3 décembre')
  })

  it('formats a month and year', () => {
    expect(formatMonthYear(date, 'Europe/Paris')).toBe('Décembre 2026')
  })
})

describe('moments and dates', () => {
  const now = new Date(2026, 11, 5, 9, 30) // Saturday 5 December 2026, 9:30

  it('writes times the French spoken way', () => {
    expect(formatTime(new Date(2026, 0, 1, 8, 5))).toBe('8 h 05')
    expect(formatTime(new Date(2026, 0, 1, 14, 0))).toBe('14 h')
  })

  it('names a moment relative to now', () => {
    expect(formatMoment(new Date(2026, 11, 5, 7, 0), now)).toBe('aujourd’hui à 7 h')
    expect(formatMoment(new Date(2026, 11, 4, 18, 30), now)).toBe('hier à 18 h 30')
    expect(formatMoment(new Date(2026, 11, 1, 8, 10), now)).toBe('mardi à 8 h 10')
    expect(formatMoment(new Date(2026, 10, 20, 8, 0), now)).toBe('le 20 novembre à 8 h')
    expect(formatMoment(new Date(2025, 10, 20, 8, 0), now)).toBe('le 20 novembre 2025 à 8 h')
  })

  it('elides "de" before a vowel', () => {
    expect(formatMomentAfterDe(new Date(2026, 11, 5, 7, 0), now)).toBe('d’aujourd’hui à 7 h')
    expect(formatMomentAfterDe(new Date(2026, 11, 4, 18, 0), now)).toBe('d’hier à 18 h')
    expect(formatMomentAfterDe(new Date(2026, 11, 1, 8, 0), now)).toBe('de mardi à 8 h')
    expect(formatMomentAfterDe(new Date(2026, 10, 20, 8, 0), now)).toBe('du 20 novembre à 8 h')
  })

  it('formats full dates and list labels', () => {
    expect(formatDateTime(new Date(2026, 11, 1, 8, 10))).toBe('Mardi 1 décembre à 8 h 10')
    expect(formatWeekdayAndDay(new Date(2026, 11, 1, 8, 10))).toBe('Mardi 1')
    expect(formatDayCount(1)).toBe('1 jour')
    expect(formatDayCount(3)).toBe('3 jours')
  })

  it('writes a reading interval in full', () => {
    expect(formatInterval(new Date(2026, 11, 1, 7, 45), new Date(2026, 11, 2, 8, 10))).toBe(
      'du mardi 1 à 7 h 45 au mercredi 2 à 8 h 10',
    )
    expect(formatInterval(new Date(2026, 10, 30, 8, 0), new Date(2026, 11, 2, 8, 0))).toBe(
      'du lundi 30 novembre à 8 h au mercredi 2 décembre à 8 h',
    )
    expect(formatInterval(new Date(2026, 11, 2, 7, 45), new Date(2026, 11, 2, 18, 0))).toBe(
      'le mercredi 2, de 7 h 45 à 18 h',
    )
  })

  it('round-trips datetime-local input values in local time', () => {
    const date = new Date(2026, 2, 29, 8, 5)
    expect(toDatetimeLocal(date)).toBe('2026-03-29T08:05')
    expect(fromDatetimeLocal('2026-03-29T08:05')?.getTime()).toBe(date.getTime())
    expect(fromDatetimeLocal('')).toBeNull()
  })
})
