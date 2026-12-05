/**
 * Rainfall — online backup in a Google Sheet.
 *
 * Paste this file into the Apps Script editor of the backup spreadsheet
 * (Extensions → Apps Script), run `setup` once, then deploy as a web app.
 * See docs/BACKUP_SETUP.md. The app talks to it with POST requests whose
 * body is JSON: { secret, action, ... } (see docs/IMPLEMENTATION_PLAN.md).
 *
 * The secret is kept in the script properties, never in this file.
 */

var READING_COLUMNS = [
  'id',
  'start',
  'end',
  'amount_mm',
  'kind',
  'snow',
  'snow_depth_cm',
  'comment',
  'created_at',
  'updated_at',
  'deleted',
]
var SETTINGS_COLUMNS = ['key', 'value']
/** Settings copied to the sheet (the backup configuration itself never is). */
var SETTINGS_KEYS = ['firstName', 'rainyDayThresholdMm', 'textSize', 'location', 'favoritePlaces']

/**
 * Creates the two sheets with their headers and a secret, if missing.
 * Safe to run again: existing data and the existing secret are kept.
 */
function setup() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  prepareSheet_(spreadsheet, 'readings', READING_COLUMNS)
  prepareSheet_(spreadsheet, 'settings', SETTINGS_COLUMNS)
  var properties = PropertiesService.getScriptProperties()
  var secret = properties.getProperty('SECRET')
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid()
    secret = secret.replace(/-/g, '')
    properties.setProperty('SECRET', secret)
  }
  Logger.log('Secret (to paste in the setup-code page): ' + secret)
}

function prepareSheet_(spreadsheet, name, columns) {
  var sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name)
  sheet.getRange(1, 1, 1, columns.length).setValues([columns]).setFontWeight('bold')
  sheet.setFrozenRows(1)
  // Plain text everywhere, so that Sheets never turns dates or ids into
  // something else; amounts stay numbers.
  sheet.getRange(1, 1, sheet.getMaxRows(), columns.length).setNumberFormat('@')
  if (name === 'readings') {
    sheet.getRange(2, 4, sheet.getMaxRows() - 1, 1).setNumberFormat('0.0')
    sheet.getRange(2, 7, sheet.getMaxRows() - 1, 1).setNumberFormat('0')
  }
  return sheet
}

function doPost(e) {
  var request
  try {
    request = JSON.parse(e.postData.contents)
  } catch (error) {
    return reply_({ ok: false, error: 'bad-request' })
  }
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET')
  if (!secret || typeof request.secret !== 'string' || request.secret !== secret) {
    return reply_({ ok: false, error: 'unauthorized' })
  }
  var lock = LockService.getScriptLock()
  if (!lock.tryLock(20000)) return reply_({ ok: false, error: 'busy' })
  try {
    return reply_(handle_(request))
  } catch (error) {
    return reply_({ ok: false, error: 'server', message: String(error) })
  } finally {
    lock.releaseLock()
  }
}

/** A GET (e.g. the URL opened in a browser) only says the script is there. */
function doGet() {
  return reply_({ ok: true, app: 'rainfall' })
}

function handle_(request) {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  var readings = spreadsheet.getSheetByName('readings')
  var settings = spreadsheet.getSheetByName('settings')
  if (!readings || !settings) return { ok: false, error: 'not-set-up' }
  switch (request.action) {
    case 'upsert':
      return upsertReadings_(readings, request.readings)
    case 'putSettings':
      return putSettings_(settings, request.settings)
    case 'summary':
      return summary_(readings)
    case 'export':
      return { ok: true, readings: readAll_(readings), settings: readSettings_(settings) }
    default:
      return { ok: false, error: 'unknown-action' }
  }
}

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON,
  )
}

function readingToRow_(r) {
  return [
    String(r.id),
    String(r.start),
    String(r.end),
    Number(r.amountMm),
    String(r.kind),
    r.snow ? 'true' : 'false',
    r.snowDepthCm === undefined || r.snowDepthCm === null ? '' : Number(r.snowDepthCm),
    r.comment ? asText_(String(r.comment)) : '',
    String(r.createdAt),
    String(r.updatedAt),
    r.deleted ? 'true' : 'false',
  ]
}

