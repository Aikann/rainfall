/**
 * Runs the Apps Script backup (Code.gs) against in-memory fakes of the
 * Google services it uses, so the protocol is tested without Google.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { loadScript } from './fake-google.ts'

const reading = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  start: '2026-04-01T08:00:00+02:00',
  end: '2026-04-02T08:00:00+02:00',
  amountMm: 2.5,
  kind: 'measured',
  snow: false,
  createdAt: '2026-04-02T08:00:00+02:00',
  updatedAt: '2026-04-02T08:00:00+02:00',
  deleted: false,
  ...extra,
})

describe('Apps Script backup', () => {
  let script: ReturnType<typeof loadScript>
  let secret: string

  beforeEach(() => {
    script = loadScript()
    script.setup()
    secret = script.properties.get('SECRET')!
  })

  it('setup creates both sheets with headers and a secret, and keeps them when run again', () => {
    expect(script.sheets.get('readings')!.cells[0][0]).toBe('id')
    expect(script.sheets.get('readings')!.cells[0]).toHaveLength(11)
    expect(script.sheets.get('settings')!.cells[0]).toEqual(['key', 'value'])
    expect(secret).toMatch(/^[\w]{8,}$/)
    expect(script.logs[0]).toContain(secret)
    script.post({ secret, action: 'upsert', readings: [reading('a')] })
    script.setup()
    expect(script.properties.get('SECRET')).toBe(secret)
    expect(script.post({ secret, action: 'summary' }).count).toBe(1)
  })

  it('refuses requests without the right secret', () => {
    expect(script.post({ secret: 'nope', action: 'summary' })).toEqual({
      ok: false,
      error: 'unauthorized',
    })
    expect(script.post({ action: 'summary' }).error).toBe('unauthorized')
  })

  it('upserts readings by id and exports them back unchanged', () => {
    const snowy = reading('b', { snow: true, snowDepthCm: 4, comment: 'Grêle', amountMm: 0 })
    expect(script.post({ secret, action: 'upsert', readings: [reading('a'), snowy] }).ok).toBe(true)
    script.post({
      secret,
      action: 'upsert',
      readings: [reading('a', { amountMm: 3, deleted: true })],
    })

    const exported = script.post({ secret, action: 'export' })
    expect(exported.readings).toEqual([reading('a', { amountMm: 3, deleted: true }), snowy])
    expect(script.sheets.get('readings')!.getLastRow()).toBe(3)
  })

  it('grows the sheet when it is full', () => {
    script.sheets.get('readings')!.maxRows = 2
    script.post({ secret, action: 'upsert', readings: [reading('a'), reading('b'), reading('c')] })
    expect(script.post({ secret, action: 'export' }).readings).toHaveLength(3)
  })

  it('summarizes the backup: count and last change', () => {
    expect(script.post({ secret, action: 'summary' })).toEqual({
      ok: true,
      count: 0,
      lastUpdatedAt: null,
    })
    script.post({
      secret,
      action: 'upsert',
      readings: [reading('a'), reading('b', { updatedAt: '2026-04-03T09:00:00+02:00' })],
    })
    expect(script.post({ secret, action: 'summary' })).toEqual({
      ok: true,
      count: 2,
      lastUpdatedAt: '2026-04-03T09:00:00+02:00',
    })
  })

  it('stores the settings, but never the backup configuration', () => {
    script.post({
      secret,
      action: 'putSettings',
      settings: { firstName: 'Camille', rainyDayThresholdMm: 0.5, textSize: 'x-large', backup: {} },
    })
    script.post({
      secret,
      action: 'putSettings',
      settings: { firstName: 'Camille', textSize: 'large' },
    })
    expect(script.post({ secret, action: 'export' }).settings).toEqual({
      firstName: 'Camille',
      textSize: 'large',
    })
  })

  it('answers unknown actions and bad bodies with an error', () => {
    expect(script.post({ secret, action: 'drop' }).error).toBe('unknown-action')
    expect(script.post({ secret, action: 'upsert', readings: 'x' }).error).toBe('bad-request')
  })
})
