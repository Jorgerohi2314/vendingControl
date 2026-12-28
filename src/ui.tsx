import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Place, Purchase, Visit } from './types'
import { VisitModal } from './components/VisitModal'
import { PlaceModal } from './components/PlaceModal'
import { PlaceDetailModal } from './components/PlaceDetailModal'
import { PurchaseModal } from './components/PurchaseModal'

interface UIContextValue {
  newVisit: (placeId?: number) => void
  editVisit: (visit: Visit) => void
  newPlace: () => void
  editPlace: (place: Place) => void
  openPlace: (place: Place) => void
  newPurchase: () => void
  editPurchase: (purchase: Purchase) => void
}

const UIContext = createContext<UIContextValue | null>(null)

export function UIProvider({ children }: { children: ReactNode }) {
  const [visitState, setVisitState] = useState<{ visit?: Visit; placeId?: number } | null>(null)
  const [placeState, setPlaceState] = useState<{ place?: Place } | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [purchaseState, setPurchaseState] = useState<{ purchase?: Purchase } | null>(null)

  const value = useMemo<UIContextValue>(
    () => ({
      newVisit: (placeId) => setVisitState({ placeId }),
      editVisit: (visit) => setVisitState({ visit }),
      newPlace: () => setPlaceState({}),
      editPlace: (place) => setPlaceState({ place }),
      openPlace: (place) => setDetailId(place.id),
      newPurchase: () => setPurchaseState({}),
      editPurchase: (purchase) => setPurchaseState({ purchase }),
    }),
    []
  )

  return (
    <UIContext.Provider value={value}>
      {children}

      {visitState && (
        <VisitModal
          visit={visitState.visit}
          defaultPlaceId={visitState.placeId}
          onClose={() => setVisitState(null)}
        />
      )}

      {placeState && (
        <PlaceModal place={placeState.place} onClose={() => setPlaceState(null)} />
      )}

      {detailId != null && (
        <PlaceDetailModal
          placeId={detailId}
          onClose={() => setDetailId(null)}
          onEditPlace={(place) => {
            setDetailId(null)
            setPlaceState({ place })
          }}
          onNewVisit={(placeId) => setVisitState({ placeId })}
          onEditVisit={(visit) => setVisitState({ visit })}
        />
      )}

      {purchaseState && (
        <PurchaseModal
          purchase={purchaseState.purchase}
          onClose={() => setPurchaseState(null)}
        />
      )}
    </UIContext.Provider>
  )
}

export function useUI(): UIContextValue {
  const ctx = useContext(UIContext)
  if (!ctx) throw new Error('useUI debe usarse dentro de UIProvider')
  return ctx
}
