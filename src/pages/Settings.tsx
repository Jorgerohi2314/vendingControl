import { useEffect, useState } from 'react'
import {
  CalendarDays,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Info,
  Upload,
} from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'
import { useToast } from '../components/Toast'
import { Badge, PageHeader, SectionTitle } from '../components/ui'
import type { Settings as SettingsType } from '../types'
import {
  commissionFor,
  fmtDate,
  purchaseNextDate,
  summarizePlaces,
} from '../lib/calc'
import { eur } from '../lib/format'
import { buildIcs } from '../lib/ics'
import { visitsToCsv } from '../lib/csv'

export function Settings() {
  const { state, refresh } = useApp()
  const { push } = useToast()

  const [comisionPct, setComisionPct] = useState(String(state.settings.comisionPct * 100))
  const [redondeo, setRedondeo] = useState<SettingsType['redondeo']>(state.settings.redondeo)
  const [diasCompra, setDiasCompra] = useState(String(state.settings.diasCompra))
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [info, setInfo] = useState<{ version: string; dataPath: string } | null>(null)

  useEffect(() => {
    api
      .appInfo()
      .then(setInfo)
      .catch(() => setInfo(null))
  }, [])

  const previewSettings: SettingsType = {
    comisionPct: (Number(comisionPct) || 30) / 100,
    redondeo,
    diasCompra: Number(diasCompra) || 14,
  }
  const previewCommission = commissionFor(60, previewSettings)

  async function handleSave(event: React.FormEvent) {
    event.preventDefault()
    try {
      setSaving(true)
      await api.updateSettings({
        comisionPct: Math.max(0, Math.min(1, (Number(comisionPct) || 0) / 100)),
        redondeo,
        diasCompra: Math.max(1, Math.round(Number(diasCompra) || 14)),
      })
      await refresh()
      push('Ajustes guardados')
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudieron guardar los ajustes', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleImport() {
    try {
      setImporting(true)
      const result = await api.importExcel()
      if (result.canceled) return
      await refresh()
      push(
        `Importación: ${result.placesAdded ?? 0} locales nuevos, ${result.visitsAdded ?? 0} visitas nuevas, ${result.visitsSkipped ?? 0} duplicadas`
      )
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo importar el Excel', 'error')
    } finally {
      setImporting(false)
    }
  }

  async function handleExportCsv() {
    try {
      const content = visitsToCsv(state.visits, state.places)
      const result = await api.exportText({
        content,
        defaultName: 'visitas-vending-control.csv',
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      })
      if (!result.canceled) push(`CSV exportado (${state.visits.length} visitas)`)
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo exportar el CSV', 'error')
    }
  }

  async function handleExportIcs() {
    try {
      const summaries = summarizePlaces(state.places, state.visits).filter(
        (s) => s.place.activo && s.nextDate
      )
      const events = summaries.map((s) => ({
        uid: `visita-${s.place.id}-${s.nextDate}@vendingcontrol`,
        date: s.nextDate as string,
        title: `Visita: ${s.place.nombre}`,
        description: [
          s.place.zona ? `Zona: ${s.place.zona}` : '',
          s.place.contacto ? `Contacto: ${s.place.contacto}` : '',
          s.place.notas,
        ]
          .filter(Boolean)
          .join(' · '),
      }))
      const nextPurchase = purchaseNextDate(state.purchases, state.settings.diasCompra)
      if (nextPurchase) {
        events.push({
          uid: `compra-${nextPurchase}@vendingcontrol`,
          date: nextPurchase,
          title: 'Compra de almendras',
          description: `Ciclo de compra cada ${state.settings.diasCompra} días.`,
        })
      }
      const content = buildIcs(events, 'VendingControl')
      const result = await api.exportText({
        content,
        defaultName: 'vending-control.ics',
        filters: [{ name: 'Calendario', extensions: ['ics'] }],
      })
      if (!result.canceled) push(`Calendario exportado (${events.length} eventos)`)
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo exportar el calendario', 'error')
    }
  }

  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle="Comisión, importación de datos y exportaciones"
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={handleSave} className="card p-5">
          <SectionTitle
            title="Comisión y redondeo"
            subtitle="Se aplica por defecto a las visitas nuevas"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Comisión del dueño (%)</label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  className="input pr-8"
                  value={comisionPct}
                  onChange={(e) => setComisionPct(e.target.value)}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-stone-400">
                  %
                </span>
              </div>
            </div>
            <div>
              <label className="label">Redondeo de la comisión</label>
              <select
                className="input"
                value={redondeo}
                onChange={(e) => setRedondeo(e.target.value as SettingsType['redondeo'])}
              >
                <option value="normal">Normal (redondeo estándar)</option>
                <option value="arriba">Siempre hacia arriba</option>
                <option value="abajo">Siempre hacia abajo</option>
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label className="label">Días entre compras de almendras</label>
            <input
              type="number"
              min="1"
              step="1"
              className="input"
              value={diasCompra}
              onChange={(e) => setDiasCompra(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-stone-500">
              Ciclo independiente de las visitas. Por defecto 14 días.
            </p>
          </div>

          <div className="mt-4 rounded-xl bg-stone-50 px-4 py-3 text-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              Ejemplo con 60 €
            </p>
            <p className="mt-1 text-stone-700">
              Dueño: <span className="font-bold">{eur(previewCommission)}</span> · Tú:{' '}
              <span className="font-bold text-emerald-700">{eur(60 - previewCommission)}</span>
            </p>
          </div>

          <button type="submit" className="btn-primary mt-4" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar ajustes'}
          </button>
        </form>

        <div className="card p-5">
          <SectionTitle
            title="Datos y copias"
            subtitle="Todo se guarda en tu equipo, sin nube"
          />
          <div className="mb-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-stone-50 px-2 py-3">
              <p className="text-xl font-bold text-stone-900">{state.places.length}</p>
              <p className="text-[11px] text-stone-500">locales</p>
            </div>
            <div className="rounded-xl bg-stone-50 px-2 py-3">
              <p className="text-xl font-bold text-stone-900">{state.visits.length}</p>
              <p className="text-[11px] text-stone-500">visitas</p>
            </div>
            <div className="rounded-xl bg-stone-50 px-2 py-3">
              <p className="text-xl font-bold text-stone-900">{state.purchases.length}</p>
              <p className="text-[11px] text-stone-500">compras</p>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              className="btn-secondary w-full justify-start"
              onClick={handleImport}
              disabled={importing}
            >
              <Upload size={16} />
              {importing ? 'Importando…' : 'Importar Excel ALMENDRAS.xlsx'}
            </button>
            <button type="button" className="btn-secondary w-full justify-start" onClick={handleExportCsv}>
              <FileSpreadsheet size={16} /> Exportar visitas a CSV
            </button>
            <button type="button" className="btn-secondary w-full justify-start" onClick={handleExportIcs}>
              <CalendarDays size={16} /> Exportar calendario (.ics)
            </button>
            <button
              type="button"
              className="btn-secondary w-full justify-start"
              onClick={() => api.openDataFolder()}
            >
              <FolderOpen size={16} /> Abrir carpeta de datos
            </button>
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-stone-500">
            La importación fusiona locales por nombre y evita duplicar visitas del mismo local y
            fecha. Puedes importar el Excel tantas veces como quieras.
          </p>
        </div>

        <div className="card p-5">
          <SectionTitle
            title="Calendario y recordatorios"
            subtitle="Exporta los eventos y ábrelos en tu móvil"
          />
          <div className="space-y-3 text-sm text-stone-600">
            <p>
              El archivo <span className="font-semibold">.ics</span> incluye una alarma un día antes
              de cada visita prevista y de la próxima compra de almendras.
            </p>
            <p>
              En iPhone puedes abrir el archivo y añadirlo a Calendario. En Google Calendar puedes
              importarlo desde “Configuración → Importar y exportar”.
            </p>
            <div className="rounded-xl bg-brand-50 px-3.5 py-3 text-xs text-brand-800">
              <p className="font-semibold">Consejo</p>
              <p className="mt-1 leading-relaxed">
                Exporta el calendario cada vez que registres visitas nuevas para mantener las fechas
                actualizadas en el móvil.
              </p>
            </div>
          </div>
          <button type="button" className="btn-primary mt-4" onClick={handleExportIcs}>
            <Download size={16} /> Descargar calendario
          </button>
        </div>

        <div className="card p-5">
          <SectionTitle title="Acerca de" subtitle="VendingControl · uso personal" />
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Versión</dt>
              <dd className="font-semibold text-stone-800">{info?.version ?? '1.1.1'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Base de datos</dt>
              <dd className="max-w-[280px] truncate text-right text-xs text-stone-600" title={info?.dataPath}>
                {info?.dataPath ?? '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Tecnología</dt>
              <dd className="text-right text-xs text-stone-600">Electron · React · SQLite</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Comisión actual</dt>
              <dd>
                <Badge tone="green">{state.settings.comisionPct * 100} %</Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Próxima compra</dt>
              <dd className="text-xs text-stone-600">
                {purchaseNextDate(state.purchases, state.settings.diasCompra)
                  ? fmtDate(purchaseNextDate(state.purchases, state.settings.diasCompra))
                  : '—'}
              </dd>
            </div>
          </dl>
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-stone-50 px-3.5 py-3 text-[11px] leading-relaxed text-stone-500">
            <Info size={14} className="mt-0.5 shrink-0" />
            Los datos no salen de este ordenador. Para hacer una copia de seguridad, copia el archivo
            <span className="font-mono"> vending.sqlite</span> de la carpeta de datos.
          </div>
        </div>
      </div>
    </div>
  )
}
