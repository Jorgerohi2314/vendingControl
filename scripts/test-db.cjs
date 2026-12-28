const path = require('path')
const os = require('os')
const fs = require('fs')
const db = require('../electron/db.cjs')

async function main() {
  const file = path.join(os.tmpdir(), 'vending-smoke.sqlite')
  if (fs.existsSync(file)) fs.unlinkSync(file)

  await db.init(file)
  const seeded = db.ensureSeeded(path.join(__dirname, '..', 'electron', 'seed.json'))
  console.log('seed:', seeded)

  let state = db.getState()
  console.log('places:', state.places.length, 'visits:', state.visits.length, 'purchases:', state.purchases.length)
  console.log('settings:', state.settings)

  const place = state.places.find((p) => p.nombre === 'CANDELON')
  if (!place) throw new Error('CANDELON no encontrado')

  const id = db.createVisit({
    placeId: place.id,
    fecha: '2026-11-21',
    recaudacion: 60,
    comision: null,
    neta: null,
    frecuencia: 15,
    proxima: null,
    recaudado: 1,
    comisionManual: false,
    netaManual: false,
    notas: 'prueba',
  })

  state = db.getState()
  const visit = state.visits.find((v) => v.id === id)
  console.log('created visit:', visit)

  const manual = db.createVisit({
    placeId: place.id,
    fecha: '2026-11-22',
    recaudacion: 60,
    comision: 17,
    neta: 42,
    frecuencia: 15,
    proxima: null,
    recaudado: 1,
    comisionManual: true,
    netaManual: true,
    notas: 'ajuste',
  })
  const manualVisit = db.getState().visits.find((v) => v.id === manual)
  console.log('manual visit:', manualVisit)

  db.updateSettings({ comisionPct: 0.32, redondeo: 'arriba', diasCompra: 14 })
  console.log('settings updated:', db.getState().settings)

  const purchaseId = db.createPurchase({ fecha: '2026-11-10', cantidadKg: 10, coste: 85, notas: 'proveedor' })
  console.log('purchase:', db.getState().purchases.find((p) => p.id === purchaseId))

  db.deleteVisit(id)
  db.deleteVisit(manual)
  db.deletePurchase(purchaseId)
  console.log('after cleanup visits:', db.getState().visits.length)
  db.close()
  fs.unlinkSync(file)
  console.log('OK')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
