import { useMemo, useState } from 'react'
import { Download, Plus, Search } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import { useUI } from '../ui'
import { useToast } from '../components/Toast'
import { EmptyState, PageHeader } from '../components/ui'
import { VisitTable } from '../components/VisitTable'
import { fmtMonthLabel, visitTotals } from '../lib/calc'
import { eur } from '../lib/format'
import { visitsToCsv } from '../lib/csv'
import type { Visit } from '../types'

export function Visits() {
  const { state } = useApp()
  const { newVisit } = useUI()
  const { push } = useToast()

  const [q, setQ] = useState('')
  const [zona, setZona] = useState('')
  const [mes, setMes] = useState('')
  const [soloAjustadas, setSoloAjustadas] = useState(false)

  const byId = useMemo(() => new Map(state.places.map((p) => [p.id, p])), [state.places])

  const months = useMemo(
    () => Array.from(new Set(state.visits.map((v) => v.fecha.slice(0, 7)))).sort().reverse(),
    [state.visits]
  )
  const zoneOptions = useMemo(
    () => Array.from(new Set(state.places.map((p) => p.zona || 'Sin zona'))).sort(),
    [state.places]
  )

  const rows = useMemo(() => {
    let list = state.visits.slice()
    if (mes) list = list.filter((v) => v.fecha.startsWith(mes))
    if (zona) {
      list = list.filter((v) => {
        const p = byId.get(v.place_id)
        return (p?.zona || 'Sin zona') === zona
      })
    }
    if (soloAjustadas) list = list.filter((v) => v.comision_manual === 1 || v.neta_manual === 1)
    const needle = q.trim().toLowerCase()
    if (needle) {
      list = list.filter((v) => {
        const p = byId.get(v.place_id)
        return (
          p?.nombre.toLowerCase().includes(needle) ||
          p?.zona.toLowerCase().includes(needle) ||
          v.notas.toLowerCase().includes(needle)
        )
      })
    }
    return list
  }, [state.visits, byId, mes, zona, soloAjustadas, q])

  const totals = useMemo(() => visitTotals(rows), [rows])

  const groups = useMemo(() => {
    const map = new Map<string, Visit[]>()
    for (const v of rows) {
      const key = v.fecha.slice(0, 7)
      const list = map.get(key) ?? []
      list.push(v)
      map.set(key, list)
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, visits]) => ({ key, visits, totals: visitTotals(visits) }))
  }, [rows])

  async function handleExport() {
    try {
      const content = visitsToCsv(rows, state.places)
      const result = await api.exportText({
        content,
        defaultName: `visitas-${mes || 'todas'}.csv`,
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      })
      if (!result.canceled) push(`CSV exportado (${rows.length} visitas)`)
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo exportar', 'error')
    }
  }

  return (
    <div>
      <PageHeader
        title="Visitas por mes"
        subtitle={`${state.visits.length} visitas registradas en total`}
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={handleExport}>
              <Download size={15} /> Exportar CSV
            </button>
            <button type="button" className="btn-primary" onClick={() => newVisit()}>
              <Plus size={16} /> Nueva visita
            </button>
          </>
        }
      />

      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
          />
          <input
            className="input pl-9"
            placeholder="Buscar por local, zona o nota…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select className="input w-auto" value={mes} onChange={(e) => setMes(e.target.value)}>
          <option value="">Todos los meses</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {fmtMonthLabel(m)}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={zona} onChange={(e) => setZona(e.target.value)}>
          <option value="">Todas las zonas</option>
          {zoneOptions.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 px-1 text-sm text-stone-600">
          <input
            type="checkbox"
            checked={soloAjustadas}
            onChange={(e) => setSoloAjustadas(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-200"
          />
          Solo ajustes manuales
        </label>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="card px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Recaudación filtrada
          </p>
          <p className="text-xl font-bold text-stone-900">{eur(totals.recaudacion)}</p>
        </div>
        <div className="card px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Comisión dueños
          </p>
          <p className="text-xl font-bold text-stone-900">{eur(totals.comision)}</p>
        </div>
        <div className="card px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Ganancia neta
          </p>
          <p className="text-xl font-bold text-emerald-700">{eur(totals.neta)}</p>
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          title="No hay visitas con estos filtros"
          description="Cambia el mes, la zona o la búsqueda. También puedes registrar una visita nueva."
          action={
            <button type="button" className="btn-primary" onClick={() => newVisit()}>
              <Plus size={15} /> Nueva visita
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.key} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-stone-50/70 px-4 py-3">
                <div>
                  <h2 className="text-sm font-bold text-stone-800">{fmtMonthLabel(group.key)}</h2>
                  <p className="text-[11px] text-stone-500">
                    {group.totals.count} visitas · {group.totals.withRevenue} con caja
                  </p>
                </div>
                <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                  <div>
                    <dt className="text-stone-400">Recaudación</dt>
                    <dd className="font-bold text-stone-800">{eur(group.totals.recaudacion)}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-400">Comisión</dt>
                    <dd className="font-bold text-stone-800">{eur(group.totals.comision)}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-400">Neta</dt>
                    <dd className="font-bold text-emerald-700">{eur(group.totals.neta)}</dd>
                  </div>
                </dl>
              </div>
              <VisitTable visits={group.visits} places={state.places} showFooter={false} />
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
