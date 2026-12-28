import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { api, hasApi } from './api'
import type { AppState } from './types'

interface DataContextValue {
  state: AppState
  refresh: () => Promise<AppState | null>
}

const DataContext = createContext<DataContextValue | null>(null)

function LoadingScreen() {
  return (
    <div className="flex h-full items-center justify-center bg-stone-100">
      <div className="flex flex-col items-center gap-3 text-stone-500">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-stone-200 border-t-brand-500" />
        <p className="text-sm font-medium">Cargando VendingControl…</p>
      </div>
    </div>
  )
}

function ShellError({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex h-full items-center justify-center bg-stone-100 p-8">
      <div className="card max-w-lg p-8">
        <h1 className="text-lg font-bold text-stone-800">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">{detail}</p>
      </div>
    </div>
  )
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const next = await api.getState()
      setState(next)
      setError(null)
      return next
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      return null
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (!hasApi) {
    return (
      <ShellError
        title="Abre la app desde el escritorio"
        detail="Esta interfaz necesita el proceso de Electron para acceder a la base de datos. Ejecuta `npm run dev` o abre el instalador de VendingControl."
      />
    )
  }

  if (error) {
    return <ShellError title="No se pudo abrir la base de datos" detail={error} />
  }

  if (!state) return <LoadingScreen />

  return <DataContext.Provider value={{ state, refresh }}>{children}</DataContext.Provider>
}

export function useApp(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider')
  return ctx
}
