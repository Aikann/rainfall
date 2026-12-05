import { describe, expect, it } from 'vitest'
import { parseRoute, routeHref, sameRoute, tabOf, type Route } from './router'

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

describe('sameRoute', () => {
  it('compares screen and view', () => {
    expect(sameRoute({ name: 'home' }, { name: 'home' })).toBe(true)
    expect(sameRoute({ name: 'history', view: 'month' }, { name: 'history', view: 'year' })).toBe(
      false,
    )
  })
})
