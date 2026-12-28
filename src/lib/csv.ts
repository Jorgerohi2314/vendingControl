import type { Place, Visit } from '../types'

function cell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`
}

export function visitsToCsv(visits: Visit[], places: Place[]): string {
  const byId = new Map(places.map((p) => [p.id, p]))
  const header = [
    'Fecha',
    'Local',
    'Zona',
    'Recaudacion',
    'Comision',
    'Neta',
    'Frecuencia aplicada',
    'Recaudado',
    'Notas',
  ]
  const rows = visits.map((v) => {
    const place = byId.get(v.place_id)
    return [
      v.fecha,
      place?.nombre ?? '',
      place?.zona ?? '',
      v.recaudacion ?? '',
      v.comision ?? '',
      v.neta ?? '',
      v.frecuencia ?? '',
      v.recaudado ? 'Si' : 'No',
      v.notas,
    ]
  })
  return `\ufeff${[header, ...rows].map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`
}
