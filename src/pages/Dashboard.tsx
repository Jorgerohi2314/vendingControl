import {
  ArrowRight,
  CalendarDays,
  CircleDollarSign,
  Clock,
  HandCoins,
  Package,
  Plus,
  Store,
  Wallet,
} from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Page } from '../components/Sidebar'
import { Badge, EmptyState, KpiCard, PageHeader, SectionTitle } from '../components/ui'
import { useApp } from '../state'
import { useUI } from '../ui'
import {
  daysUntil,
  fmtDate,
  fmtDateLong,
  fmtMonthLabel,
  monthKey,
  monthTotals,
  purchaseNextDate,
  safeParse,
  sortByNext,
  summarizePlaces,
  todayISO,
} from '../lib/calc'
import { eur } from '../lib/format'

function dayParts(iso?: string | null) {
  const d = safeParse(iso)
  if (!d) return { day: '—', month: '' }
  return { day: format(d, 'd'), month: format(d, 'MMM', { locale: es }).replace('.', '') }
}

function daysLabel(days: number | null): string {
  if (days == null) return 'Sin fecha'
  if (days < 0) return `${Math.abs(days)} d. tarde`
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Mañana'
  return `En ${days} días`
}

function daysTone(days: number | null): 'red' | 'amber' | 'green' | 'neutral' {
  if (days == null) return 'neutral'
  if (days < 0) return 'red'
  if (days <= 3) return 'amber'
  if (days <= 7) return 'green'
  return 'neutral'
}

