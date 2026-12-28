import { CalendarPlus, Package, Pencil, Plus, Scale, Trash2, Wallet } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import { useUI } from '../ui'
import { useToast } from '../components/Toast'
import { Badge, EmptyState, KpiCard, PageHeader, SectionTitle } from '../components/ui'
import {
  daysUntil,
  fmtDate,
  purchaseNextDate,
  purchaseTotals,
  round2,
} from '../lib/calc'
import { eur, kg, num } from '../lib/format'
import { googleCalendarUrl } from '../lib/ics'

export function Purchases() {
  const { state, refresh } = useApp()
  const { newPurchase, editPurchase } = useUI()
  const { push } = useToast()

  const purchases = state.purchases
  const totals = purchaseTotals(purchases)
  const nextDate = purchaseNextDate(purchases, state.settings.diasCompra)
  const nextDays = daysUntil(nextDate)
  const last = purchases[0]

  async function handleDelete(id: number, fecha: string) {
    if (!window.confirm(`¿Eliminar la compra del ${fmtDate(fecha)}?`)) return
    try {
      await api.deletePurchase(id)
      await refresh()
      push('Compra eliminada', 'info')
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo eliminar', 'error')
    }
  }

  function addToCalendar() {
    if (!nextDate) return
    const url = googleCalendarUrl({
      title: 'Compra de almendras',
      date: nextDate,
      details: `Ciclo de compra cada ${state.settings.diasCompra} días. Reparto previsto en los locales.`,
    })
    api.openExternal(url)
  }

  return (
    <div>
      <PageHeader
        title="Compras de almendras"
        subtitle={`Ciclo independiente de ${state.settings.diasCompra} días para comprar y repartir producto`}
        actions={
          <button type="button" className="btn-primary" onClick={newPurchase}>
            <Plus size={16} /> Nueva compra
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Almendra comprada"
          value={kg(totals.kg)}
          hint={`${totals.count} compras registradas`}
          icon={<Scale size={17} />}
          tone="brand"
        />
        <KpiCard
          label="Coste total"
          value={eur(totals.cost)}
          hint={last ? `Última compra ${fmtDate(last.fecha)}` : 'Sin compras'}
          icon={<Wallet size={17} />}
        />
        <KpiCard
          label="Coste medio por kg"
          value={totals.costPerKg != null ? `${num(totals.costPerKg)} €/kg` : '—'}
          hint="Calculado sobre todas las compras"
        />
        <KpiCard
          label="Próxima compra"
          value={nextDate ? fmtDate(nextDate) : '—'}
          hint={
            nextDays == null
              ? 'Sin datos'
              : nextDays < 0
                ? `${Math.abs(nextDays)} días de atraso`
                : nextDays === 0
                  ? 'Hoy'
                  : `En ${nextDays} días`
          }
          icon={<Package size={17} />}
          tone={nextDays != null && nextDays < 0 ? 'red' : 'green'}
        />
      </div>

      {nextDate && (
        <div className="card mt-4 flex flex-wrap items-center gap-3 p-4">
          <div className="flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              Próximo recordatorio
            </p>
            <p className="text-sm font-semibold text-stone-800">
              Compra de almendras el {fmtDate(nextDate)}
              {nextDays != null && (
                <span className="ml-2">
                  <Badge tone={nextDays < 0 ? 'red' : nextDays <= 7 ? 'amber' : 'green'}>
                    {nextDays < 0 ? `${Math.abs(nextDays)} d. tarde` : nextDays === 0 ? 'Hoy' : `En ${nextDays} d.`}
                  </Badge>
                </span>
              )}
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={addToCalendar}>
            <CalendarPlus size={15} /> Añadir a Google Calendar
          </button>
        </div>
      )}

      <div className="card mt-5 p-5">
        <SectionTitle
          title="Historial de compras"
          subtitle="Cada compra guarda fecha, kilos y coste total"
        />
        {purchases.length === 0 ? (
          <EmptyState
            icon={<Package size={32} />}
            title="Todavía no hay compras"
            description="Registra la primera compra de almendras para controlar el coste por kilo y la próxima fecha del ciclo."
            action={
              <button type="button" className="btn-primary" onClick={newPurchase}>
                <Plus size={15} /> Registrar compra
              </button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-stone-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-[11px] uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Fecha</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Cantidad</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Coste total</th>
                  <th className="px-4 py-2.5 text-right font-semibold">€/kg</th>
                  <th className="px-4 py-2.5 font-semibold">Notas</th>
                  <th className="px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {purchases.map((p) => {
                  const perKg =
                    p.coste != null && p.cantidad_kg ? round2(p.coste / p.cantidad_kg) : null
                  return (
                    <tr key={p.id} className="hover:bg-stone-50/70">
                      <td className="whitespace-nowrap px-4 py-2.5 font-medium text-stone-700">
                        {fmtDate(p.fecha)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-stone-600">
                        {kg(p.cantidad_kg)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-stone-800">
                        {eur(p.coste)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-stone-600">
                        {perKg != null ? `${num(perKg)} €` : '—'}
                      </td>
                      <td className="max-w-[280px] px-4 py-2.5 text-xs text-stone-500">
                        <span className="line-clamp-2">{p.notas || '—'}</span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right">
                        <button
                          type="button"
                          className="rounded-md p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-brand-700"
                          onClick={() => editPurchase(p)}
                          title="Editar"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="rounded-md p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                          onClick={() => handleDelete(p.id, p.fecha)}
                          title="Eliminar"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot className="border-t border-stone-200 bg-stone-50/80">
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-stone-600">
                    {purchases.length} compras
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-stone-900">{kg(totals.kg)}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-stone-900">{eur(totals.cost)}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-stone-600">
                    {totals.costPerKg != null ? `${num(totals.costPerKg)} €` : '—'}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
