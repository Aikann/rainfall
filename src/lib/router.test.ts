import { describe, expect, it } from 'vitest'
import { hrefs, parseRoute, routeHref, sameRoute, tabOf, type Route } from './router'

describe('parseRoute', () => {
  it('treats an empty hash as home', () => {
    expect(parseRoute('')).toEqual({ name: 'home' })
    expect(parseRoute('#')).toEqual({ name: 'home' })
    expect(parseRoute('#/')).toEqual({ name: 'home' })
  })

  it('recognises every screen', () => {
    expect(parseRoute('#/welcome')).toEqual({ name: 'welcome' })
    expect(parseRoute('#/new')).toEqual({ name: 'new' })
    expect(parseRoute('#/readings')).toEqual({ name: 'readings' })
    expect(parseRoute('#/readings/abc-123')).toEqual({ name: 'edit', id: 'abc-123' })
    expect(parseRoute('#/readings/abc/extra')).toEqual({ name: 'home' })
    expect(parseRoute('#/settings')).toEqual({ name: 'settings' })
  })

  it('opens the month view of the history by default', () => {
    expect(parseRoute('#/history')).toEqual({ name: 'history', view: 'month' })
    expect(parseRoute('#/history/month')).toEqual({ name: 'history', view: 'month' })
    expect(parseRoute('#/history/year')).toEqual({ name: 'history', view: 'year' })
  })

  it('tolerates a missing leading slash, a missing # and trailing slashes', () => {
    expect(parseRoute('#settings')).toEqual({ name: 'settings' })
    expect(parseRoute('/readings/')).toEqual({ name: 'readings' })
    expect(parseRoute('#/history/year/')).toEqual({ name: 'history', view: 'year' })
  })

  it('sends unknown or malformed hashes home', () => {
    expect(parseRoute('#/nowhere')).toEqual({ name: 'home' })
    expect(parseRoute('#/history/week')).toEqual({ name: 'home' })
    expect(parseRoute('#/history/year/extra')).toEqual({ name: 'home' })
    expect(parseRoute('#/history/month/2026-13')).toEqual({ name: 'home' })
    expect(parseRoute('#/history/year/2026/x')).toEqual({ name: 'home' })
  })

  it('opens a given month or year of the history', () => {
    expect(parseRoute('#/history/month/2026-11')).toEqual({
      name: 'history',
      view: 'month',
      period: '2026-11',
    })
    expect(parseRoute('#/history/year/2025')).toEqual({
      name: 'history',
      view: 'year',
      period: '2025',
    })
    expect(parseRoute('#/settings/extra')).toEqual({ name: 'home' })
    expect(parseRoute('#/Settings')).toEqual({ name: 'home' })
  })
})

describe('routeHref', () => {
  const routes: Route[] = [
    { name: 'welcome' },
    { name: 'home' },
    { name: 'new' },
    { name: 'history', view: 'month' },
    { name: 'history', view: 'year' },
    { name: 'history', view: 'month', period: '2026-11' },
    { name: 'backup' },
    { name: 'setup-code' },
    { name: 'history', view: 'year', period: '2025' },
    { name: 'readings' },
    { name: 'edit', id: 'abc-123' },
    { name: 'settings' },
  ]

  it('round-trips through parseRoute', () => {
    for (const route of routes) expect(parseRoute(routeHref(route))).toEqual(route)
  })

  it('builds readable hashes', () => {
    expect(routeHref({ name: 'home' })).toBe('#/')
    expect(routeHref({ name: 'history', view: 'year' })).toBe('#/history/year')
  })
})

describe('tabOf', () => {
  it('highlights a tab only on tabbed screens', () => {
    expect(tabOf({ name: 'home' })).toBe('home')
    expect(tabOf({ name: 'history', view: 'year' })).toBe('history')
    expect(tabOf({ name: 'readings' })).toBe('readings')
    expect(tabOf({ name: 'new' })).toBeNull()
    expect(tabOf({ name: 'settings' })).toBeNull()
    expect(tabOf({ name: 'welcome' })).toBeNull()
  })
})

