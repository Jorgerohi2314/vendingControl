import {
  BarChart3,
  CalendarRange,
  LayoutDashboard,
  Package,
  Plus,
  ReceiptText,
  Settings,
  Sprout,
  Store,
} from 'lucide-react'
import { useUI } from '../ui'
import { useApp } from '../state'
import { sortByNext, summarizePlaces, todayISO, monthKey } from '../lib/calc'

export type Page =
  | 'dashboard'
  | 'places'
  | 'visits'
  | 'visitsByPurchase'
  | 'stats'
  | 'purchases'
  | 'settings'

const items: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Hoy', icon: LayoutDashboard },
  { id: 'places', label: 'Locales', icon: Store },
  { id: 'visits', label: 'Visitas por mes', icon: ReceiptText },
  { id: 'visitsByPurchase', label: 'Visitas por compra', icon: CalendarRange },
  { id: 'stats', label: 'Estadísticas', icon: BarChart3 },
  { id: 'purchases', label: 'Compras', icon: Package },
  { id: 'settings', label: 'Ajustes', icon: Settings },
]

export function Sidebar({ page, onNavigate }: { page: Page; onNavigate: (page: Page) => void }) {
  const { newVisit } = useUI()
  const { state } = useApp()

  const summaries = summarizePlaces(state.places, state.visits).filter((s) => s.place.activo)
  const pending = sortByNext(summaries).filter((s) => s.daysToNext != null && s.daysToNext <= 0).length
  const currentMonth = monthKey(todayISO())
  const visitsThisMonth = state.visits.filter((v) => monthKey(v.fecha) === currentMonth).length

  return (
    <aside className="flex w-64 shrink-0 flex-col bg-[#17211c] text-stone-300">
      <div className="flex items-center gap-3 px-5 py-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-stone-900 shadow-lg shadow-brand-900/30">
          <Sprout size={21} strokeWidth={2.4} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-white">VendingControl</p>
          <p className="text-[11px] text-stone-400">Control de almendras</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {items.map((item) => {
          const Icon = item.icon
          const active = page === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-white/10 text-white shadow-inner'
                  : 'text-stone-400 hover:bg-white/5 hover:text-stone-200'
              }`}
            >
              <Icon size={17} className={active ? 'text-brand-300' : 'text-stone-500 group-hover:text-stone-300'} />
              <span className="flex-1 text-left">{item.label}</span>
              {item.id === 'dashboard' && pending > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {pending}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="space-y-2 px-3 pb-2">
        <button
          type="button"
          onClick={() => newVisit()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-3 py-2.5 text-sm font-bold text-stone-900 transition hover:bg-brand-400"
        >
          <Plus size={17} strokeWidth={2.6} /> Nueva visita
        </button>
        <p className="px-1 text-center text-[11px] text-stone-500">
          {visitsThisMonth} visitas · {currentMonth.split('-')[1]}/{currentMonth.split('-')[0]}
        </p>
      </div>

      <div className="border-t border-white/5 px-5 py-3 text-[11px] text-stone-500">
        Datos guardados en tu equipo
      </div>
    </aside>
  )
}
