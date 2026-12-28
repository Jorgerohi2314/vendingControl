import {
  addDays,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfDay,
  subDays,
} from 'date-fns'
import { es } from 'date-fns/locale'
import type { Place, Purchase, Settings, Visit } from '../types'

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const todayISO = () => format(new Date(), 'yyyy-MM-dd')

export function safeParse(iso?: string | null): Date | null {
  if (!iso) return null
  const d = parseISO(iso)
  return isValid(d) ? d : null
}

export function fmtDate(iso?: string | null): string {
  const d = safeParse(iso)
  return d ? format(d, 'dd/MM/yyyy') : '—'
}

export function fmtDateLong(iso?: string | null): string {
  const d = safeParse(iso)
  return d ? format(d, "EEEE d 'de' MMMM", { locale: es }) : '—'
}

export function fmtMonthLabel(key: string): string {
  const d = safeParse(`${key}-01`)
  if (!d) return key
  const label = format(d, "MMMM 'de' yyyy", { locale: es })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function fmtMonthShort(key: string): string {
  const d = safeParse(`${key}-01`)
  return d ? format(d, 'MMM yy', { locale: es }) : key
}

export const monthKey = (iso?: string | null) => (iso ? iso.slice(0, 7) : '')

export function addDaysISO(iso: string, days: number): string {
  const d = safeParse(iso)
  if (!d) return iso
  return format(addDays(d, days), 'yyyy-MM-dd')
}

export function daysUntil(iso?: string | null): number | null {
  const d = safeParse(iso)
  if (!d) return null
  return differenceInCalendarDays(d, startOfDay(new Date()))
}

export function commissionFor(total: number, settings: Settings): number {
  const raw = total * (settings.comisionPct ?? 0.3)
  if (settings.redondeo === 'arriba') return Math.ceil(raw)
  if (settings.redondeo === 'abajo') return Math.floor(raw)
  return Math.round(raw)
}

export function nextVisitDate(place: Place, lastVisit: Visit | null): string | null {
  if (!lastVisit) return null
  // La frecuencia es única por local: la próxima visita se calcula siempre
  // desde la última visita y la frecuencia actual del establecimiento.
  return addDaysISO(lastVisit.fecha, place.frecuencia_default || 20)
}

export interface PlaceSummary {
  place: Place
  visits: Visit[]
  lastVisit: Visit | null
  nextDate: string | null
  daysToNext: number | null
  total: number
  comision: number
  neta: number
  visitCount: number
  paidVisits: number
  avgTicket: number | null
  avgFrequency: number | null
  revenuePerDay: number | null
  last30: number
  last30Days: number
}

function average(values: number[]): number | null {
  if (!values.length) return null
  return values.reduce((a, b) => a + b, 0) / values.length
}

export function summarizePlaces(places: Place[], visits: Visit[]): PlaceSummary[] {
  const byPlace = new Map<number, Visit[]>()
  for (const v of visits) {
    const arr = byPlace.get(v.place_id) ?? []
    arr.push(v)
    byPlace.set(v.place_id, arr)
  }

  const today = startOfDay(new Date())
  const cutoff = format(subDays(today, 30), 'yyyy-MM-dd')

  return places.map((place) => {
    const list = (byPlace.get(place.id) ?? []).slice().sort((a, b) => a.fecha.localeCompare(b.fecha))
    const paid = list.filter((v) => v.recaudacion != null)
    const total = paid.reduce((acc, v) => acc + (v.recaudacion ?? 0), 0)
    const comision = paid.reduce((acc, v) => acc + (v.comision ?? 0), 0)
    const neta = paid.reduce((acc, v) => acc + (v.neta ?? 0), 0)
    const lastVisit = list.length ? list[list.length - 1] : null
    const nextDate = nextVisitDate(place, lastVisit)

    const intervals: number[] = []
    for (let i = 1; i < list.length; i++) {
      const d = differenceInCalendarDays(parseISO(list[i].fecha), parseISO(list[i - 1].fecha))
      if (d > 0) intervals.push(d)
    }

    let revenuePerDay: number | null = null
    if (list.length >= 2) {
      const span = differenceInCalendarDays(
        parseISO(list[list.length - 1].fecha),
        parseISO(list[0].fecha)
      )
      if (span > 0) revenuePerDay = round2(total / span)
    }

    return {
      place,
      visits: list,
      lastVisit,
      nextDate,
      daysToNext: daysUntil(nextDate),
      total: round2(total),
      comision: round2(comision),
      neta: round2(neta),
      visitCount: list.length,
      paidVisits: paid.length,
      avgTicket: paid.length ? round2(total / paid.length) : null,
      avgFrequency: average(intervals) != null ? Math.round(average(intervals) as number) : lastVisit?.frecuencia ?? null,
      revenuePerDay,
      last30: round2(
        paid.filter((v) => v.fecha >= cutoff).reduce((acc, v) => acc + (v.recaudacion ?? 0), 0)
      ),
      last30Days: 30,
    }
  })
}

export function sortByNext(summaries: PlaceSummary[]): PlaceSummary[] {
  return summaries.slice().sort((a, b) => {
    if (!a.nextDate && !b.nextDate) return a.place.nombre.localeCompare(b.place.nombre)
    if (!a.nextDate) return 1
    if (!b.nextDate) return -1
    return a.nextDate.localeCompare(b.nextDate)
  })
}

export interface MonthRow {
  key: string
  recaudacion: number
  comision: number
  neta: number
  visits: number
  withRevenue: number
}

export function monthlyStats(visits: Visit[]): MonthRow[] {
  const map = new Map<string, MonthRow>()
  for (const v of visits) {
    const key = monthKey(v.fecha)
    if (!key) continue
    const row =
      map.get(key) ?? { key, recaudacion: 0, comision: 0, neta: 0, visits: 0, withRevenue: 0 }
    row.visits += 1
    if (v.recaudacion != null) {
      row.withRevenue += 1
      row.recaudacion += v.recaudacion
      row.comision += v.comision ?? 0
      row.neta += v.neta ?? 0
    }
    map.set(key, row)
  }
  return Array.from(map.values())
    .map((r) => ({
      ...r,
      recaudacion: round2(r.recaudacion),
      comision: round2(r.comision),
      neta: round2(r.neta),
    }))
    .sort((a, b) => b.key.localeCompare(a.key))
}

export function monthTotals(visits: Visit[], key: string): MonthRow {
  const filtered = visits.filter((v) => monthKey(v.fecha) === key)
  const paid = filtered.filter((v) => v.recaudacion != null)
  return {
    key,
    recaudacion: round2(paid.reduce((acc, v) => acc + (v.recaudacion ?? 0), 0)),
    comision: round2(paid.reduce((acc, v) => acc + (v.comision ?? 0), 0)),
    neta: round2(paid.reduce((acc, v) => acc + (v.neta ?? 0), 0)),
    visits: filtered.length,
    withRevenue: paid.length,
  }
}

export function visitTotals(visits: Visit[]) {
  const paid = visits.filter((v) => v.recaudacion != null)
  return {
    count: visits.length,
    withRevenue: paid.length,
    recaudacion: round2(paid.reduce((acc, v) => acc + (v.recaudacion ?? 0), 0)),
    comision: round2(paid.reduce((acc, v) => acc + (v.comision ?? 0), 0)),
    neta: round2(paid.reduce((acc, v) => acc + (v.neta ?? 0), 0)),
  }
}

export interface ZoneRow {
  zona: string
  recaudacion: number
  comision: number
  neta: number
  visits: number
  places: number
}

export function zoneStats(places: Place[], visits: Visit[], month?: string): ZoneRow[] {
  const zoneOf = new Map<number, string>()
  for (const p of places) zoneOf.set(p.id, p.zona || 'Sin zona')

  const map = new Map<string, ZoneRow>()
  for (const p of places) {
    const z = p.zona || 'Sin zona'
    const row = map.get(z) ?? { zona: z, recaudacion: 0, comision: 0, neta: 0, visits: 0, places: 0 }
    row.places += 1
    map.set(z, row)
  }

  for (const v of visits) {
    if (month && monthKey(v.fecha) !== month) continue
    if (v.recaudacion == null) continue
    const z = zoneOf.get(v.place_id) ?? 'Sin zona'
    const row = map.get(z) ?? { zona: z, recaudacion: 0, comision: 0, neta: 0, visits: 0, places: 0 }
    row.recaudacion += v.recaudacion
    row.comision += v.comision ?? 0
    row.neta += v.neta ?? 0
    row.visits += 1
    map.set(z, row)
  }

  return Array.from(map.values())
    .map((r) => ({
      ...r,
      recaudacion: round2(r.recaudacion),
      comision: round2(r.comision),
      neta: round2(r.neta),
    }))
    .sort((a, b) => b.recaudacion - a.recaudacion)
}

export interface CycleRow {
  place: Place
  visitCount: number
  avgInterval: number | null
  minInterval: number | null
  maxInterval: number | null
  avgRevenue: number | null
  revenuePerDay: number | null
  lastRevenue: number | null
  prevRevenue: number | null
  trendPct: number | null
}

export function cycleStats(places: Place[], visits: Visit[]): CycleRow[] {
  const byPlace = new Map<number, Visit[]>()
  for (const v of visits) {
    const arr = byPlace.get(v.place_id) ?? []
    arr.push(v)
    byPlace.set(v.place_id, arr)
  }

  return places
    .map((place) => {
      const list = (byPlace.get(place.id) ?? []).slice().sort((a, b) => a.fecha.localeCompare(b.fecha))
      const intervals: number[] = []
      for (let i = 1; i < list.length; i++) {
        const d = differenceInCalendarDays(parseISO(list[i].fecha), parseISO(list[i - 1].fecha))
        if (d > 0) intervals.push(d)
      }
      const paid = list.filter((v) => v.recaudacion != null)
      const revenues = paid.map((v) => v.recaudacion as number)
      const total = revenues.reduce((a, b) => a + b, 0)
      let revenuePerDay: number | null = null
      if (list.length >= 2) {
        const span = differenceInCalendarDays(
          parseISO(list[list.length - 1].fecha),
          parseISO(list[0].fecha)
        )
        if (span > 0) revenuePerDay = round2(total / span)
      }
      const lastRevenue = revenues.length ? revenues[revenues.length - 1] : null
      const prevRevenue = revenues.length > 1 ? revenues[revenues.length - 2] : null
      const trendPct =
        lastRevenue != null && prevRevenue != null && prevRevenue !== 0
          ? round2(((lastRevenue - prevRevenue) / prevRevenue) * 100)
          : null

      return {
        place,
        visitCount: list.length,
        avgInterval: average(intervals) != null ? Math.round(average(intervals) as number) : null,
        minInterval: intervals.length ? Math.min(...intervals) : null,
        maxInterval: intervals.length ? Math.max(...intervals) : null,
        avgRevenue: revenues.length ? round2(total / revenues.length) : null,
        revenuePerDay,
        lastRevenue,
        prevRevenue,
        trendPct,
      }
    })
    .sort((a, b) => (b.avgRevenue ?? 0) - (a.avgRevenue ?? 0))
}

export function purchaseNextDate(purchases: Purchase[], diasCompra: number): string | null {
  if (!purchases.length) return null
  const last = purchases
    .map((p) => p.fecha)
    .slice()
    .sort((a, b) => b.localeCompare(a))[0]
  return addDaysISO(last, diasCompra)
}

export function purchaseTotals(purchases: Purchase[]) {
  const kg = purchases.reduce((acc, p) => acc + (p.cantidad_kg ?? 0), 0)
  const cost = purchases.reduce((acc, p) => acc + (p.coste ?? 0), 0)
  return {
    count: purchases.length,
    kg: round2(kg),
    cost: round2(cost),
    costPerKg: kg > 0 ? round2(cost / kg) : null,
  }
}

/** Primer día del primer ciclo de compra (10 de noviembre de 2026). */
export const CYCLE_ANCHOR = '2026-11-10'

/** Límite de ciclos a mostrar para no bloquear la interfaz con fechas inválidas. */
const CYCLE_MAX = 520

function isoDayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000)
}

