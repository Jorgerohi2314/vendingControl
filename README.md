# VendingControl

Aplicación de escritorio para controlar las máquinas de minivending de almendras: locales, visitas,
recaudación, comisión del dueño, ganancia neta, estadísticas por mes y entre reabastecimientos,
compras de almendras y exportación de calendario.

## Puesta en marcha

Requisitos: Node.js 20 o superior en Windows.

```bash
npm install
npm run seed     # genera electron/seed.json a partir de ALMENDRAS.xlsx
npm run dev      # abre la app en modo desarrollo
```

La primera vez que se abre, la app carga automáticamente los 41 locales y las visitas del Excel en
la base de datos local. No hace falta importar nada a mano, aunque también puedes hacerlo desde
**Ajustes → Importar Excel**.

## Crear el instalador

```bash
npm run dist
```

Genera en `release/` un instalador NSIS y una versión portable para Windows x64.

## Dónde se guardan los datos

`%APPDATA%\VendingControl\vending.sqlite` (la ruta exacta aparece en **Ajustes → Acerca de**).
Puedes abrir la carpeta con el botón **Abrir carpeta de datos**. Para una copia de seguridad, copia
ese archivo.

La app usa **sql.js** (SQLite compilado a WebAssembly) dentro del proceso principal de Electron, así
que no necesita compilador de C++ ni `node-gyp`.

## Funciones principales

- **Hoy**: KPIs del mes, visitas atrasadas y próximas, próxima compra de almendras.
- **Locales**: búsqueda por nombre/zona/contacto, filtro por zona, orden por próxima visita,
  recaudación o nombre. Ficha con historial completo.
- **Visitas por mes**: alta y edición de visitas agrupadas por mes, filtros por mes/zona,
  totales mensuales y exportación CSV.
- **Visitas por compra**: visitas agrupadas en ciclos de compra de 14 días (desde el 10/11/2026),
  con recaudación, comisión, neta, €/día, la compra de almendras del ciclo y su margen.
- **Estadísticas**: evolución mensual, desglose por zona y tabla de rendimiento entre
  reabastecimientos (intervalo medio, mínimo/máximo, media por visita, €/día y tendencia).
- **Compras**: fecha, kilos y coste de cada compra de almendras. La próxima compra se calcula con el
  ciclo configurado (14 días por defecto).
- **Ajustes**: porcentaje de comisión, modo de redondeo, días del ciclo de compra, importación de
  Excel, exportación CSV, exportación `.ics` y carpeta de datos.

## Reglas de cálculo

- Comisión por defecto: `redondeo(recaudación × 30 %)`, configurable.
- Ganancia neta por defecto: `recaudación − comisión`.
- La comisión y la neta se pueden editar a mano en cada visita. Si se editan, se marcan como
  ajuste manual y no se sobrescriben al recalcular.
- Próxima visita: `fecha de la última visita + frecuencia actual del local`. La frecuencia es
  única por establecimiento y se configura en su ficha.
- Al registrar una visita nueva puedes indicar una frecuencia opcional. Si la rellenas, pasa a ser
  la frecuencia actual del local; si la dejas vacía, no cambia. Editar una visita no modifica la
  frecuencia del local.
- La frecuencia guardada en cada visita es histórica (“frecuencia aplicada”) y no se usa para
  calcular la próxima fecha. La primera vez que se abre esta versión, cada local adopta la
  frecuencia de su visita más reciente.
- Una visita con **“sin recaudación”** representa un llenado sin cobro: no suma importes pero sí
  actualiza la fecha de la próxima visita.

## Ciclos de compra

La vista **Visitas por compra** agrupa las visitas en ciclos que empiezan el **10 de noviembre de
2026** y duran los días configurados en Ajustes (14 por defecto). El día de inicio pertenece al
ciclo y el día de inicio del siguiente ya no:

- 10 – 23 de noviembre
- 24 de noviembre – 7 de diciembre
- 8 – 21 de diciembre
- …

Los ciclos se recalculan solos si cambias «Días entre compras» en Ajustes. Las visitas anteriores al
10/11/2026 se muestran en sus ciclos correspondientes hacia atrás. En los ciclos en curso, el €/día
se calcula con los días transcurridos en lugar de con los 14 días completos.

## Calendario

**Ajustes → Exportar calendario (.ics)** genera eventos de un día completo para la próxima visita de
cada local activo y para la próxima compra de almendras, con alarma 1 día antes. Se puede importar
en iPhone, Google Calendar u Outlook. En la pantalla de compras también hay un enlace directo para
añadir el recordatorio a Google Calendar.

## Estructura del proyecto

```
electron/
  main.cjs        proceso principal, ventana e IPC
  preload.cjs     puente seguro hacia el renderer
  db.cjs          SQLite (sql.js), esquema y CRUD
  importer.cjs    lectura y normalización del Excel
  seed.json       datos iniciales generados desde ALMENDRAS.xlsx
src/
  pages/          Hoy, Locales, Visitas por mes, Visitas por compra, Estadísticas, Compras, Ajustes
  components/     modales, sidebar, avisos y UI común
  lib/            cálculos, fechas, ICS y CSV
scripts/
  build-seed.mjs  regenera electron/seed.json desde el Excel
```

## Notas

- El Excel original no se modifica; la app trabaja sobre su propia base de datos.
- La importación fusiona locales por nombre normalizado y evita duplicar visitas del mismo local y
  fecha.
- `ALMENDRAS.xlsx` debe estar en la raíz del proyecto solo para regenerar el seed.
