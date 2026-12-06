import { describe, expect, it } from 'vitest'
import { REFERENCE_TOWN_COUNT } from './france.svelte'
import { REFERENCE_TOWNS } from './reference-towns'

type Box = { south: number; north: number; west: number; east: number }
const MAINLAND: Box = { south: 42.3, north: 51.1, west: -4.8, east: 8.3 }
const CORSICA: Box = { south: 41.3, north: 43.1, west: 8.5, east: 9.6 }
const inside = (box: Box, lat: number, lon: number) =>
  lat >= box.south && lat <= box.north && lon >= box.west && lon <= box.east

describe('reference towns', () => {
  it('lists as many towns as the sentences say, each once', () => {
    expect(REFERENCE_TOWNS).toHaveLength(REFERENCE_TOWN_COUNT)
    expect(new Set(REFERENCE_TOWNS.map((t) => t.name)).size).toBe(REFERENCE_TOWN_COUNT)
  })

  it('stays in mainland France and Corsica', () => {
    for (const { name, latitude: lat, longitude: lon } of REFERENCE_TOWNS) {
      expect(inside(MAINLAND, lat, lon) || inside(CORSICA, lat, lon), name).toBe(true)
    }
  })

  it('covers the thirteen regions', () => {
    const regions = new Set(REFERENCE_TOWNS.map((t) => t.region.split(', ').at(-1)))
    expect(regions.size).toBe(13)
  })
})
