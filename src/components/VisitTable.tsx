import { useMemo } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import { useUI } from '../ui'
import { useToast } from './Toast'
import { Badge } from './ui'
import { fmtDate, visitTotals } from '../lib/calc'
import { eur } from '../lib/format'
import type { Place, Visit } from '../types'

export function VisitTable({
  visits,
  places,
  showFooter = true,
}: {
  visits: Visit[]
  places: Place[]
  showFooter?: boolean
}) {
  const { refresh } = useApp()
  const { editVisit } = useUI()
  const { push } = useToast()

  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places])
  const totals = useMemo(() => visitTotals(visits), [visits])

  async function handleDelete(id: number, fecha: string) {
    if (!window.confirm(`¿Eliminar la visita del ${fmtDate(fecha)}?`)) return
    try {
      await api.deleteVisit(id)
      await refresh()
      push('Visita eliminada', 'info')
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo eliminar', 'error')
    }
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-stone-200 bg-stone-50 text-[11px] uppercase tracking-wide text-stone-500">
          <tr>
            <th className="px-4 py-2.5 font-semibold">Fecha</th>
            <th className="px-4 py-2.5 font-semibold">Local</th>
            <th className="px-4 py-2.5 text-right font-semibold">Recaudado</th>
            <th className="px-4 py-2.5 text-right font-semibold">Dueño</th>
            <th className="px-4 py-2.5 text-right font-semibold">Neto</th>
            <th
              className="px-4 py-2.5 text-center font-semibold"
              title="Frecuencia aplicada en esa visita (histórico)"
            >
              Frec. aplicada
            </th>
            <th className="px-4 py-2.5 font-semibold">Notas</th>
            <th className="px-2 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {visits.map((v) => {
            const place = byId.get(v.place_id)
            return (
              <tr key={v.id} className="transition hover:bg-stone-50/70">
                <td className="whitespace-nowrap px-4 py-2.5 font-medium text-stone-700">
                  <div className="flex items-center gap-1.5">
                    {fmtDate(v.fecha)}
                    {v.recaudado === 0 && <Badge tone="amber">sin caja</Badge>}
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <p className="font-semibold text-stone-800">{place?.nombre ?? '—'}</p>
                  <p className="text-xs text-stone-500">{place?.zona || 'Sin zona'}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-stone-800">
                  {eur(v.recaudacion)}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right text-stone-600">
                  {eur(v.comision)}
                  {v.comision_manual === 1 && (
                    <span className="ml-1 text-amber-500" title="Comisión ajustada a mano">
                      •
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-emerald-700">
                  {eur(v.neta)}
                  {v.neta_manual === 1 && (
                    <span className="ml-1 text-amber-500" title="Neta ajustada a mano">
                      •
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-center text-stone-600">{v.frecuencia ?? '—'}</td>
                <td className="max-w-[240px] px-4 py-2.5 text-xs text-stone-500">
                  <span className="line-clamp-2">{v.notas || '—'}</span>
                </td>
                <td className="whitespace-nowrap px-2 py-2.5 text-right">
                  <button
                    type="button"
                    className="rounded-md p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-brand-700"
                    onClick={() => editVisit(v)}
                    title="Editar"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="rounded-md p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                    onClick={() => handleDelete(v.id, v.fecha)}
                    title="Eliminar"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
        {showFooter && (
          <tfoot className="border-t border-stone-200 bg-stone-50/80">
            <tr>
              <td className="px-4 py-2.5 font-semibold text-stone-600" colSpan={2}>
                {totals.count} visitas
              </td>
              <td className="px-4 py-2.5 text-right font-bold text-stone-900">
                {eur(totals.recaudacion)}
              </td>
              <td className="px-4 py-2.5 text-right font-bold text-stone-900">
                {eur(totals.comision)}
              </td>
              <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                {eur(totals.neta)}
              </td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
