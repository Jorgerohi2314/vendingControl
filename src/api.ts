import type {
  AppState,
  ExportResult,
  ImportResult,
  PlaceInput,
  PurchaseInput,
  Settings,
  VisitInput,
} from './types'

export interface Api {
  getState(): Promise<AppState>

  createPlace(input: PlaceInput): Promise<number>
  updatePlace(id: number, input: PlaceInput): Promise<boolean>
  deletePlace(id: number): Promise<boolean>

  createVisit(input: VisitInput): Promise<number>
  updateVisit(id: number, input: VisitInput): Promise<boolean>
  deleteVisit(id: number): Promise<boolean>

  createPurchase(input: PurchaseInput): Promise<number>
  updatePurchase(id: number, input: PurchaseInput): Promise<boolean>
  deletePurchase(id: number): Promise<boolean>

  updateSettings(patch: Partial<Settings>): Promise<Settings>

  importExcel(): Promise<ImportResult>
  exportText(payload: {
    content: string
    defaultName: string
    filters?: { name: string; extensions: string[] }[]
  }): Promise<ExportResult>
  openDataFolder(): Promise<boolean>
  openExternal(url: string): Promise<boolean>
  appInfo(): Promise<{ version: string; dataPath: string }>
}

declare global {
  interface Window {
    api: Api
  }
}

export const hasApi = typeof window !== 'undefined' && !!window.api
export const api: Api = typeof window !== 'undefined' ? window.api : (undefined as unknown as Api)