/** Índice del ciclo al que pertenece una fecha (puede ser negativo si es anterior al ancla). */
export function cycleIndexFor(fecha: string, anchor = CYCLE_ANCHOR, dias = 14): number {
  const length = Math.max(1, Math.round(dias || 14))
  return Math.floor((isoDayNumber(fecha) - isoDayNumber(anchor)) / length)
}

export interface CyclePeriod {
  index: number
  start: string
  /** Día siguiente al cierre; el ciclo incluye `start` y excluye `end`. */
  end: string
  /** Último día incluido en el ciclo, para mostrarlo. */
  lastDay: string
}

export function cyclePeriodFor(index: number, anchor = CYCLE_ANCHOR, dias = 14): CyclePeriod {
  const length = Math.max(1, Math.round(dias || 14))
  const start = addDaysISO(anchor, index * length)
  const end = addDaysISO(start, length)
  return { index, start, end, lastDay: addDaysISO(end, -1) }
}

export interface CycleSummary extends CyclePeriod {
  isCurrent: boolean
  visits: Visit[]
  visitCount: number
  withRevenue: number
  recaudacion: number
  comision: number
  neta: number
  avgRevenue: number | null
  revenuePerDay: number | null
  /** Días usados para calcular el €/día (en el ciclo en curso, los transcurridos). */
  days: number
  purchases: Purchase[]
  kg: number
  coste: number
  /** Ganancia neta menos el coste de la compra registrada en el ciclo. */
  margin: number | null
}

