/**
 * In-memory fakes of the Google services used by Code.gs, to run the real
 * script in unit tests and as the backup server of the end-to-end tests.
 */
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

type Cell = string | number
class FakeSheet {
  cells: Cell[][] = []
  maxRows = 1000
  frozen = 0
  readonly name: string
  constructor(name: string) {
    this.name = name
  }
  getLastRow() {
    for (let r = this.cells.length; r > 0; r--) {
      if ((this.cells[r - 1] ?? []).some((c) => c !== '' && c !== undefined)) return r
    }
    return 0
  }
  getMaxRows() {
    return this.maxRows
  }
  insertRowsAfter(_after: number, n: number) {
    this.maxRows += n
  }
  setFrozenRows(n: number) {
    this.frozen = n
  }
  getRange(row: number, col: number, rows = 1, cols = 1) {
    if (row + rows - 1 > this.maxRows) throw new Error('Range out of bounds')
    const cells = this.cells
    const range = {
      setValues(values: Cell[][]) {
        values.forEach((line, i) =>
          line.forEach((v, j) => {
            cells[row - 1 + i] ??= []
            cells[row - 1 + i][col - 1 + j] = v
          }),
        )
        return range
      },
      getValues() {
        return Array.from({ length: rows }, (_, i) =>
          Array.from({ length: cols }, (_, j) => {
            const v = cells[row - 1 + i]?.[col - 1 + j] ?? ''
            // Like Sheets: the apostrophe forcing text is not part of the value.
            return typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v
          }),
        )
      },
      clearContent() {
        return range.setValues(Array.from({ length: rows }, () => Array(cols).fill('')))
      },
      setNumberFormat: () => range,
      setFontWeight: () => range,
    }
    return range
  }
}

export function loadScript() {
  const sheets = new Map<string, FakeSheet>()
  const properties = new Map<string, string>()
  const logs: string[] = []
  let uuid = 0
  const context: Record<string, unknown> = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) => sheets.get(name) ?? null,
        insertSheet: (name: string) => {
          const sheet = new FakeSheet(name)
          sheets.set(name, sheet)
          return sheet
        },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => properties.get(k) ?? null,
        setProperty: (k: string, v: string) => properties.set(k, v),
      }),
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => api.lockFree, releaseLock() {} }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text: string) => ({ text, setMimeType: () => ({ text }) }),
    },
    Utilities: { getUuid: () => `uuid-${++uuid}` },
    Logger: { log: (m: string) => logs.push(m) },
  }
  runInNewContext(readFileSync(new URL('./Code.gs', import.meta.url), 'utf8'), context)
  const fn = (name: string) => context[name] as (...args: unknown[]) => unknown
  const post = (body: unknown) =>
    JSON.parse(
      (fn('doPost')({ postData: { contents: JSON.stringify(body) } }) as { text: string }).text,
    )
  const api = { sheets, properties, logs, setup: fn('setup'), post, lockFree: true }
  return api
}
