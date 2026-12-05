import { describe, expect, it } from 'vitest'
import { daysBetween } from '../domain'
import { mergeFetched, planFetch, RECENT_MAX_AGE_MS } from './cache'

const today = '2026-12-05'
const now = Date.UTC(2026, 11, 5, 12)

/** A dry day for each day of the span, as Open-Meteo answers. */
const dry = (from: string, to: string) =>
  Object.fromEntries(daysBetween(from, to).map((day) => [day, 0]))

describe('weather cache', () => {
  it('fetches the archive and the recent days the first time', () => {
    expect(planFetch(undefined, '2026-01-01', '2026-12-10', today, now)).toEqual({
      history: { from: '2026-01-01', to: '2026-12-01' },
      recent: true,
    })
  })

  it('only fetches the recent days for the last week', () => {
    expect(planFetch(undefined, '2026-11-29', '2026-12-10', today, now)).toEqual({
      history: { from: '2026-11-29', to: '2026-12-01' },
      recent: true,
    })
    expect(planFetch(undefined, '2026-12-02', '2026-12-10', today, now)).toEqual({
      history: undefined,
      recent: true,
    })
  })

  it('fetches nothing again within the hour', () => {
    const cached = mergeFetched(
      undefined,
      {
        history: {
          from: '2026-01-01',
          to: '2026-12-01',
          rain: { ...dry('2026-01-01', '2026-12-01'), '2026-06-01': 2 },
        },
        recent: { ...dry('2026-12-02', '2026-12-03'), '2026-12-04': 1 },
      },
      today,
      now,
    )
    expect(cached.covered).toEqual([{ from: '2026-01-01', to: '2026-12-04' }])
    expect(planFetch(cached, '2026-01-01', '2026-12-10', today, now + 1000)).toEqual({
      history: undefined,
      recent: false,
    })
    expect(planFetch(cached, '2026-01-01', '2026-12-10', today, now + RECENT_MAX_AGE_MS)).toEqual({
      history: undefined,
      recent: true,
    })
  })

  it('fills the gap of the days since the last visit', () => {
    const cached = mergeFetched(
      undefined,
      {
        history: { from: '2026-01-01', to: '2026-11-20', rain: dry('2026-01-01', '2026-11-20') },
        recent: dry('2026-11-21', '2026-11-23'),
      },
      '2026-11-24',
      now - 11 * 86_400_000,
    )
    expect(planFetch(cached, '2026-01-01', '2026-12-10', today, now)).toEqual({
      history: { from: '2026-11-24', to: '2026-12-01' },
      recent: true,
    })
  })

  it('fetches the earlier months of a newly viewed year', () => {
    const cached = mergeFetched(
      undefined,
      {
        history: { from: '2026-01-01', to: '2026-12-01', rain: dry('2026-01-01', '2026-12-01') },
        recent: dry('2026-12-02', '2026-12-04'),
      },
      today,
      now,
    )
    expect(planFetch(cached, '2025-01-01', '2025-12-31', today, now)).toEqual({
      history: { from: '2025-01-01', to: '2025-12-31' },
      recent: false,
    })
    const both = mergeFetched(
      cached,
      { history: { from: '2025-01-01', to: '2025-12-31', rain: {} } },
      today,
      now,
    )
    // Spans that touch are joined.
    expect(both.covered).toEqual([{ from: '2025-01-01', to: '2026-12-04' }])
    const apart = mergeFetched(
      cached,
      { history: { from: '2024-03-01', to: '2024-03-31', rain: {} } },
      today,
      now,
    )
    expect(apart.covered).toEqual([
      { from: '2024-03-01', to: '2024-03-31' },
      { from: '2026-01-01', to: '2026-12-04' },
    ])
    expect(planFetch(both, '2025-01-01', '2025-12-31', today, now).history).toBeUndefined()
    // Before the archive starts, nothing can be fetched.
    expect(planFetch(cached, '2020-01-01', '2020-12-31', today, now).history).toBeUndefined()
  })

  it('fetches again the last days the archive has no value for yet', () => {
    // Open-Meteo answered nothing for 1 March (long ago) and from 29 November on.
    const rain = dry('2026-01-01', '2026-11-28')
    delete rain['2026-03-01']
    const cached = mergeFetched(
      undefined,
      { history: { from: '2026-01-01', to: '2026-12-01', rain } },
      today,
      now,
    )
    // An old missing day is final; the last ones may still come.
    expect(cached.covered).toEqual([{ from: '2026-01-01', to: '2026-11-28' }])
    expect(planFetch(cached, '2026-01-01', '2026-12-01', today, now).history).toEqual({
      from: '2026-11-29',
      to: '2026-12-01',
    })
    // The same for a recent day the forecast API had no value for.
    const recent = mergeFetched(
      cached,
      { recent: { '2026-12-02': 0, '2026-12-04': 0 } },
      today,
      now,
    )
    expect(recent.covered).toEqual([
      { from: '2026-01-01', to: '2026-11-28' },
      { from: '2026-12-02', to: '2026-12-02' },
      { from: '2026-12-04', to: '2026-12-04' },
    ])
  })
})
