import { useEffect } from 'react'
import { Pencil, Plus, StickyNote, Trash2 } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import type { Place, Visit } from '../types'
import { daysUntil, fmtDate, nextVisitDate, summarizePlaces } from '../lib/calc'
import { eur } from '../lib/format'
import { Badge, EmptyState, KpiCard } from './ui'
import { Modal } from './Modal'
import { useToast } from './Toast'

export function PlaceDetailModal({
  placeId,
  onClose,
  onEditPlace,
  onNewVisit,
  onEditVisit,
}: {
  placeId: number
  onClose: () => void
  onEditPlace: (place: Place) => void
  onNewVisit: (placeId: number) => void
  onEditVisit: (visit: Visit) => void
}) {
  const { state, refresh } = useApp()
  const { push } = useToast()

  const place = state.places.find((p) => p.id === placeId)

  useEffect(() => {
    if (!place) onClose()
  }, [place, onClose])

  if (!place) return null

  const visits = state.visits
    .filter((v) => v.place_id === placeId)
    .slice()
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
  const summary = summarizePlaces([place], state.visits)[0]
  const nextDate = nextVisitDate(place, summary.lastVisit)
  const nextDays = daysUntil(nextDate)

  async function handleDeleteVisit(visit: Visit) {
    if (!window.confirm(`¿Eliminar la visita del ${fmtDate(visit.fecha)}?`)) return
    try {
      await api.deleteVisit(visit.id)
      await refresh()
      push('Visita eliminada', 'info')
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo eliminar la visita', 'error')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={place.nombre}
      subtitle={`${place.zona || 'Sin zona'}${place.contacto ? ` · ${place.contacto}` : ''}`}
      footer={
        <div className="flex w-full items-center justify-between">
          <button type="button" className="btn-secondary" onClick={() => onEditPlace(place)}>
            <Pencil size={15} /> Editar local
          </button>
          <button type="button" className="btn-primary" onClick={() => onNewVisit(place.id)}>
            <Plus size={15} /> Nueva visita
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Recaudación total"
            value={eur(summary.total)}
            hint={`${summary.paidVisits} ${summary.paidVisits === 1 ? 'visita' : 'visitas'} con caja`}
          />
          <KpiCard label="Tu ganancia neta" value={eur(summary.neta)} hint={`Comisión ${eur(summary.comision)}`} />
          <KpiCard label="Media por visita" value={eur(summary.avgTicket)} hint="Recaudación media" />
          <KpiCard
            label="Próxima visita"
            value={nextDate ? fmtDate(nextDate) : '—'}
            hint={
              nextDays == null
                ? `Cada ${place.frecuencia_default} días`
                : nextDays < 0
                  ? `${Math.abs(nextDays)} días de atraso · cada ${place.frecuencia_default} d.`
                  : nextDays === 0
                    ? `Hoy · cada ${place.frecuencia_default} d.`
                    : `En ${nextDays} días · cada ${place.frecuencia_default} d.`
            }
            tone={nextDays != null && nextDays < 0 ? 'red' : 'brand'}
          />
        </div>

        {(place.notas || place.contacto) && (
          <div className="flex flex-wrap items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm">
            <StickyNote size={16} className="mt-0.5 shrink-0 text-stone-400" />
            <div className="space-y-1">
              {place.contacto && (
                <p className="text-stone-700">
                  <span className="font-semibold">Contacto:</span> {place.contacto}
                </p>
              )}
              {place.notas && <p className="text-stone-600">{place.notas}</p>}
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-600">
              Historial de visitas
            </h3>
            <Badge tone="neutral">{visits.length} {visits.length === 1 ? 'registro' : 'registros'}</Badge>
          </div>

          {visits.length === 0 ? (
            <EmptyState
              title="Todavía no hay visitas"
              description="Registra la primera visita para empezar a calcular medias y próximas fechas."
              action={
                <button type="button" className="btn-primary" onClick={() => onNewVisit(place.id)}>
                  <Plus size={15} /> Registrar visita
                </button>
              }
            />
          ) : (
            <div className="max-h-[360px] overflow-auto rounded-xl border border-stone-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-stone-50 text-[11px] uppercase tracking-wide text-stone-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Fecha</th>
                    <th className="px-3 py-2 text-right font-semibold">Recaudado</th>
                    <th className="px-3 py-2 text-right font-semibold">Dueño</th>
                    <th className="px-3 py-2 text-right font-semibold">Neto</th>
                    <th className="px-3 py-2 text-center font-semibold" title="Frecuencia aplicada en esa visita (histórico)">
                      Frec. aplicada
                    </th>
                    <th className="px-3 py-2 font-semibold">Notas</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {visits.map((v) => (
                    <tr key={v.id} className="hover:bg-stone-50/70">
                      <td className="whitespace-nowrap px-3 py-2 font-medium text-stone-700">
                        {fmtDate(v.fecha)}
                        {v.recaudado === 0 && (
                          <span className="ml-1.5">
                            <Badge tone="amber">sin caja</Badge>
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                        {eur(v.recaudacion)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right text-stone-600">
                        {eur(v.comision)}
                        {(v.comision_manual || v.neta_manual) === 1 && (
                          <span className="ml-1 text-amber-500" title="Ajuste manual">
                            •
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-emerald-700">
                        {eur(v.neta)}
                      </td>
                      <td className="px-3 py-2 text-center text-stone-600">{v.frecuencia ?? '—'}</td>
                      <td className="max-w-[200px] px-3 py-2 text-xs text-stone-500">
                        <span className="line-clamp-2">{v.notas || '—'}</span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right">
                        <button
                          type="button"
                          className="rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-brand-700"
                          onClick={() => onEditVisit(v)}
                          title="Editar"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="rounded-md p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          onClick={() => handleDeleteVisit(v)}
                          title="Eliminar"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
