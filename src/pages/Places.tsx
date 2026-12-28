import { useMemo, useState } from 'react'
import { MapPin, Pencil, Plus, Search, Store } from 'lucide-react'
import { Badge, EmptyState, PageHeader } from '../components/ui'
import { useApp } from '../state'
import { useUI } from '../ui'
import {
  daysUntil,
  fmtDate,
  sortByNext,
  summarizePlaces,
} from '../lib/calc'
import { eur } from '../lib/format'

function nextBadge(days: number | null) {
  if (days == null) return <Badge tone="neutral">Sin fecha</Badge>
  if (days < 0) return <Badge tone="red">{Math.abs(days)} d. tarde</Badge>
  if (days === 0) return <Badge tone="amber">Hoy</Badge>
  if (days <= 3) return <Badge tone="amber">En {days} d.</Badge>
  return <Badge tone="green">En {days} d.</Badge>
}

export function Places() {
  const { state } = useApp()
  const { newPlace, editPlace, openPlace, newVisit } = useUI()

  const [q, setQ] = useState('')
  const [zona, setZona] = useState('')
  const [sort, setSort] = useState<'next' | 'name' | 'total'>('next')
  const [onlyActive, setOnlyActive] = useState(true)

  const zoneOptions = useMemo(
    () =>
      Array.from(new Set(state.places.map((p) => p.zona || 'Sin zona'))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [state.places]
  )

  const rows = useMemo(() => {
    let list = summarizePlaces(state.places, state.visits)
    if (onlyActive) list = list.filter((s) => s.place.activo)
    if (zona) list = list.filter((s) => (s.place.zona || 'Sin zona') === zona)
    const needle = q.trim().toLowerCase()
    if (needle) {
      list = list.filter(
        (s) =>
          s.place.nombre.toLowerCase().includes(needle) ||
          s.place.zona.toLowerCase().includes(needle) ||
          s.place.contacto.toLowerCase().includes(needle)
      )
    }
    if (sort === 'name') list.sort((a, b) => a.place.nombre.localeCompare(b.place.nombre))
    else if (sort === 'total') list.sort((a, b) => b.total - a.total)
    else list = sortByNext(list)
    return list
  }, [state.places, state.visits, onlyActive, zona, q, sort])

  const totalVisits = rows.reduce((acc, r) => acc + r.visitCount, 0)
  const totalRevenue = rows.reduce((acc, r) => acc + r.total, 0)

  return (
    <div>
      <PageHeader
        title="Locales"
        subtitle={`${state.places.length} locales · ${zoneOptions.length} zonas · ${totalVisits} visitas en la selección`}
        actions={
          <button type="button" className="btn-primary" onClick={newPlace}>
            <Plus size={16} /> Nuevo local
          </button>
        }
      />

      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            className="input pl-9"
            placeholder="Buscar por local, zona o contacto…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select className="input w-auto" value={zona} onChange={(e) => setZona(e.target.value)}>
          <option value="">Todas las zonas</option>
          {zoneOptions.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <select
          className="input w-auto"
          value={sort}
          onChange={(e) => setSort(e.target.value as 'next' | 'name' | 'total')}
        >
          <option value="next">Ordenar: próxima visita</option>
          <option value="name">Ordenar: nombre</option>
          <option value="total">Ordenar: recaudación</option>
        </select>
        <label className="flex items-center gap-2 px-1 text-sm text-stone-600">
          <input
            type="checkbox"
            checked={onlyActive}
            onChange={(e) => setOnlyActive(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-200"
          />
          Solo activos
        </label>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Store size={34} />}
          title="Ningún local coincide con los filtros"
          description="Prueba a quitar la búsqueda o el filtro de zona."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-[11px] uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Local</th>
                  <th className="px-4 py-2.5 font-semibold">Última visita</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Frec.</th>
                  <th className="px-4 py-2.5 font-semibold">Próxima</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Media</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Total</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((row) => {
                  const days = daysUntil(row.nextDate)
                  return (
                    <tr
                      key={row.place.id}
                      className="cursor-pointer transition hover:bg-brand-50/30"
                      onClick={() => openPlace(row.place)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-[11px] font-bold text-stone-500">
                            {row.place.nombre.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-semibold text-stone-800">
                              {row.place.nombre}
                              {!row.place.activo && <Badge tone="neutral">inactivo</Badge>}
                            </p>
                            <p className="flex items-center gap-1 truncate text-xs text-stone-500">
                              <MapPin size={11} />
                              {row.place.zona || 'Sin zona'}
                              {row.place.contacto ? ` · ${row.place.contacto}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-600">
                        {row.lastVisit ? fmtDate(row.lastVisit.fecha) : '—'}
                      </td>
                      <td className="px-4 py-3 text-center text-stone-600">
                        <span
                          title={
                            row.avgFrequency
                              ? `Frecuencia configurada. Media real: ${row.avgFrequency} d.`
                              : 'Frecuencia configurada'
                          }
                        >
                          {row.place.frecuencia_default} d.
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span className="whitespace-nowrap font-medium text-stone-700">
                            {row.nextDate ? fmtDate(row.nextDate) : '—'}
                          </span>
                          {nextBadge(days)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-stone-600">
                        {eur(row.avgTicket)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-stone-800">
                        {eur(row.total)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-right">
                        <button
                          type="button"
                          className="rounded-md p-1.5 text-stone-400 transition hover:bg-brand-50 hover:text-brand-700"
                          title="Registrar visita"
                          onClick={(e) => {
                            e.stopPropagation()
                            newVisit(row.place.id)
                          }}
                        >
                          <Plus size={15} />
                        </button>
                        <button
                          type="button"
                          className="rounded-md p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                          title="Editar local"
                          onClick={(e) => {
                            e.stopPropagation()
                            editPlace(row.place)
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot className="border-t border-stone-200 bg-stone-50/80 text-sm">
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-stone-600" colSpan={5}>
                    {rows.length} locales en la selección
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-stone-900">
                    {eur(totalRevenue)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
