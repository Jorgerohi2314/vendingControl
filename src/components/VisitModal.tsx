import { useMemo, useState } from 'react'
import { Calculator, Wand2 } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import type { Visit, VisitInput } from '../types'
import { addDaysISO, commissionFor, fmtDate, round2, todayISO } from '../lib/calc'
import { eur } from '../lib/format'
import { Modal } from './Modal'
import { Badge } from './ui'
import { useToast } from './Toast'

function toNumber(value: string): number | null {
  if (value.trim() === '') return null
  const n = Number(value.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export function VisitModal({
  visit,
  defaultPlaceId,
  onClose,
}: {
  visit?: Visit
  defaultPlaceId?: number
  onClose: () => void
}) {
  const { state, refresh } = useApp()
  const { push } = useToast()

  const places = useMemo(
    () => state.places.filter((p) => p.activo || p.id === visit?.place_id),
    [state.places, visit?.place_id]
  )

  const [placeId, setPlaceId] = useState<number>(
    visit?.place_id ?? defaultPlaceId ?? places[0]?.id ?? 0
  )
  const [fecha, setFecha] = useState(visit?.fecha ?? todayISO())
  const [recaudado, setRecaudado] = useState(visit ? visit.recaudado === 1 : true)
  const [recaudacionInput, setRecaudacionInput] = useState(
    visit?.recaudacion != null ? String(visit.recaudacion) : ''
  )
  const [comisionInput, setComisionInput] = useState(
    visit?.comision != null ? String(visit.comision) : ''
  )
  const [netaInput, setNetaInput] = useState(visit?.neta != null ? String(visit.neta) : '')
  const [comisionManual, setComisionManual] = useState(!!visit?.comision_manual)
  const [netaManual, setNetaManual] = useState(!!visit?.neta_manual)
  const [frecuenciaInput, setFrecuenciaInput] = useState('')
  const [notas, setNotas] = useState(visit?.notas ?? '')
  const [saving, setSaving] = useState(false)

  const selectedPlace = places.find((p) => p.id === placeId)
  const total = toNumber(recaudacionInput)
  const computedCommission = total != null ? commissionFor(total, state.settings) : null
  const manualCommission = toNumber(comisionInput)
  const commissionValue =
    !recaudado || total == null
      ? null
      : comisionManual && manualCommission != null
        ? round2(manualCommission)
        : computedCommission
  const manualNeta = toNumber(netaInput)
  const netaValue =
    !recaudado || total == null
      ? null
      : netaManual && manualNeta != null
        ? round2(manualNeta)
        : round2(total - (commissionValue ?? 0))

  const requestedFrequency = toNumber(frecuenciaInput)
  const frequencyIsValid = requestedFrequency != null && requestedFrequency > 0
  const effectiveFrequency = visit
    ? selectedPlace?.frecuencia_default ?? 20
    : requestedFrequency != null && requestedFrequency > 0
      ? Math.max(1, Math.round(requestedFrequency))
      : selectedPlace?.frecuencia_default ?? 20
  const nextVisitPreview = fecha ? addDaysISO(fecha, effectiveFrequency) : ''

  const zoneOptions = useMemo(
    () => Array.from(new Set(state.places.map((p) => p.zona).filter(Boolean))).sort(),
    [state.places]
  )

  const groupedPlaces = useMemo(() => {
    const map = new Map<string, typeof places>()
    for (const p of places) {
      const key = p.zona || 'Sin zona'
      const arr = map.get(key) ?? []
      arr.push(p)
      map.set(key, arr)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [places])

  function handlePlaceChange(id: number) {
    setPlaceId(id)
    if (!visit) setFrecuenciaInput('')
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!placeId || !fecha) {
      push('Selecciona un local y una fecha', 'error')
      return
    }
    if (!visit && frecuenciaInput.trim() !== '' && !frequencyIsValid) {
      push('La frecuencia debe ser un número mayor que 0', 'error')
      return
    }

    const frecuencia =
      !visit && requestedFrequency != null && requestedFrequency > 0
        ? Math.max(1, Math.round(requestedFrequency))
        : null

    const input: VisitInput = {
      placeId,
      fecha,
      recaudacion: recaudado ? total : null,
      comision: recaudado ? commissionValue : null,
      neta: recaudado ? netaValue : null,
      frecuencia,
      recaudado: recaudado ? 1 : 0,
      comisionManual,
      netaManual,
      notas,
    }

    try {
      setSaving(true)
      if (visit) await api.updateVisit(visit.id, input)
      else await api.createVisit(input)
      await refresh()
      push(visit ? 'Visita actualizada' : 'Visita registrada correctamente')
      onClose()
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo guardar la visita', 'error')
    } finally {
      setSaving(false)
    }
  }

  const adjusted = comisionManual || netaManual

  return (
    <Modal
      open
      onClose={onClose}
      title={visit ? 'Editar visita' : 'Registrar visita'}
      subtitle={selectedPlace ? `${selectedPlace.nombre} · ${selectedPlace.zona || 'Sin zona'}` : undefined}
      size="lg"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="visit-form" className="btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : visit ? 'Guardar cambios' : 'Registrar visita'}
          </button>
        </>
      }
    >
      <form id="visit-form" onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Local</label>
            <select
              className="input"
              value={placeId}
              onChange={(e) => handlePlaceChange(Number(e.target.value))}
            >
              {groupedPlaces.map(([zona, list]) => (
                <optgroup key={zona} label={zona}>
                  {list.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Fecha de la visita</label>
            <input
              type="date"
              className="input"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-stone-700">
              <input
                type="checkbox"
                checked={recaudado}
                onChange={(e) => setRecaudado(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-200"
              />
              Ha habido recaudación
            </label>
            {!recaudado && <Badge tone="amber">Llenado sin recaudar</Badge>}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Recaudación total (€)</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                className="input"
                placeholder="0,00"
                value={recaudacionInput}
                onChange={(e) => setRecaudacionInput(e.target.value)}
                disabled={!recaudado}
              />
            </div>
            <div>
              <label className="label">Comisión dueño (€)</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                className="input"
                placeholder={computedCommission != null ? String(computedCommission) : '0,00'}
                value={comisionManual ? comisionInput : computedCommission ?? ''}
                onChange={(e) => {
                  setComisionManual(true)
                  setComisionInput(e.target.value)
                }}
                disabled={!recaudado || total == null}
              />
            </div>
            <div>
              <label className="label">Tu ganancia neta (€)</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                className="input"
                placeholder={netaValue != null ? String(netaValue) : '0,00'}
                value={netaManual ? netaInput : netaValue ?? ''}
                onChange={(e) => {
                  setNetaManual(true)
                  setNetaInput(e.target.value)
                }}
                disabled={!recaudado || total == null}
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            {adjusted ? (
              <Badge tone="amber">Ajuste manual activo</Badge>
            ) : (
              <Badge tone="green">30 % automático</Badge>
            )}
            {adjusted && (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-brand-700 hover:underline"
                onClick={() => {
                  setComisionManual(false)
                  setNetaManual(false)
                  setComisionInput('')
                  setNetaInput('')
                }}
              >
                <Wand2 size={13} /> Volver al cálculo automático
              </button>
            )}
            {recaudado && total != null && (
              <span className="ml-auto flex items-center gap-1 text-stone-500">
                <Calculator size={13} /> Dueño {eur(commissionValue)} · Tú {eur(netaValue)}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Frecuencia del local (opcional)</label>
              {visit ? (
                <>
                  <div className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700">
                    Cada {selectedPlace?.frecuencia_default ?? 20} días
                  </div>
                  <p className="mt-1 text-[11px] text-stone-500">
                    La frecuencia se cambia editando el local o registrando una visita nueva.
                  </p>
                </>
              ) : (
                <>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className="input"
                    value={frecuenciaInput}
                    onChange={(e) => setFrecuenciaInput(e.target.value)}
                    placeholder={String(selectedPlace?.frecuencia_default ?? 20)}
                  />
                  <p className="mt-1 text-[11px] text-stone-500">
                    Déjalo vacío para mantener la frecuencia actual. Si lo rellenas, se actualizará
                    en el local.
                  </p>
                </>
              )}
            </div>
            <div>
              <p className="label">Próxima visita tras esta</p>
              <div className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700">
                {fecha ? fmtDate(nextVisitPreview) : '—'}
              </div>
              <p className="mt-1 text-[11px] text-stone-500">
                Calculada con la fecha de la visita + {effectiveFrequency} días.
              </p>
            </div>
          </div>
        </div>

        <div>
          <label className="label">Anotaciones</label>
          <textarea
            className="input min-h-[80px] resize-y"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Cuidado con la cerradura, vacaciones, incidencias…"
          />
        </div>

        {zoneOptions.length > 0 && (
          <p className="text-[11px] text-stone-400">
            Zonas disponibles: {zoneOptions.join(' · ')}
          </p>
        )}
      </form>
    </Modal>
  )
}
