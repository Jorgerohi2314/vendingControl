import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import type { Place, PlaceInput } from '../types'
import { Modal } from './Modal'
import { useToast } from './Toast'

export function PlaceModal({ place, onClose }: { place?: Place; onClose: () => void }) {
  const { state, refresh } = useApp()
  const { push } = useToast()

  const [zona, setZona] = useState(place?.zona ?? '')
  const [nombre, setNombre] = useState(place?.nombre ?? '')
  const [contacto, setContacto] = useState(place?.contacto ?? '')
  const [frecuenciaDefault, setFrecuenciaDefault] = useState(String(place?.frecuencia_default ?? 20))
  const [notas, setNotas] = useState(place?.notas ?? '')
  const [activo, setActivo] = useState(place ? place.activo === 1 : true)
  const [saving, setSaving] = useState(false)

  const zoneOptions = useMemo(
    () => Array.from(new Set(state.places.map((p) => p.zona).filter(Boolean))).sort(),
    [state.places]
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!nombre.trim()) {
      push('El nombre del local es obligatorio', 'error')
      return
    }
    const input: PlaceInput = {
      zona,
      nombre,
      contacto,
      frecuenciaDefault: Math.max(1, Math.round(Number(frecuenciaDefault) || 20)),
      notas,
      activo: activo ? 1 : 0,
    }
    try {
      setSaving(true)
      if (place) await api.updatePlace(place.id, input)
      else await api.createPlace(input)
      await refresh()
      push(place ? 'Local actualizado' : 'Local creado')
      onClose()
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo guardar el local', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!place) return
    const visits = state.visits.filter((v) => v.place_id === place.id).length
    const ok = window.confirm(
      `¿Eliminar “${place.nombre}” y sus ${visits} visitas registradas? Esta acción no se puede deshacer.`
    )
    if (!ok) return
    try {
      await api.deletePlace(place.id)
      await refresh()
      push('Local eliminado', 'info')
      onClose()
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo eliminar el local', 'error')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={place ? 'Editar local' : 'Nuevo local'}
      subtitle="Datos del bar y de la máquina"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {place && (
              <button type="button" className="btn-danger" onClick={handleDelete}>
                <Trash2 size={15} /> Eliminar
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" form="place-form" className="btn-primary" disabled={saving}>
              {saving ? 'Guardando…' : place ? 'Guardar cambios' : 'Crear local'}
            </button>
          </div>
        </div>
      }
    >
      <form id="place-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Zona</label>
            <input
              className="input"
              value={zona}
              onChange={(e) => setZona(e.target.value)}
              placeholder="MOTRIL"
              list="zone-options"
            />
            <datalist id="zone-options">
              {zoneOptions.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label">Nombre del local</label>
            <input
              className="input"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="CANDELON"
              required
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Dueño / camareros</label>
            <input
              className="input"
              value={contacto}
              onChange={(e) => setContacto(e.target.value)}
              placeholder="Antonio, Guille…"
            />
          </div>
          <div>
            <label className="label">Frecuencia de visita (días)</label>
            <input
              type="number"
              min="1"
              step="1"
              className="input"
              value={frecuenciaDefault}
              onChange={(e) => setFrecuenciaDefault(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-stone-500">
              La próxima visita se calcula desde la última visita registrada.
            </p>
          </div>
        </div>

        <div>
          <label className="label">Anotaciones fijas</label>
          <textarea
            className="input min-h-[70px] resize-y"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Cerradura, horario, acceso…"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-200"
          />
          Local activo (aparece en el panel y en el calendario)
        </label>
      </form>
    </Modal>
  )
}
