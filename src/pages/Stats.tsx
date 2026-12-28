import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowDownRight, ArrowUpRight, Clock, Minus, TrendingUp, Wallet } from 'lucide-react'
import { useApp } from '../state'
import {
  cycleStats,
  fmtMonthLabel,
  fmtMonthShort,
  monthKey,
  monthTotals,
  monthlyStats,
  todayISO,
  zoneStats,
} from '../lib/calc'
import { eur, pct } from '../lib/format'
import { Badge, KpiCard, PageHeader, SectionTitle } from '../components/ui'

function Trend({ value }: { value: number | null }) {
  if (value == null)
    return (
      <span className="inline-flex items-center gap-1 text-xs text-stone-400">
        <Minus size={12} /> —
      </span>
    )
  if (value > 0)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
        <ArrowUpRight size={13} /> {pct(value)}
      </span>
    )
  if (value < 0)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
        <ArrowDownRight size={13} /> {pct(value)}
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 text-xs text-stone-500">
      <Minus size={12} /> 0 %
    </span>
  )
}

export function Stats() {
  const { state } = useApp()
  const [mes, setMes] = useState(monthKey(todayISO()))

  const monthRows = useMemo(() => monthlyStats(state.visits), [state.visits])
  const options = useMemo(() => {
    const keys = new Set(monthRows.map((r) => r.key))
    keys.add(monthKey(todayISO()))
    keys.add(mes)
    return Array.from(keys).sort().reverse()
  }, [monthRows, mes])

  const totals = monthTotals(state.visits, mes)
  const zones = zoneStats(state.places, state.visits, mes)
  const cycles = cycleStats(state.places, state.visits).filter((c) => c.visitCount > 0)

  const chartData = monthRows
    .slice()
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-12)
    .map((r) => ({
      mes: fmtMonthShort(r.key),
      recaudacion: r.recaudacion,
      neta: r.neta,
    }))

  const paidVisits = state.visits.filter((v) => v.recaudacion != null)
  const globalAvg = paidVisits.length
    ? paidVisits.reduce((acc, v) => acc + (v.recaudacion ?? 0), 0) / paidVisits.length
    : null
  const intervalRows = cycles.filter((c) => c.avgInterval != null)
  const globalInterval = intervalRows.length
    ? Math.round(
        intervalRows.reduce((acc, c) => acc + (c.avgInterval ?? 0), 0) / intervalRows.length
      )
    : null
  const bestPerDay = cycles
    .filter((c) => c.revenuePerDay != null)
    .sort((a, b) => (b.revenuePerDay ?? 0) - (a.revenuePerDay ?? 0))[0]
  const maxZone = Math.max(...zones.map((z) => z.recaudacion), 1)

  return (
    <div>
      <PageHeader
        title="Estadísticas"
        subtitle="Resultados por mes y comportamiento entre reabastecimientos"
        actions={
          <select className="input w-auto" value={mes} onChange={(e) => setMes(e.target.value)}>
            {options.map((m) => (
              <option key={m} value={m}>
                {fmtMonthLabel(m)}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={`Recaudación ${fmtMonthLabel(mes).toLowerCase()}`}
          value={eur(totals.recaudacion)}
          hint={`${totals.withRevenue} ${totals.withRevenue === 1 ? 'visita' : 'visitas'} con caja`}
          tone="brand"
        />
        <KpiCard
          label="Ganancia neta del mes"
          value={eur(totals.neta)}
          hint={`Comisión ${eur(totals.comision)}`}
          tone="green"
          icon={<Wallet size={17} />}
        />
        <KpiCard
          label="Media por visita (global)"
          value={eur(globalAvg)}
          hint={`${paidVisits.length} visitas con recaudación`}
          icon={<TrendingUp size={17} />}
        />
        <KpiCard
          label="Intervalo medio entre visitas"
          value={globalInterval != null ? `${globalInterval} días` : '—'}
          hint="Media de todos los locales"
          icon={<Clock size={17} />}
        />
      </div>

      <div className="card mt-5 p-5">
        <SectionTitle
          title="Evolución mensual"
          subtitle="Recaudación total y ganancia neta de los últimos meses"
        />
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" />
              <XAxis
                dataKey="mes"
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <Tooltip
                formatter={(value) => eur(Number(value ?? 0))}
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid #e7e5e4',
                  fontSize: 12,
                  boxShadow: '0 8px 24px -12px rgba(28,25,23,.25)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey="recaudacion"
                name="Recaudación"
                fill="#c48328"
                radius={[5, 5, 0, 0]}
                maxBarSize={46}
                isAnimationActive={false}
              />
              <Bar
                dataKey="neta"
                name="Ganancia neta"
                fill="#10b981"
                radius={[5, 5, 0, 0]}
                maxBarSize={46}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="card p-5">
          <SectionTitle title="Por zona" subtitle={fmtMonthLabel(mes)} />
          {zones.every((z) => z.recaudacion === 0) ? (
            <p className="py-6 text-center text-sm text-stone-500">
              No hay recaudación registrada en este mes.
            </p>
          ) : (
            <div className="space-y-3">
              {zones
                .filter((z) => z.recaudacion > 0)
                .map((z) => (
                  <div key={z.zona}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-medium text-stone-700">{z.zona}</span>
                      <span className="font-semibold text-stone-800">{eur(z.recaudacion)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.max(3, (z.recaudacion / maxZone) * 100)}%` }}
                      />
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-400">
                      {z.visits} visitas · {z.places} locales · neto {eur(z.neta)}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="card p-5">
          <SectionTitle title="Resumen global" subtitle="Datos de todo el histórico" />
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-stone-500">Visitas registradas</dt>
              <dd className="font-semibold text-stone-800">{state.visits.length}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-stone-500">Recaudación histórica</dt>
              <dd className="font-semibold text-stone-800">
                {eur(paidVisits.reduce((acc, v) => acc + (v.recaudacion ?? 0), 0))}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-stone-500">Ganancia neta histórica</dt>
              <dd className="font-semibold text-emerald-700">
                {eur(paidVisits.reduce((acc, v) => acc + (v.neta ?? 0), 0))}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-stone-500">Mejor €/día</dt>
              <dd className="text-right">
                {bestPerDay ? (
                  <span>
                    <span className="font-semibold text-stone-800">{bestPerDay.place.nombre}</span>
                    <span className="ml-1 text-xs text-stone-500">
                      {eur(bestPerDay.revenuePerDay)}/día
                    </span>
                  </span>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-stone-500">Locales con histórico</dt>
              <dd className="font-semibold text-stone-800">{cycles.length}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-stone-500">Compras de almendras</dt>
              <dd className="font-semibold text-stone-800">{state.purchases.length}</dd>
            </div>
          </dl>
          <div className="mt-4 rounded-xl bg-stone-50 px-3 py-2 text-[11px] leading-relaxed text-stone-500">
            El intervalo medio se calcula con los días reales entre visitas consecutivas de cada
            local. La media por visita usa solo visitas con recaudación.
          </div>
        </div>
      </div>

      <div className="card mt-5 p-5">
        <SectionTitle
          title="Entre reabastecimientos"
          subtitle="Rendimiento y cadencia real de cada local (ordenado por media por visita)"
        />
        <div className="max-h-[460px] overflow-auto rounded-xl border border-stone-200">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-stone-50 text-[11px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-3 py-2 font-semibold">Local</th>
                <th className="px-3 py-2 text-center font-semibold">Visitas</th>
                <th className="px-3 py-2 text-center font-semibold">Intervalo</th>
                <th className="px-3 py-2 text-center font-semibold">Rango</th>
                <th className="px-3 py-2 text-right font-semibold">Media</th>
                <th className="px-3 py-2 text-right font-semibold">€/día</th>
                <th className="px-3 py-2 text-right font-semibold">Tendencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {cycles.map((c) => (
                <tr key={c.place.id} className="hover:bg-stone-50/70">
                  <td className="px-3 py-2">
                    <p className="font-medium text-stone-800">{c.place.nombre}</p>
                    <p className="text-[11px] text-stone-500">{c.place.zona || 'Sin zona'}</p>
                  </td>
                  <td className="px-3 py-2 text-center text-stone-600">{c.visitCount}</td>
                  <td className="px-3 py-2 text-center">
                    {c.avgInterval != null ? (
                      <Badge tone="neutral">{c.avgInterval} d.</Badge>
                    ) : (
                      <span className="text-xs text-stone-400">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-center text-xs text-stone-500">
                    {c.minInterval != null && c.maxInterval != null
                      ? `${c.minInterval} – ${c.maxInterval} d.`
                      : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-stone-800">
                    {eur(c.avgRevenue)}
                  </td>
                  <td className="px-3 py-2 text-right text-stone-600">{eur(c.revenuePerDay)}</td>
                  <td className="px-3 py-2 text-right">
                    <Trend value={c.trendPct} />
                  </td>
                </tr>
              ))}
              {cycles.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-stone-500">
                    Aún no hay visitas suficientes para calcular ciclos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
