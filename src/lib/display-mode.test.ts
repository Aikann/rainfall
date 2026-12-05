import { describe, expect, it } from 'vitest'
import { detectDisplayMode } from './display-mode'

const media = (matches: boolean) => () => ({ matches })

describe('detectDisplayMode', () => {
  it('reports standalone when iOS says navigator.standalone', () => {
    expect(detectDisplayMode({ standalone: true }, media(false))).toBe('standalone')
  })

  it('reports standalone when the display-mode media query matches', () => {
    expect(detectDisplayMode({}, media(true))).toBe('standalone')
  })

  it('reports browser otherwise', () => {
    expect(detectDisplayMode({ standalone: false }, media(false))).toBe('browser')
  })
})
