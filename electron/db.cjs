const fs = require('fs')
const path = require('path')
const initSqlJs = require('sql.js')
const { normalizeKey, parseWorkbook } = require('./importer.cjs')

const DEFAULT_SETTINGS = { comisionPct: 0.3, redondeo: 'normal', diasCompra: 14 }
const FREQUENCY_UNIFIED_KEY = 'frecuenciaUnificada'

let SQL = null
let db = null
let dbFile = null

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100

function locateWasm() {
  let dist = path.dirname(require.resolve('sql.js'))
  // En la app empaquetada el wasm se extrae a app.asar.unpacked.
  if (dist.includes('app.asar')) dist = dist.replace('app.asar', 'app.asar.unpacked')
  return path.join(dist, 'sql-wasm.wasm')
}

function persist() {
  if (!db || !dbFile) return
  fs.mkdirSync(path.dirname(dbFile), { recursive: true })
  const data = Buffer.from(db.export())
  const tmp = `${dbFile}.tmp`
  fs.writeFileSync(tmp, data)
  fs.renameSync(tmp, dbFile)
}

function all(sql, params = []) {
  const stmt = db.prepare(sql)
  try {
    stmt.bind(params)
    const rows = []
    while (stmt.step()) rows.push(stmt.getAsObject())
    return rows
  } finally {
    stmt.free()
  }
}

function get(sql, params = []) {
  return all(sql, params)[0] || null
}

