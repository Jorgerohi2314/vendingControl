import { useState } from 'react'
import { Sidebar, type Page } from './components/Sidebar'
import { UIProvider } from './ui'
import { Dashboard } from './pages/Dashboard'
import { Places } from './pages/Places'
import { Visits } from './pages/Visits'
import { VisitsByPurchase } from './pages/VisitsByPurchase'
import { Stats } from './pages/Stats'
import { Purchases } from './pages/Purchases'
import { Settings } from './pages/Settings'

export default function App() {
  const [page, setPage] = useState<Page>('dashboard')

  return (
    <UIProvider>
      <div className="flex h-full overflow-hidden bg-stone-100">
        <Sidebar page={page} onNavigate={setPage} />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1240px] px-7 py-8">
            {page === 'dashboard' && <Dashboard onNavigate={setPage} />}
            {page === 'places' && <Places />}
            {page === 'visits' && <Visits />}
            {page === 'visitsByPurchase' && <VisitsByPurchase />}
            {page === 'stats' && <Stats />}
            {page === 'purchases' && <Purchases />}
            {page === 'settings' && <Settings />}
          </div>
        </main>
      </div>
    </UIProvider>
  )
}
