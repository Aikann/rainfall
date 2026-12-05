import { describe, expect, it } from 'vitest'
import { createWeatherClient, parseDaily, parsePlaces, WeatherError } from './open-meteo'

describe('Open-Meteo client', () => {
  it('keeps towns only, with their region to tell namesakes apart', () => {
    const places = parsePlaces({
      results: [
        {
          name: 'Brest',
          latitude: 52.1,
          longitude: 23.7,
          feature_code: 'PPLA',
          country_code: 'BY',
          country: 'Biélorussie',
          admin1: 'Brest',
        },
        { name: 'Brésil', latitude: -10, longitude: -55, feature_code: 'PCLI', country: 'Brésil' },
        {
          name: 'Brest',
          latitude: 48.39,
          longitude: -4.49,
          feature_code: 'PPLA3',
          country_code: 'FR',
          admin1: 'Bretagne',
          admin2: 'Finistère',
        },
      ],
    })
    expect(places).toEqual([
      { name: 'Brest', region: 'Biélorussie', latitude: 52.1, longitude: 23.7 },
      { name: 'Brest', region: 'Finistère, Bretagne', latitude: 48.39, longitude: -4.49 },
    ])
    expect(parsePlaces({})).toEqual([])
  })

  it('reads daily rain, rounded to the gauge’s 0.1 mm, without unknown days', () => {
    expect(
      parseDaily({
        daily: {
          time: ['2026-12-01', '2026-12-02', '2026-12-03'],
          precipitation_sum: [1.35, null, 0],
        },
      }),
    ).toEqual({ '2026-12-01': 1.4, '2026-12-03': 0 })
    expect(() => parseDaily({ error: true })).toThrow(WeatherError)
  })

  it('asks for the right days, in the French time zone', async () => {
    const urls: string[] = []
    const client = createWeatherClient(async (url) => {
      urls.push(url)
      return new Response(JSON.stringify({ daily: { time: [], precipitation_sum: [] } }))
    })
    const brest = { name: 'Brest', latitude: 48.39, longitude: -4.49 }
    await client.history(brest, '2026-01-01', '2026-12-04')
    await client.recentAndForecast(brest, 3)
    expect(urls[0]).toContain('historical-forecast-api.open-meteo.com')
    expect(urls[0]).toContain('start_date=2026-01-01&end_date=2026-12-04')
    expect(urls[0]).toContain('timezone=Europe%2FParis')
    expect(urls[1]).toContain('past_days=3&forecast_days=6')
  })

  it('does not search for a single letter, and reports failures', async () => {
    const offline = createWeatherClient(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await offline.searchPlaces('B')).toEqual([])
    await expect(offline.searchPlaces('Brest')).rejects.toMatchObject({ kind: 'offline' })
    const broken = createWeatherClient(async () => new Response('', { status: 500 }))
    await expect(broken.searchPlaces('Brest')).rejects.toMatchObject({ kind: 'server' })
  })
})
