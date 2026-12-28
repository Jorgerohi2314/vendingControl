/**
 * Parser del Excel de almendras.
 * Modulo puro (sin Electron) reutilizado por el seed y por la importacion en caliente.
 */
const XLSX = require('xlsx')

const pad = (n) => String(n).padStart(2, '0')

function normalizeKey(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

/** Cabecera -> campo logico. */
function fieldFor(header) {
  const h = normalizeKey(header)
  if (!h) return null
  if (h === 'ZONA') return 'zona'
  if (h === 'LOCAL' || h === 'NOMBRE' || h === 'BAR') return 'local'
  if (h.includes('FECHA')) return 'fecha'
  if (h.includes('RECAUDACION') || h.includes('TOTAL')) return 'recaudacion'
  if (h.includes('COMISION')) return 'comision'
  if (h.includes('NETA') || h.includes('GANANCIA')) return 'neta'
  if (h.includes('FRECUENCIA')) return 'frecuencia'
  if (h.includes('PROXIMA')) return 'proxima'
  if (h.includes('ANOTACION') || h.includes('NOTA')) return 'notas'
  if (h.includes('DUENO') || h.includes('CAMARERO') || h.includes('CONTACTO')) return 'contacto'
  return null
}

function formatDateParts(y, m, d) {
  if (!y || !m || !d) return null
  if (y < 100) y += 2000
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

function parseDate(value) {
  if (value == null || value === '') return null
  if (value instanceof Date && !isNaN(value.getTime())) {
    return formatDateParts(value.getFullYear(), value.getMonth() + 1, value.getDate())
  }
  if (typeof value === 'number' && isFinite(value)) {
    // Numero de serie de Excel (base 1899-12-30).
    const ms = Date.UTC(1899, 11, 30) + Math.round(value) * 86400000
    const d = new Date(ms)
    return formatDateParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  }
  const s = String(value).trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return formatDateParts(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/)
  if (m) return formatDateParts(+m[3], +m[2], +m[1])
  return null
}

function parseNumber(value) {
  if (value == null || value === '') return null
  if (typeof value === 'number') return isFinite(value) ? value : null
  let s = String(value).replace(/[€\s]/g, '').trim()
  if (!s) return null
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.')
  else if (s.includes(',')) s = s.replace(',', '.')
  const n = Number(s)
  return isFinite(n) ? n : null
}

function parseInteger(value) {
  const n = parseNumber(value)
  if (n == null) return null
  const i = Math.round(n)
  return i > 0 ? i : null
}

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100

function modeFrequency(values) {
  const clean = values.filter((v) => Number.isFinite(v) && v > 0)
  if (!clean.length) return 20
  const counts = new Map()
  for (const v of clean) counts.set(v, (counts.get(v) || 0) + 1)
  let best = clean[0]
  let bestCount = -1
  for (const [value, count] of counts) {
    if (count > bestCount || (count === bestCount && value > best)) {
      best = value
      bestCount = count
    }
  }
  return best
}

function isTotalRow(row) {
  const local = normalizeKey(row.local)
  return !local || local.startsWith('TOTAL')
}

function addDaysISO(isoDate, days) {
  const [y, m, d] = String(isoDate).split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0))
  return dt.toISOString().slice(0, 10)
}

function emptyToNull(value) {
  const s = String(value ?? '').trim()
  return s ? s : ''
}

/**
 * @param {Buffer} buffer contenido del .xlsx
 * @returns {{places: Array, visits: Array, sheets: string[], skipped: number}}
 */