export function Dashboard({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const { state } = useApp()
  const { newVisit, openPlace } = useUI()

  const today = todayISO()
  const currentMonth = monthKey(today)
  const totals = monthTotals(state.visits, currentMonth)
  const activePlaces = state.places.filter((p) => p.activo)
  const summaries = sortByNext(
    summarizePlaces(state.places, state.visits).filter((s) => s.place.activo)
  )
  const overdue = summaries.filter((s) => s.daysToNext != null && s.daysToNext < 0)
  const dueSoon = summaries.filter(
    (s) => s.daysToNext != null && s.daysToNext >= 0 && s.daysToNext <= 7
  )
  const upcoming = summaries.filter((s) => s.nextDate).slice(0, 12)

  const nextPurchase = purchaseNextDate(state.purchases, state.settings.diasCompra)
  const purchaseDays = daysUntil(nextPurchase)

  const lastVisit = state.visits.slice().sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
  const lastPlace = lastVisit ? state.places.find((p) => p.id === lastVisit.place_id) : null

  if (state.places.length === 0) {
    return (
      <div>
        <PageHeader title="Hoy" subtitle={fmtDateLong(today)} />
        <EmptyState
          icon={<Store size={36} />}
          title="Aún no hay locales"
          description="Importa el Excel ALMENDRAS.xlsx desde Ajustes para cargar tus 41 locales y el histórico de visitas."
          action={
            <button type="button" className="btn-primary" onClick={() => onNavigate('settings')}>
              Ir a Ajustes para importar
            </button>
          }
        />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Hoy"
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <CalendarDays size={14} /> {fmtDateLong(today)}
            {overdue.length > 0 && <Badge tone="red">{overdue.length} atrasadas</Badge>}
            {dueSoon.length > 0 && <Badge tone="amber">{dueSoon.length} esta semana</Badge>}
          </span>
        }
        actions={
          <button type="button" className="btn-primary" onClick={() => newVisit()}>
            <Plus size={16} /> Registrar visita
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={`Recaudación ${fmtMonthLabel(currentMonth).toLowerCase()}`}
          value={eur(totals.recaudacion)}
          hint={`${totals.visits} visitas · ${totals.withRevenue} con caja`}
          icon={<CircleDollarSign size={17} />}
          tone="brand"
        />
        <KpiCard
          label="Tu ganancia neta (mes)"
          value={eur(totals.neta)}
          hint={`Comisión dueños ${eur(totals.comision)}`}
          icon={<Wallet size={17} />}
          tone="green"
        />
        <KpiCard
          label="Comisión a dueños (mes)"
          value={eur(totals.comision)}
          hint={`${state.settings.comisionPct * 100}% redondeo ${state.settings.redondeo}`}
          icon={<HandCoins size={17} />}
        />
        <KpiCard
          label="Visitas pendientes"
          value={overdue.length}
          hint={`${dueSoon.length} próximas en 7 días`}
          icon={<Clock size={17} />}
          tone={overdue.length > 0 ? 'red' : 'default'}
        />
      </div>

      <div className="card mt-4 flex flex-wrap items-center gap-3 p-4">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
            purchaseDays != null && purchaseDays < 0
              ? 'bg-red-100 text-red-700'
              : 'bg-brand-100 text-brand-700'
          }`}
        >
          <Package size={19} />
        </span>
        <div className="min-w-[200px] flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Próxima compra de almendras
          </p>
          <p className="text-sm font-semibold text-stone-800">
            {nextPurchase ? (
              <>
                {fmtDate(nextPurchase)}{' '}
                <span
                  className={
                    purchaseDays != null && purchaseDays < 0
                      ? 'text-red-600'
                      : 'text-stone-500'
                  }
                >
                  · {daysLabel(purchaseDays)}
                </span>
              </>
            ) : (
              <span className="text-stone-500">Sin compras registradas todavía</span>
            )}
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => onNavigate('purchases')}>
          Ver compras <ArrowRight size={15} />
        </button>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <SectionTitle
            title="Próximas visitas"
            subtitle="Ordenadas por la fecha estimada de la próxima visita"
            right={
              <button
                type="button"
                className="text-xs font-semibold text-brand-700 hover:underline"
                onClick={() => onNavigate('places')}
              >
                Ver todos los locales
              </button>
            }
          />
          {upcoming.length === 0 ? (
            <EmptyState
              icon={<CalendarDays size={30} />}
              title="No hay próximas visitas calculadas"
              description="Registra una visita para que la app calcule la siguiente fecha con la frecuencia del local."
              action={
                <button type="button" className="btn-primary" onClick={() => newVisit()}>
                  <Plus size={15} /> Registrar visita
                </button>
              }
            />
          ) : (
            <div className="space-y-2">
              {upcoming.map((s) => {
                const parts = dayParts(s.nextDate)
                const tone = daysTone(s.daysToNext)
                const boxTone =
                  tone === 'red'
                    ? 'bg-red-50 text-red-700 border-red-100'
                    : tone === 'amber'
                      ? 'bg-amber-50 text-amber-800 border-amber-100'
                      : 'bg-stone-50 text-stone-700 border-stone-200'
                return (
                  <div
                    key={s.place.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openPlace(s.place)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') openPlace(s.place)
                    }}
                    className="group flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2.5 transition hover:border-brand-300 hover:bg-brand-50/30"
                  >
                    <div
                      className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border ${boxTone}`}
                    >
                      <span className="text-[9px] font-bold uppercase leading-none">{parts.month}</span>
                      <span className="text-sm font-bold leading-tight">{parts.day}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-stone-800">
                        {s.place.nombre}
                      </p>
                      <p className="truncate text-xs text-stone-500">
                        {s.place.zona || 'Sin zona'}
                        {s.place.contacto ? ` · ${s.place.contacto}` : ''}
                        {s.lastVisit ? ` · última ${fmtDate(s.lastVisit.fecha)}` : ''}
                      </p>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-xs font-semibold text-stone-700">{fmtDate(s.nextDate)}</p>
                      <Badge tone={tone}>{daysLabel(s.daysToNext)}</Badge>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        newVisit(s.place.id)
                      }}
                      className="btn-ghost shrink-0 px-2 py-1 text-xs"
                      title="Registrar visita"
                    >
                      <Plus size={14} />
                      <span className="hidden md:inline">Registrar</span>
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="card p-5">
            <SectionTitle title="Resumen rápido" />
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-stone-500">Locales activos</dt>
                <dd className="font-semibold text-stone-800">{activePlaces.length}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-stone-500">Visitas atrasadas</dt>
                <dd className={`font-semibold ${overdue.length ? 'text-red-600' : 'text-stone-800'}`}>
                  {overdue.length}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-stone-500">Próximos 7 días</dt>
                <dd className="font-semibold text-stone-800">{dueSoon.length}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-stone-500">Sin fecha calculada</dt>
                <dd className="font-semibold text-stone-800">
                  {summaries.filter((s) => !s.nextDate).length}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-stone-500">Visitas totales</dt>
                <dd className="font-semibold text-stone-800">{state.visits.length}</dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-stone-100 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Última visita registrada
              </p>
              {lastVisit && lastPlace ? (
                <div className="mt-1.5">
                  <p className="text-sm font-semibold text-stone-800">{lastPlace.nombre}</p>
                  <p className="text-xs text-stone-500">
                    {fmtDate(lastVisit.fecha)} · {eur(lastVisit.recaudacion)}
                  </p>
                </div>
              ) : (
                <p className="mt-1.5 text-sm text-stone-500">Todavía no hay visitas.</p>
              )}
            </div>

            <button
              type="button"
              className="btn-secondary mt-4 w-full"
              onClick={() => onNavigate('places')}
            >
              Ver todos los locales <ArrowRight size={15} />
            </button>
          </div>

          <div className="card bg-[#17211c] p-5 text-stone-200">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-300">
              Cómo funciona
            </p>
            <p className="mt-2 text-sm leading-relaxed text-stone-300">
              La comisión se calcula automáticamente al {state.settings.comisionPct * 100}% y puedes
              ajustarla en cada visita. La próxima visita se calcula con la fecha de la última visita
              más la frecuencia del local.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
