import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import type { Purchase, PurchaseInput } from '../types'
import { todayISO } from '../lib/calc'
import { Modal } from './Modal'
import { useToast } from './Toast'

export function PurchaseModal({
  purchase,
  onClose,
}: {
  purchase?: Purchase
  onClose: () => void
}) {
  const { refresh } = useApp()
  const { push } = useToast()

  const [fecha, setFecha] = useState(purchase?.fecha ?? todayISO())
  const [cantidadKg, setCantidadKg] = useState(
    purchase?.cantidad_kg != null ? String(purchase.cantidad_kg) : ''
  )
  const [coste, setCoste] = useState(purchase?.coste != null ? String(purchase.coste) : '')
  const [notas, setNotas] = useState(purchase?.notas ?? '')
  const [saving, setSaving] = useState(false)

  const kgValue = Number(String(cantidadKg).replace(',', '.'))
  const costValue = Number(String(coste).replace(',', '.'))
  const costPerKg =
    Number.isFinite(kgValue) && kgValue > 0 && Number.isFinite(costValue)
      ? Math.round((costValue / kgValue) * 100) / 100
      : null

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!fecha) {
      push('Indica la fecha de la compra', 'error')
      return
    }
    const input: PurchaseInput = {
      fecha,
      cantidadKg: cantidadKg.trim() === '' ? null : Number(String(cantidadKg).replace(',', '.')),
      coste: coste.trim() === '' ? null : Number(String(coste).replace(',', '.')),
      notas,
    }
    try {
      setSaving(true)
      if (purchase) await api.updatePurchase(purchase.id, input)
      else await api.createPurchase(input)
      await refresh()
      push(purchase ? 'Compra actualizada' : 'Compra registrada')
      onClose()
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo guardar la compra', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!purchase) return
    if (!window.confirm('¿Eliminar esta compra?')) return
    try {
      await api.deletePurchase(purchase.id)
      await refresh()
      push('Compra eliminada', 'info')
      onClose()
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo eliminar la compra', 'error')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={purchase ? 'Editar compra' : 'Nueva compra de almendras'}
      subtitle="Ciclo de producto, independiente de las visitas"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {purchase && (
              <button type="button" className="btn-danger" onClick={handleDelete}>
                <Trash2 size={15} /> Eliminar
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" form="purchase-form" className="btn-primary" disabled={saving}>
              {saving ? 'Guardando…' : purchase ? 'Guardar cambios' : 'Registrar compra'}
            </button>
          </div>
        </div>
      }
    >
      <form id="purchase-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Fecha de compra</label>
          <input
            type="date"
            className="input"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Cantidad (kg)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              className="input"
              value={cantidadKg}
              onChange={(e) => setCantidadKg(e.target.value)}
              placeholder="10"
            />
          </div>
          <div>
            <label className="label">Coste total (€)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              className="input"
              value={coste}
              onChange={(e) => setCoste(e.target.value)}
              placeholder="0,00"
            />
          </div>
        </div>
        <div className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">
          Coste por kg: <span className="font-semibold text-stone-700">{costPerKg != null ? `${costPerKg} €/kg` : '—'}</span>
        </div>
        <div>
          <label className="label">Notas</label>
          <textarea
            className="input min-h-[70px] resize-y"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Proveedor, tipo de almendra, incidencias…"
          />
        </div>
      </form>
    </Modal>
  )
}
