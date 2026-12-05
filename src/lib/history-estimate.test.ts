import { describe, expect, it } from 'vitest'
import { totalBetween } from './domain'
import {
  dailyEstimates,
  estimateRange,
  estimateStatus,
  gaugeVsEstimateText,
  isComplete,
  unavailableText,
  yearEstimateText,
} from './history-estimate'

describe('history estimate', () => {
  it('asks for the days up to yesterday, from 2022 on', () => {
    expect(estimateRange('2026-11-01', '2026-11-30', '2026-11-20')).toEqual({
      from: '2026-11-01',
      to: '2026-11-19',
    })
    // On the 1st, the month has no finished day yet.
    expect(estimateRange('2026-11-01', '2026-11-30', '2026-11-01')).toBeNull()
    expect(estimateRange('2025-01-01', '2025-12-31', '2026-11-20')).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    })
    expect(estimateRange('2021-12-01', '2022-01-31', '2026-11-20')).toEqual({
      from: '2022-01-01',
      to: '2022-01-31',
    })
    expect(estimateRange('2021-01-01', '2021-12-31', '2026-11-20')).toBeNull()
    expect(estimateRange('2026-12-01', '2026-12-31', '2026-11-20')).toBeNull()
  })

  it('gives each day its estimate, nothing outside the range or when unknown', () => {
    const rain = { '2026-11-01': 2, '2026-11-02': 0, '2026-11-04': 5 }
    const range = { from: '2026-11-01', to: '2026-11-03' }
    expect(
      dailyEstimates(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'], rain, range),
    ).toEqual([2, 0, null, null])
  })

  it('shows days kept from an earlier visit only when they cover the period', () => {
    const range = { from: '2026-11-01', to: '2026-11-02' }
    const full = isComplete(
      totalBetween({ '2026-11-01': 1, '2026-11-02': 0 }, '2026-11-01', '2026-11-02'),
      range,
    )
    const partial = isComplete(totalBetween({ '2026-11-01': 1 }, '2026-11-01', '2026-11-02'), range)
    expect(full).toBe(true)
    expect(partial).toBe(false)

    expect(estimateStatus({ status: 'loading' }, false)).toBe('loading')
    expect(estimateStatus({ status: 'ready' }, false)).toBe('ready')
    // Partial days from an earlier visit are not a total while the rest comes.
    expect(estimateStatus({ status: 'ready', fetching: true }, false)).toBe('loading')
    expect(estimateStatus({ status: 'ready', fetching: true }, true)).toBe('ready')
    expect(estimateStatus({ status: 'ready', fetching: false }, false)).toBe('ready')
    // A retry after a failure keeps the quiet line rather than blinking.
    expect(estimateStatus({ status: 'ready', error: 'server', fetching: true }, false)).toBe(
      'unavailable',
    )
    expect(estimateStatus({ status: 'ready', error: 'offline' }, true)).toBe('ready')
    expect(estimateStatus({ status: 'ready', error: 'offline' }, false)).toBe('unavailable')
    expect(estimateStatus({ status: 'error', error: 'server' }, false)).toBe('unavailable')
  })

  it('says why the estimate is missing', () => {
    expect(unavailableText('offline')).toBe('Estimation Open-Meteo indisponible hors connexion')
    expect(unavailableText('server')).toBe('Estimation Open-Meteo indisponible pour le moment')
  })

  it('compares the gauge with the estimate in one sentence', () => {
    expect(
      gaugeVsEstimateText({ days: 18, gaugeMm: 62, estimateMm: 58.5, differenceMm: 3.5 }),
    ).toBe('Sur vos 18 jours relevés : vous 62 mm, Open-Meteo 58,5 mm')
    expect(gaugeVsEstimateText({ days: 1, gaugeMm: 4, estimateMm: 3, differenceMm: 1 })).toBe(
      'Sur votre jour relevé : vous 4 mm, Open-Meteo 3 mm',
    )
  })

  it('labels the year estimate as an estimate', () => {
    expect(yearEstimateText(712, true)).toBe('Open-Meteo (estimation) : 712 mm à ce jour')
    expect(yearEstimateText(1234.5, false)).toBe('Open-Meteo (estimation) : 1 234,5 mm sur l’année')
  })
})