export function purchaseCycleStats(
  visits: Visit[],
  purchases: Purchase[],
  anchor = CYCLE_ANCHOR,
  dias = 14,
  today = todayISO()
): CycleSummary[] {
  const length = Math.max(1, Math.round(dias || 14))
  const todayIndex = cycleIndexFor(today, anchor, length)

  const buckets = new Map<number, Visit[]>()
  const indices: number[] = []
  for (const v of visits) {
    if (!v.fecha) continue
    const index = cycleIndexFor(v.fecha, anchor, length)
    if (!Number.isFinite(index)) continue
    indices.push(index)
    const list = buckets.get(index) ?? []
    list.push(v)
    buckets.set(index, list)
  }

  const purchaseBuckets = new Map<number, Purchase[]>()
  for (const p of purchases) {
    if (!p.fecha) continue
    const index = cycleIndexFor(p.fecha, anchor, length)
    if (!Number.isFinite(index)) continue
    const list = purchaseBuckets.get(index) ?? []
    list.push(p)
    purchaseBuckets.set(index, list)
  }

  let firstIndex = indices.length ? Math.min(todayIndex, ...indices) : todayIndex
  const lastIndex = indices.length ? Math.max(todayIndex, ...indices) : todayIndex
  firstIndex = Math.max(firstIndex, lastIndex - (CYCLE_MAX - 1))

  const rows: CycleSummary[] = []
  for (let index = firstIndex; index <= lastIndex; index++) {
    const period = cyclePeriodFor(index, anchor, length)
    const list = (buckets.get(index) ?? [])
      .slice()
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
    const paid = list.filter((v) => v.recaudacion != null)
    const recaudacion = round2(paid.reduce((acc, v) => acc + (v.recaudacion ?? 0), 0))
    const comision = round2(paid.reduce((acc, v) => acc + (v.comision ?? 0), 0))
    const neta = round2(paid.reduce((acc, v) => acc + (v.neta ?? 0), 0))
    const isCurrent = index === todayIndex
    const elapsed = isoDayNumber(today) - isoDayNumber(period.start) + 1
    const days = isCurrent || index > todayIndex ? Math.min(length, Math.max(1, elapsed)) : length
    const cyclePurchases = (purchaseBuckets.get(index) ?? [])
      .slice()
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
    const kg = round2(cyclePurchases.reduce((acc, p) => acc + (p.cantidad_kg ?? 0), 0))
    const coste = round2(cyclePurchases.reduce((acc, p) => acc + (p.coste ?? 0), 0))

    rows.push({
      ...period,
      isCurrent,
      visits: list,
      visitCount: list.length,
      withRevenue: paid.length,
      recaudacion,
      comision,
      neta,
      avgRevenue: paid.length ? round2(recaudacion / paid.length) : null,
      revenuePerDay: paid.length ? round2(recaudacion / days) : null,
      days,
      purchases: cyclePurchases,
      kg,
      coste,
      margin: cyclePurchases.length && coste > 0 ? round2(neta - coste) : null,
    })
  }

  return rows.reverse()
}
