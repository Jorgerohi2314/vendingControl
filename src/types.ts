export interface Place {
  id: number
  zona: string
  nombre: string
  contacto: string
  frecuencia_default: number
  notas: string
  activo: number
  created_at: string
}

export interface Visit {
  id: number
  place_id: number
  fecha: string
  recaudacion: number | null
  comision: number | null
  neta: number | null
  frecuencia: number | null
  proxima: string | null
  recaudado: number
  comision_manual: number
  neta_manual: number
  notas: string
  created_at: string
}

export interface Purchase {
  id: number
  fecha: string
  cantidad_kg: number | null
  coste: number | null
  notas: string
  created_at: string
}

export type RoundingMode = 'normal' | 'arriba' | 'abajo'

export interface Settings {
  comisionPct: number
  redondeo: RoundingMode
  diasCompra: number
}

export interface AppState {
  places: Place[]
  visits: Visit[]
  purchases: Purchase[]
  settings: Settings
}

export interface PlaceInput {
  zona: string
  nombre: string
  contacto: string
  frecuenciaDefault: number
  notas: string
  activo: number
}

export interface VisitInput {
  placeId: number
  fecha: string
  recaudacion: number | null
  comision: number | null
  neta: number | null
  frecuencia: number | null
  recaudado: number
  comisionManual: boolean
  netaManual: boolean
  notas: string
}

export interface PurchaseInput {
  fecha: string
  cantidadKg: number | null
  coste: number | null
  notas: string
}

export interface ImportResult {
  canceled: boolean
  placesAdded?: number
  visitsAdded?: number
  visitsSkipped?: number
  placesInFile?: number
  visitsInFile?: number
  file?: string
  state?: AppState
}

export interface ExportResult {
  canceled: boolean
  file?: string
}