function parseWorkbook(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true })
  const placesByKey = new Map()
  const visitsByKey = new Map()
  let skipped = 0

  const ensurePlace = (zona, nombre) => {
    const key = normalizeKey(nombre)
    if (!key) return null
    let place = placesByKey.get(key)
    if (!place) {
      place = {
        key,
        zona: emptyToNull(zona),
        nombre: String(nombre).trim(),
        contacto: '',
        notas: '',
        frecuencias: [],
      }
      placesByKey.set(key, place)
    } else if (!place.zona && zona) {
      place.zona = emptyToNull(zona)
    }
    return place
  }

  const rowsOf = (ws) => {
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false })
    // Localiza la fila de cabecera en las primeras 8 filas.
    let headerIndex = -1
    let map = {}
    for (let i = 0; i < Math.min(rows.length, 8); i++) {
      const candidate = {}
      let matches = 0
      rows[i].forEach((cell, idx) => {
        const field = fieldFor(cell)
        if (field && candidate[field] == null) {
          candidate[field] = idx
          matches++
        }
      })
      if (candidate.local != null && (candidate.fecha != null || candidate.recaudacion != null || candidate.zona != null)) {
        headerIndex = i
        map = candidate
        if (matches >= 4) break
      }
    }
    if (headerIndex < 0) return []
    const out = []
    for (let i = headerIndex + 1; i < rows.length; i++) {
      const raw = rows[i]
      if (!raw || raw.every((c) => c == null || String(c).trim() === '')) continue
      const pick = (field) => (map[field] != null ? raw[map[field]] : null)
      out.push({
        zona: pick('zona'),
        local: pick('local'),
        fecha: pick('fecha'),
        recaudacion: pick('recaudacion'),
        comision: pick('comision'),
        neta: pick('neta'),
        frecuencia: pick('frecuencia'),
        proxima: pick('proxima'),
        notas: pick('notas'),
        contacto: pick('contacto'),
      })
    }
    return out
  }

  const sheets = wb.SheetNames.slice()
  // 1) Hoja base (catalogo).
  for (const name of sheets) {
    if (!/base/i.test(name)) continue
    for (const row of rowsOf(wb.Sheets[name])) {
      if (isTotalRow(row)) continue
      const place = ensurePlace(row.zona, row.local)
      if (!place) continue
      const contacto = emptyToNull(row.contacto)
      if (contacto) place.contacto = contacto
      const notas = emptyToNull(row.notas)
      if (notas) place.notas = notas
    }
  }

  // 2) Hojas mensuales.
  for (const name of sheets) {
    if (/base/i.test(name)) continue
    const rows = rowsOf(wb.Sheets[name])
    if (!rows.length) continue

    for (const row of rows) {
      if (isTotalRow(row)) {
        skipped++
        continue
      }
      const place = ensurePlace(row.zona, row.local)
      if (!place) {
        skipped++
        continue
      }

      const contacto = emptyToNull(row.contacto)
      if (contacto) place.contacto = contacto

      const notas = emptyToNull(row.notas)
      const frecuencia = parseInteger(row.frecuencia)
      if (frecuencia) place.frecuencias.push(frecuencia)

      const fecha = parseDate(row.fecha)
      const recaudacion = parseNumber(row.recaudacion)
      const comision = parseNumber(row.comision)
      const neta = parseNumber(row.neta)
      const proxima = parseDate(row.proxima)

      if (!fecha) {
        // Sin fecha no hay visita historica; solo se aprovecha el contacto/frecuencia.
        if (recaudacion != null || comision != null || neta != null) skipped++
        continue
      }

      const computedCommission = recaudacion != null ? Math.round(recaudacion * 0.3) : null
      const comisionManual = recaudacion != null && comision != null && computedCommission !== Math.round(comision)
      const netaManual =
        recaudacion != null && neta != null && round2(recaudacion - (comision ?? 0)) !== round2(neta)

      const visitKey = `${place.key}|${fecha}`
      const visit = {
        placeKey: place.key,
        fecha,
        recaudacion,
        comision: comision != null ? round2(comision) : null,
        neta: neta != null ? round2(neta) : null,
        frecuencia,
        proxima,
        recaudado: recaudacion != null ? 1 : 0,
        comisionManual,
        netaManual,
        notas,
      }

      const existing = visitsByKey.get(visitKey)
      if (existing) {
        // Fusiona filas duplicadas sin perder informacion.
        existing.recaudacion = existing.recaudacion ?? visit.recaudacion
        existing.comision = existing.comision ?? visit.comision
        existing.neta = existing.neta ?? visit.neta
        existing.frecuencia = existing.frecuencia ?? visit.frecuencia
        existing.proxima = existing.proxima ?? visit.proxima
        existing.recaudado = existing.recaudado || visit.recaudado
        existing.comisionManual = existing.comisionManual || visit.comisionManual
        existing.netaManual = existing.netaManual || visit.netaManual
        if (visit.notas) existing.notas = existing.notas ? `${existing.notas} · ${visit.notas}` : visit.notas
      } else {
        visitsByKey.set(visitKey, visit)
      }
    }
  }

  const places = Array.from(placesByKey.values()).map((p) => ({
    key: p.key,
    zona: p.zona,
    nombre: p.nombre,
    contacto: p.contacto,
    notas: p.notas,
    frecuenciaDefault: modeFrequency(p.frecuencias),
  }))

  places.sort((a, b) => (a.zona || 'ZZZ').localeCompare(b.zona || 'ZZZ') || a.nombre.localeCompare(b.nombre))

  const placeByKey = new Map(places.map((p) => [p.key, p]))
  const visits = Array.from(visitsByKey.values())
    .map((v) => {
      const place = placeByKey.get(v.placeKey)
      const frecuencia = v.frecuencia ?? place?.frecuenciaDefault ?? 20
      // Algunas formulas del Excel devuelven la misma fecha cuando no hay
      // frecuencia; en ese caso calculamos una proxima visita real.
      const proxima = v.proxima && v.proxima > v.fecha ? v.proxima : addDaysISO(v.fecha, frecuencia)
      return { ...v, frecuencia, proxima }
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha))

  return { places, visits, sheets, skipped }
}

module.exports = { parseWorkbook, normalizeKey, parseDate, parseNumber }