function run(sql, params = []) {
  db.run(sql, params)
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS places (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    zona TEXT NOT NULL DEFAULT '',
    nombre TEXT NOT NULL,
    contacto TEXT NOT NULL DEFAULT '',
    frecuencia_default INTEGER NOT NULL DEFAULT 20,
    notas TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    recaudacion REAL,
    comision REAL,
    neta REAL,
    frecuencia INTEGER,
    proxima TEXT,
    recaudado INTEGER NOT NULL DEFAULT 1,
    comision_manual INTEGER NOT NULL DEFAULT 0,
    neta_manual INTEGER NOT NULL DEFAULT 0,
    notas TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT NOT NULL,
    cantidad_kg REAL,
    coste REAL,
    notas TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_visits_place ON visits(place_id);
  CREATE INDEX IF NOT EXISTS idx_visits_fecha ON visits(fecha);
`

function migrate() {
  db.exec(SCHEMA)
}

function readSettings() {
  const rows = all('SELECT key, value FROM settings')
  const out = { ...DEFAULT_SETTINGS }
  for (const row of rows) {
    try {
      out[row.key] = JSON.parse(row.value)
    } catch {
      out[row.key] = row.value
    }
  }
  if (typeof out.comisionPct !== 'number') out.comisionPct = 0.3
  if (!['normal', 'arriba', 'abajo'].includes(out.redondeo)) out.redondeo = 'normal'
  if (typeof out.diasCompra !== 'number') out.diasCompra = 14
  return out
}

function writeSetting(key, value) {
  run(
    'INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)]
  )
}

function addDaysISO(isoDate, days) {
  const [y, m, d] = String(isoDate).split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0))
  return dt.toISOString().slice(0, 10)
}

/**
 * Repara visitas importadas de Excel con frecuencia o proxima visita vacias.
 * Si la proxima no es posterior a la visita, se recalcula con la frecuencia.
 */
function repairVisits() {
  run(
    `UPDATE visits
     SET frecuencia = COALESCE(NULLIF(frecuencia, 0),
       (SELECT frecuencia_default FROM places WHERE places.id = visits.place_id), 20)
     WHERE frecuencia IS NULL OR frecuencia <= 0`
  )
  run(
    `UPDATE visits
     SET proxima = date(fecha, '+' || frecuencia || ' days')
     WHERE proxima IS NULL OR proxima = '' OR proxima <= fecha`
  )
  persist()
}

/**
 * Migración única: la frecuencia pasa a ser un atributo del local. Para no
 * perder lo último introducido, cada local adopta la frecuencia de su visita
 * más reciente. A partir de aquí la frecuencia de las visitas es solo histórica.
 */
function unifyFrequencies() {
  if (readSettings()[FREQUENCY_UNIFIED_KEY]) return

  const places = all('SELECT id FROM places')
  for (const place of places) {
    const latest = get(
      `SELECT frecuencia FROM visits
       WHERE place_id = ? AND frecuencia IS NOT NULL AND frecuencia > 0
       ORDER BY fecha DESC, id DESC
       LIMIT 1`,
      [place.id]
    )
    if (latest?.frecuencia) {
      run('UPDATE places SET frecuencia_default = ? WHERE id = ?', [latest.frecuencia, place.id])
    }
  }

  writeSetting(FREQUENCY_UNIFIED_KEY, true)
  persist()
}

function commissionFor(total, settings) {
  const raw = total * (settings.comisionPct ?? 0.3)
  if (settings.redondeo === 'arriba') return Math.ceil(raw)
  if (settings.redondeo === 'abajo') return Math.floor(raw)
  return Math.round(raw)
}

function parseFrequency(value) {
  if (value === '' || value == null) return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.max(1, Math.round(n))
}

function normalizeVisitInput(input, settings, place, existingVisit = null) {
  const recaudado = input.recaudado === 0 || input.recaudado === false ? 0 : 1
  const recaudacion = input.recaudacion === '' || input.recaudacion == null ? null : round2(Number(input.recaudacion))

  let comision = null
  let neta = null
  const comisionManual = !!input.comisionManual
  const netaManual = !!input.netaManual

  if (recaudacion != null) {
    if (comisionManual && input.comision != null && input.comision !== '') {
      comision = round2(Number(input.comision))
    } else {
      comision = commissionFor(recaudacion, settings)
    }
    if (netaManual && input.neta != null && input.neta !== '') {
      neta = round2(Number(input.neta))
    } else {
      neta = round2(recaudacion - comision)
    }
  }

  const fecha = String(input.fecha || '').slice(0, 10)
  const requestedFrequency = parseFrequency(input.frecuencia)
  let frecuencia
  if (existingVisit) {
    // La frecuencia de una visita editada es histórica: no se recalcula ni
    // modifica la frecuencia actual del local.
    frecuencia =
      existingVisit.frecuencia && existingVisit.frecuencia > 0
        ? existingVisit.frecuencia
        : place?.frecuencia_default || 20
  } else {
    frecuencia = requestedFrequency ?? (place?.frecuencia_default || 20)
  }
  const proxima = fecha ? addDaysISO(fecha, frecuencia) : null

  return {
    placeId: Number(input.placeId),
    fecha,
    recaudacion,
    comision,
    neta,
    frecuencia,
    proxima,
    recaudado: recaudacion == null ? 0 : recaudado,
    comisionManual: comisionManual ? 1 : 0,
    netaManual: netaManual ? 1 : 0,
    notas: String(input.notas ?? '').trim(),
  }
}

async function init(file) {
  SQL = await initSqlJs({ locateFile: () => locateWasm() })
  dbFile = file

  if (fs.existsSync(dbFile)) {
    try {
      db = new SQL.Database(fs.readFileSync(dbFile))
    } catch (err) {
      const backup = `${dbFile}.corrupto-${Date.now()}`
      fs.copyFileSync(dbFile, backup)
      db = new SQL.Database()
    }
  } else {
    db = new SQL.Database()
  }
  migrate()
  persist()
}

function getState() {
  return {
    places: all('SELECT * FROM places ORDER BY (zona = \'\') ASC, zona COLLATE NOCASE ASC, nombre COLLATE NOCASE ASC'),
    visits: all('SELECT * FROM visits ORDER BY fecha DESC, id DESC'),
    purchases: all('SELECT * FROM purchases ORDER BY fecha DESC, id DESC'),
    settings: readSettings(),
  }
}

function createPlace(input) {
  const now = new Date().toISOString()
  run(
    `INSERT INTO places (zona, nombre, contacto, frecuencia_default, notas, activo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      String(input.zona ?? '').trim().toUpperCase(),
      String(input.nombre ?? '').trim(),
      String(input.contacto ?? '').trim(),
      Math.max(1, Math.round(Number(input.frecuenciaDefault ?? 20))),
      String(input.notas ?? '').trim(),
      input.activo === 0 ? 0 : 1,
      now,
    ]
  )
  const row = get('SELECT last_insert_rowid() AS id')
  persist()
  return row.id
}