/**
 * Free text starting with = + - or @ would be read by Sheets as a formula:
 * a leading apostrophe keeps it as text (Sheets hides it).
 */
function asText_(text) {
  return /^[=+\-@]/.test(text) ? "'" + text : text
}

function fromText_(text) {
  return /^'[=+\-@]/.test(text) ? text.slice(1) : text
}

function rowToReading_(row) {
  var reading = {
    id: String(row[0]),
    start: String(row[1]),
    end: String(row[2]),
    amountMm: Number(row[3]),
    kind: String(row[4]),
    snow: String(row[5]) === 'true',
    createdAt: String(row[8]),
    updatedAt: String(row[9]),
    deleted: String(row[10]) === 'true',
  }
  if (row[6] !== '' && row[6] !== null) reading.snowDepthCm = Number(row[6])
  if (row[7] !== '' && row[7] !== null) reading.comment = fromText_(String(row[7]))
  return reading
}

function dataRows_(sheet) {
  var last = sheet.getLastRow()
  if (last < 2) return []
  return sheet.getRange(2, 1, last - 1, READING_COLUMNS.length).getValues()
}

/** Updates the rows of known ids and appends the others. Rows are never removed. */
function upsertReadings_(sheet, readings) {
  if (!Array.isArray(readings)) return { ok: false, error: 'bad-request' }
  var rows = dataRows_(sheet)
  var rowOf = {}
  for (var i = 0; i < rows.length; i++) rowOf[String(rows[i][0])] = i + 2
  var appended = []
  for (var j = 0; j < readings.length; j++) {
    var row = readingToRow_(readings[j])
    var at = rowOf[row[0]]
    if (at) {
      sheet.getRange(at, 1, 1, row.length).setValues([row])
    } else {
      appended.push(row)
      rowOf[row[0]] = -1
    }
  }
  if (appended.length > 0) {
    var first = sheet.getLastRow() + 1
    var missing = first + appended.length - 1 - sheet.getMaxRows()
    if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing)
    var range = sheet.getRange(first, 1, appended.length, READING_COLUMNS.length)
    range.setNumberFormat('@')
    sheet.getRange(first, 4, appended.length, 1).setNumberFormat('0.0')
    sheet.getRange(first, 7, appended.length, 1).setNumberFormat('0')
    range.setValues(appended)
  }
  return { ok: true, count: readings.length }
}

function putSettings_(sheet, settings) {
  if (!settings || typeof settings !== 'object') return { ok: false, error: 'bad-request' }
  var rows = SETTINGS_KEYS.filter(function (key) {
    return settings[key] !== undefined
  }).map(function (key) {
    return [key, JSON.stringify(settings[key])]
  })
  var last = sheet.getLastRow()
  if (last > 1) sheet.getRange(2, 1, last - 1, 2).clearContent()
  if (rows.length > 0) sheet.getRange(2, 1, rows.length, 2).setValues(rows)
  return { ok: true }
}

function readAll_(sheet) {
  return dataRows_(sheet)
    .filter(function (row) {
      return String(row[0]) !== ''
    })
    .map(rowToReading_)
}

function readSettings_(sheet) {
  var settings = {}
  var last = sheet.getLastRow()
  if (last < 2) return settings
  var rows = sheet.getRange(2, 1, last - 1, 2).getValues()
  for (var i = 0; i < rows.length; i++) {
    var key = String(rows[i][0])
    if (SETTINGS_KEYS.indexOf(key) === -1) continue
    try {
      settings[key] = JSON.parse(String(rows[i][1]))
    } catch (error) {
      // A cell edited by hand into something unreadable: skip it.
    }
  }
  return settings
}

/** The id of every row (deleted readings included), to compare with the device. */
function summary_(sheet) {
  var ids = dataRows_(sheet)
    .map(function (row) {
      return String(row[0])
    })
    .filter(function (id) {
      return id !== ''
    })
  return { ok: true, ids: ids }
}
