import { describe, expect, it } from 'vitest'
import { barPercent, niceMax } from './scale'

describe('chart scale', () => {
  it('rounds the top of the axis up to a nice value', () => {
    expect(niceMax(3)).toBe(5)
    expect(niceMax(18.5)).toBe(20)
    expect(niceMax(21)).toBe(25)
    expect(niceMax(112)).toBe(200)
    expect(niceMax(0)).toBe(5)
  })

  it('turns values into bar heights', () => {
    expect(barPercent(10, 20)).toBe(50)
    expect(barPercent(30, 20)).toBe(100)
    expect(barPercent(1, 0)).toBe(0)
  })
})