describe('Open-Meteo routes', () => {
  it('opens the towns, a town and the searches', () => {
    expect(parseRoute('#/elsewhere')).toEqual({ name: 'elsewhere' })
    expect(parseRoute('#/elsewhere/add')).toEqual({ name: 'add-place' })
    expect(parseRoute('#/settings/home')).toEqual({ name: 'home-place' })
    // Comes back where it was opened from.
    expect(parseRoute(hrefs.homePlace('#/elsewhere'))).toEqual({
      name: 'home-place',
      back: '#/elsewhere',
    })
    expect(parseRoute(hrefs.homePlace('#/history/year/2025'))).toEqual({
      name: 'home-place',
      back: '#/history/year/2025',
    })
    // Never an outside address nor a loop.
    expect(parseRoute('#/settings/home/https%3A%2F%2Fexample.com')).toEqual({ name: 'home-place' })
    expect(parseRoute(`#/settings/home/${encodeURIComponent('#/settings/home')}`)).toEqual({
      name: 'home-place',
    })
    const brest = {
      name: 'Brest',
      region: 'Finistère, Bretagne',
      latitude: 48.39,
      longitude: -4.49,
    }
    expect(routeHref({ name: 'place', place: brest })).toBe(
      '#/elsewhere/48.39,-4.49/Brest/Finist%C3%A8re%2C%20Bretagne',
    )
    expect(parseRoute(routeHref({ name: 'place', place: brest }))).toEqual({
      name: 'place',
      place: brest,
    })
    expect(parseRoute('#/elsewhere/48.39,-4.49')).toEqual({
      name: 'place',
      place: { latitude: 48.39, longitude: -4.49 },
    })
  })

  it('refuses malformed towns', () => {
    expect(parseRoute('#/elsewhere/brest')).toEqual({ name: 'home' })
    expect(parseRoute('#/elsewhere/95,2')).toEqual({ name: 'home' })
    expect(parseRoute('#/elsewhere/48,2/a/b/c')).toEqual({ name: 'home' })
  })

  it('opens the history of a town, by year or by month', () => {
    const brest = { latitude: 48.39, longitude: -4.49, name: 'Brest', region: 'Bretagne' }
    const routes: Route[] = [
      { name: 'place-history', place: brest, view: 'year' },
      { name: 'place-history', place: brest, view: 'year', period: '1985' },
      { name: 'place-history', place: brest, view: 'month', period: '2024-02' },
      { name: 'place-history', place: { latitude: 1, longitude: 2 }, view: 'month' },
    ]
    for (const route of routes) expect(parseRoute(routeHref(route))).toEqual(route)
    expect(hrefs.placeHistory(brest)).toBe('#/elsewhere/history/year/48.39,-4.49/Brest/Bretagne')
    expect(hrefs.placeHistory(brest, 'month', '2024-02')).toBe(
      '#/elsewhere/history/month/2024-02/48.39,-4.49/Brest/Bretagne',
    )
    expect(tabOf(routes[0]!)).toBe('elsewhere')
  })

  it('sends a malformed town history home', () => {
    expect(parseRoute('#/elsewhere/history')).toEqual({ name: 'home' })
    expect(parseRoute('#/elsewhere/history/year')).toEqual({ name: 'home' })
    expect(parseRoute('#/elsewhere/history/week/48,2')).toEqual({ name: 'home' })
    expect(parseRoute('#/elsewhere/history/year/2024-02/48,2')).toEqual({ name: 'home' })
    expect(parseRoute('#/elsewhere/history/month/2024-13/48,2')).toEqual({ name: 'home' })
    expect(parseRoute('#/elsewhere/history/year/2024/brest')).toEqual({ name: 'home' })
  })

  it('keeps the Ailleurs tab on its screens', () => {
    expect(tabOf({ name: 'elsewhere' })).toBe('elsewhere')
    expect(tabOf({ name: 'add-place' })).toBe('elsewhere')
    expect(tabOf({ name: 'place', place: { latitude: 1, longitude: 2 } })).toBe('elsewhere')
    expect(tabOf({ name: 'home-place' })).toBeNull()
  })
})

describe('sameRoute', () => {
  it('compares screen and view', () => {
    expect(sameRoute({ name: 'home' }, { name: 'home' })).toBe(true)
    expect(sameRoute({ name: 'history', view: 'month' }, { name: 'history', view: 'year' })).toBe(
      false,
    )
  })
})
