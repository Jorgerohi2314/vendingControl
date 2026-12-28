import { useMemo, useState } from 'react'
import { CalendarRange, ChevronDown, Download, Package, Search, Wallet } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import { useToast } from '../components/Toast'
import { Badge, EmptyState, KpiCard, PageHeader } from '../components/ui'
import { VisitTable } from '../components/VisitTable'
import { CYCLE_ANCHOR, purchaseCycleStats, fmtDate, visitTotals } from '../lib/calc'
import { eur, kg } from '../lib/format'
import { visitsToCsv } from '../lib/csv'

function Metric({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'green' | 'red'
}) {
  return (
    <div className="text-right">
      <dt className="text-stone-400">{label}</dt>
      <dd
        className={`font-bold ${
          tone === 'green' ? 'text-emerald-700' : tone === 'red' ? 'text-red-600' : 'text-stone-800'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

export function VisitsByPurchase() {
  const { state } = useApp()
  const { push } = useToast()

  const [q, setQ] = useState('')
  const [zona, setZona] = useState('')
  const [toggled, setToggled] = useState<Set<number>>(new Set())

  const byId = useMemo(() => new Map(state.places.map((p) => [p.id, p])), [state.places])
  const zoneOptions = useMemo(
    () => Array.from(new Set(state.places.map((p) => p.zona || 'Sin zona'))).sort(),
    [state.places]
  )

  const filtered = useMemo(() => {
    let list = state.visits.slice()
    if (zona) {
      list = list.filter((v) => (byId.get(v.place_id)?.zona || 'Sin zona') === zona)
    }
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
  }, [state.visits, byId, zona, q])

  const totals = useMemo(() => visitTotals(filtered), [filtered])
  const cycles = useMemo(
    () =>
      purchaseCycleStats(filtered, state.purchases, CYCLE_ANCHOR, state.settings.diasCompra),
    [filtered, state.purchases, state.settings.diasCompra]
  )
  const current = cycles.find((c) => c.isCurrent) ?? null

  function isOpen(index: number, isCurrent: boolean) {
    return toggled.has(index) ? !isCurrent : isCurrent
  }

  function toggle(index: number) {
    setToggled((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  async function handleExport() {
    try {
      const content = visitsToCsv(filtered, state.places)
      const result = await api.exportText({
        content,
        defaultName: 'visitas-por-compra.csv',
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      })
      if (!result.canceled) push(`CSV exportado (${filtered.length} visitas)`)
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo exportar', 'error')
    }
  }

  return (
    <div>
      <PageHeader
        title="Visitas por compra"
        subtitle={`Ciclos de ${state.settings.diasCompra} días desde el ${fmtDate(CYCLE_ANCHOR)}`}
        actions={
          <button type="button" className="btn-secondary" onClick={handleExport}>
            <Download size={15} /> Exportar CSV
          </button>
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
        <select className="input w-auto" value={zona} onChange={(e) => setZona(e.target.value)}>
          <option value="">Todas las zonas</option>
          {zoneOptions.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Recaudación filtrada"
          value={eur(totals.recaudacion)}
          hint={`${totals.count} visitas · ${totals.withRevenue} con caja`}
          icon={<CalendarRange size={17} />}
          tone="brand"
        />
        <KpiCard
          label="Ganancia neta"
          value={eur(totals.neta)}
          hint={`Comisión dueños ${eur(totals.comision)}`}
          icon={<Wallet size={17} />}
          tone="green"
        />
        <KpiCard
          label="Ciclo en curso"
          value={current ? `${fmtDate(current.start)} – ${fmtDate(current.lastDay)}` : '—'}
          hint={
            current
              ? `${current.visitCount} visitas · ${current.days} días transcurridos`
              : 'Sin datos'
          }
        />
        <KpiCard
          label="Compra del ciclo"
          value={
            current?.purchases.length
              ? `${kg(current.kg)} · ${eur(current.coste)}`
              : 'Sin compra'
          }
          hint={
            current?.margin != null
              ? `Margen tras la compra ${eur(current.margin)}`
              : 'Registra la compra en la página Compras'
          }
          icon={<Package size={17} />}
          tone={current?.margin != null && current.margin < 0 ? 'red' : 'default'}
        />
      </div>

      <div className="mt-4 rounded-xl border border-stone-200 bg-white/70 px-4 py-2.5 text-[11px] leading-relaxed text-stone-500">
        Cada ciclo empieza el {fmtDate(CYCLE_ANCHOR)} y dura {state.settings.diasCompra} días: el
        día de inicio está incluido y el día de inicio del siguiente ciclo ya pertenece al nuevo.
        Las visitas anteriores a esa fecha se agrupan en sus ciclos correspondientes.
      </div>

      {totals.count === 0 ? (
        <div className="mt-5">
          <EmptyState
            title="No hay visitas con estos filtros"
            description="Cambia la zona o la búsqueda para ver los ciclos de compra."
          />
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {cycles.map((cycle) => {
            const open = isOpen(cycle.index, cycle.isCurrent)

            if (cycle.visitCount === 0 && cycle.purchases.length === 0) {
              return (
                <div
                  key={cycle.index}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-stone-200 bg-white/60 px-4 py-2 text-xs text-stone-400"
                >
                  <span className="flex items-center gap-2">
                    <span className="font-semibold text-stone-600">
                      {fmtDate(cycle.start)} – {fmtDate(cycle.lastDay)}
                    </span>
                    {cycle.isCurrent && <Badge tone="green">En curso</Badge>}
                  </span>
                  <span>Sin visitas ni compra</span>
                </div>
              )
            }

            return (
              <section
                key={cycle.index}
                className={`card overflow-hidden ${
                  cycle.isCurrent ? 'ring-2 ring-brand-300/70' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-stone-800">
                        {fmtDate(cycle.start)} – {fmtDate(cycle.lastDay)}
                      </h2>
                      {cycle.isCurrent && <Badge tone="green">En curso</Badge>}
                      {cycle.visitCount === 0 && <Badge tone="neutral">Sin visitas</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-500">
                      {cycle.visitCount} visitas · {cycle.withRevenue} con caja · {cycle.days} días
                    </p>
                  </div>
                  <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                    <Metric label="Recaudación" value={eur(cycle.recaudacion)} />
                    <Metric label="Comisión" value={eur(cycle.comision)} />
                    <Metric label="Neta" value={eur(cycle.neta)} tone="green" />
                    <Metric label="Media" value={eur(cycle.avgRevenue)} />
                    <Metric label="€/día" value={eur(cycle.revenuePerDay)} />
                  </dl>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 px-4 py-2 text-xs">
                  <Package size={14} className="text-stone-400" />
                  {cycle.purchases.length ? (
                    <>
                      <span className="text-stone-600">
                        Compra de almendras: <strong>{kg(cycle.kg)}</strong> ·{' '}
                        <strong>{eur(cycle.coste)}</strong>
                      </span>
                      {cycle.margin != null && (
                        <Badge tone={cycle.margin >= 0 ? 'green' : 'red'}>
                          Margen {eur(cycle.margin)}
                        </Badge>
                      )}
                    </>
                  ) : (
                    <span className="text-stone-400">Sin compra registrada en este ciclo</span>
                  )}
                </div>

                {cycle.visitCount > 0 && (
                  <div className="border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => toggle(cycle.index)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2 text-xs font-semibold text-stone-600 transition hover:bg-stone-50"
                    >
                      <span>
                        {open
                          ? 'Ocultar visitas'
                          : `Ver ${cycle.visitCount} ${
                              cycle.visitCount === 1 ? 'visita' : 'visitas'
                            }`}
                      </span>
                      <ChevronDown
                        size={15}
                        className={`transition ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {open && (
                      <VisitTable
                        visits={cycle.visits}
                        places={state.places}
                        showFooter={false}
                      />
                    )}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
