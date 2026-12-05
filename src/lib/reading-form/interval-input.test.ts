import { describe, expect, it } from 'vitest'
import { inputValueOf, instantFromInput } from './interval-input'

describe('interval inputs', () => {
  const stored = '2026-04-07T08:10:35+02:00'

  it('show a stored instant to the minute', () => {
    expect(inputValueOf(stored)).toBe('2026-04-07T08:10')
    expect(inputValueOf(undefined)).toBe('')
  })

  it('keep the exact stored instant when the field is unchanged (no overlap by seconds)', () => {
    expect(instantFromInput('2026-04-07T08:10', stored)).toBe(stored)
  })

  it('use the typed local time when the field changed', () => {
    expect(instantFromInput('2026-04-07T09:00', stored)).toBe('2026-04-07T09:00:00+02:00')
  })

  it('return null for an empty field', () => {
    expect(instantFromInput('', stored)).toBeNull()
  })
})