function updatePlace(id, input) {
  run(
    `UPDATE places SET zona = ?, nombre = ?, contacto = ?, frecuencia_default = ?, notas = ?, activo = ? WHERE id = ?`,
    [
      String(input.zona ?? '').trim().toUpperCase(),
      String(input.nombre ?? '').trim(),
      String(input.contacto ?? '').trim(),
      Math.max(1, Math.round(Number(input.frecuenciaDefault ?? 20))),
      String(input.notas ?? '').trim(),
      input.activo === 0 ? 0 : 1,
      Number(id),
    ]
  )
  persist()
  return true
}

function deletePlace(id) {
  run('DELETE FROM visits WHERE place_id = ?', [Number(id)])
  run('DELETE FROM places WHERE id = ?', [Number(id)])
  persist()
  return true
}

function createVisit(input) {
  const settings = readSettings()
  const place = get('SELECT * FROM places WHERE id = ?', [Number(input.placeId)])
  if (!place) throw new Error('El local no existe')

  // El campo de frecuencia de una visita nueva es opcional y, si se rellena,
  // pasa a ser la frecuencia actual del local.
  const requestedFrequency = parseFrequency(input.frecuencia)
  if (requestedFrequency != null && requestedFrequency !== place.frecuencia_default) {
    run('UPDATE places SET frecuencia_default = ? WHERE id = ?', [requestedFrequency, place.id])
    place.frecuencia_default = requestedFrequency
  }

  const v = normalizeVisitInput(input, settings, place)
  run(
    `INSERT INTO visits (place_id, fecha, recaudacion, comision, neta, frecuencia, proxima, recaudado, comision_manual, neta_manual, notas, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      v.placeId,
      v.fecha,
      v.recaudacion,
      v.comision,
      v.neta,
      v.frecuencia,
      v.proxima,
      v.recaudado,
      v.comisionManual,
      v.netaManual,
      v.notas,
      new Date().toISOString(),
    ]
  )
  const row = get('SELECT last_insert_rowid() AS id')
  persist()
  return row.id
}

function updateVisit(id, input) {
  const settings = readSettings()
  const place = get('SELECT * FROM places WHERE id = ?', [Number(input.placeId)])
  if (!place) throw new Error('El local no existe')
  const existing = get('SELECT * FROM visits WHERE id = ?', [Number(id)])
  if (!existing) throw new Error('La visita no existe')
  const v = normalizeVisitInput(input, settings, place, existing)
  run(
    `UPDATE visits SET place_id = ?, fecha = ?, recaudacion = ?, comision = ?, neta = ?, frecuencia = ?, proxima = ?,
       recaudado = ?, comision_manual = ?, neta_manual = ?, notas = ? WHERE id = ?`,
    [
      v.placeId,
      v.fecha,
      v.recaudacion,
      v.comision,
      v.neta,
      v.frecuencia,
      v.proxima,
      v.recaudado,
      v.comisionManual,
      v.netaManual,
      v.notas,
      Number(id),
    ]
  )
  persist()
  return true
}

function deleteVisit(id) {
  run('DELETE FROM visits WHERE id = ?', [Number(id)])
  persist()
  return true
}

function createPurchase(input) {
  run('INSERT INTO purchases (fecha, cantidad_kg, coste, notas, created_at) VALUES (?, ?, ?, ?, ?)', [
    String(input.fecha || '').slice(0, 10),
    input.cantidadKg === '' || input.cantidadKg == null ? null : Number(input.cantidadKg),
    input.coste === '' || input.coste == null ? null : Number(input.coste),
    String(input.notas ?? '').trim(),
    new Date().toISOString(),
  ])
  const row = get('SELECT last_insert_rowid() AS id')
  persist()
  return row.id
}

function updatePurchase(id, input) {
  run('UPDATE purchases SET fecha = ?, cantidad_kg = ?, coste = ?, notas = ? WHERE id = ?', [
    String(input.fecha || '').slice(0, 10),
    input.cantidadKg === '' || input.cantidadKg == null ? null : Number(input.cantidadKg),
    input.coste === '' || input.coste == null ? null : Number(input.coste),
    String(input.notas ?? '').trim(),
    Number(id),
  ])
  persist()
  return true
}

function deletePurchase(id) {
  run('DELETE FROM purchases WHERE id = ?', [Number(id)])
  persist()
  return true
}

function updateSettings(patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (key in DEFAULT_SETTINGS) writeSetting(key, value)
  }
  persist()
  return readSettings()
}

function placeIdByKey(key) {
  const rows = all('SELECT id, nombre FROM places')
  return rows.find((r) => normalizeKey(r.nombre) === key)?.id ?? null
}

function ensureSeeded(seedPath) {
  const count = get('SELECT COUNT(*) AS n FROM places').n
  if (count > 0) {
    repairVisits()
    unifyFrequencies()
    return { seeded: false, places: count }
  }

  if (!fs.existsSync(seedPath)) return { seeded: false, places: 0 }
  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'))
  importParsed(seed, { setSeeded: true })
  repairVisits()
  unifyFrequencies()
  return { seeded: true, places: seed.places?.length ?? 0, visits: seed.visits?.length ?? 0 }
}

/**
 * Importa datos ya parseados (seed o Excel). Fusiona locales por nombre normalizado
 * y evita duplicar visitas del mismo local y fecha.
 */
function importParsed(parsed, opts = {}) {
  const now = new Date().toISOString()
  let placesAdded = 0
  let visitsAdded = 0
  let visitsSkipped = 0

  for (const p of parsed.places || []) {
    const key = p.key || normalizeKey(p.nombre)
    const existing = all('SELECT id, nombre FROM places').find((r) => normalizeKey(r.nombre) === key)
    if (existing) {
      run('UPDATE places SET zona = COALESCE(NULLIF(?,\'\'), zona), contacto = COALESCE(NULLIF(?,\'\'), contacto) WHERE id = ?', [
        String(p.zona ?? '').trim().toUpperCase(),
        String(p.contacto ?? '').trim(),
        existing.id,
      ])
      continue
    }
    run(
      `INSERT INTO places (zona, nombre, contacto, frecuencia_default, notas, activo, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [
        String(p.zona ?? '').trim().toUpperCase(),
        String(p.nombre ?? '').trim(),
        String(p.contacto ?? '').trim(),
        Math.max(1, Math.round(Number(p.frecuenciaDefault ?? 20))),
        String(p.notas ?? '').trim(),
        now,
      ]
    )
    placesAdded++
  }

  const settings = readSettings()
  const placeRows = all('SELECT id, nombre, frecuencia_default FROM places')

  for (const v of parsed.visits || []) {
    const key = v.placeKey || normalizeKey(v.nombre || '')
    const place = placeRows.find((r) => normalizeKey(r.nombre) === key)
    if (!place) continue
    const already = get('SELECT id FROM visits WHERE place_id = ? AND fecha = ?', [place.id, v.fecha])
    if (already) {
      visitsSkipped++
      continue
    }

    const recaudacion = v.recaudacion == null ? null : round2(Number(v.recaudacion))
    const comision = v.comision == null ? null : round2(Number(v.comision))
    const neta = v.neta == null ? null : round2(Number(v.neta))
    const frecuencia =
      v.frecuencia == null ? place.frecuencia_default || 20 : Math.max(1, Math.round(Number(v.frecuencia)))
    const proxima = v.proxima && v.proxima > v.fecha ? v.proxima : addDaysISO(v.fecha, frecuencia)

    run(
      `INSERT INTO visits (place_id, fecha, recaudacion, comision, neta, frecuencia, proxima, recaudado, comision_manual, neta_manual, notas, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        place.id,
        v.fecha,
        recaudacion,
        comision,
        neta,
        frecuencia,
        proxima,
        recaudacion == null ? 0 : v.recaudado === 0 ? 0 : 1,
        v.comisionManual ? 1 : 0,
        v.netaManual ? 1 : 0,
        String(v.notas ?? '').trim(),
        now,
      ]
    )
    visitsAdded++
  }

  if (opts.setSeeded) writeSetting('seeded', true)
  repairVisits()
  persist()
  return { placesAdded, visitsAdded, visitsSkipped }
}

function importExcelFile(file) {
  const buffer = fs.readFileSync(file)
  const parsed = parseWorkbook(buffer)
  const counts = importParsed(parsed)
  return { ...counts, placesInFile: parsed.places.length, visitsInFile: parsed.visits.length }
}

function close() {
  if (db) {
    try {
      persist()
    } catch {}
    db.close()
    db = null
  }
}

module.exports = {
  init,
  close,
  getState,
  createPlace,
  updatePlace,
  deletePlace,
  createVisit,
  updateVisit,
  deleteVisit,
  createPurchase,
  updatePurchase,
  deletePurchase,
  updateSettings,
  ensureSeeded,
  importExcelFile,
  importParsed,
  readSettings,
  addDaysISO,
  repairVisits,
  unifyFrequencies,
  round2,
}
