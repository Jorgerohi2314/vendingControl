import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { parseWorkbook } = require('../electron/importer.cjs')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const source = path.join(root, 'ALMENDRAS.xlsx')
const target = path.join(root, 'electron', 'seed.json')

if (!fs.existsSync(source)) {
  console.error(`No encuentro ${source}`)
  process.exit(1)
}

const buffer = fs.readFileSync(source)
const result = parseWorkbook(buffer)

const payload = {
  generatedAt: new Date().toISOString(),
  source: path.basename(source),
  places: result.places,
  visits: result.visits,
}

fs.writeFileSync(target, JSON.stringify(payload, null, 2), 'utf8')

console.log(`Hojas leidas: ${result.sheets.join(', ')}`)
console.log(`Locales: ${result.places.length}`)
console.log(`Visitas: ${result.visits.length}`)
console.log(`Filas descartadas: ${result.skipped}`)
console.log(`Escrito: ${target}`)
