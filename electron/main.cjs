const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const db = require('./db.cjs')

const isDev = !app.isPackaged
let dbPath = null
let mainWindow = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 1040,
    minHeight: 700,
    title: 'VendingControl',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#f6f5f2',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
}

function registerIpc() {
  ipcMain.handle('state:get', () => db.getState())

  ipcMain.handle('place:create', (_e, input) => db.createPlace(input))
  ipcMain.handle('place:update', (_e, id, input) => db.updatePlace(id, input))
  ipcMain.handle('place:delete', (_e, id) => db.deletePlace(id))

  ipcMain.handle('visit:create', (_e, input) => db.createVisit(input))
  ipcMain.handle('visit:update', (_e, id, input) => db.updateVisit(id, input))
  ipcMain.handle('visit:delete', (_e, id) => db.deleteVisit(id))

  ipcMain.handle('purchase:create', (_e, input) => db.createPurchase(input))
  ipcMain.handle('purchase:update', (_e, id, input) => db.updatePurchase(id, input))
  ipcMain.handle('purchase:delete', (_e, id) => db.deletePurchase(id))

  ipcMain.handle('settings:update', (_e, patch) => db.updateSettings(patch))

  ipcMain.handle('import:excel', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Importar Excel de almendras',
      properties: ['openFile'],
      filters: [{ name: 'Excel', extensions: ['xlsx', 'xls', 'xlsm'] }],
    })
    if (res.canceled || !res.filePaths.length) return { canceled: true }
    const counts = db.importExcelFile(res.filePaths[0])
    return { canceled: false, ...counts, file: res.filePaths[0], state: db.getState() }
  })

  ipcMain.handle('export:text', async (_e, payload) => {
    const { content, defaultName, filters } = payload || {}
    const res = await dialog.showSaveDialog({
      title: 'Guardar archivo',
      defaultPath: defaultName || 'export.txt',
      filters: filters || [{ name: 'Texto', extensions: ['txt'] }],
    })
    if (res.canceled || !res.filePath) return { canceled: true }
    fs.writeFileSync(res.filePath, content, 'utf8')
    return { canceled: false, file: res.filePath }
  })

  ipcMain.handle('data:openFolder', async () => {
    await shell.openPath(path.dirname(dbPath))
    return true
  })

  ipcMain.handle('shell:openExternal', async (_e, url) => {
    if (/^https?:\/\//i.test(String(url))) await shell.openExternal(String(url))
    return true
  })

  ipcMain.handle('app:info', () => ({ version: app.getVersion(), dataPath: dbPath }))
}

app.whenReady().then(async () => {
  if (process.platform === 'win32') app.setAppUserModelId('com.jorge.vendingcontrol')

  dbPath = path.join(app.getPath('userData'), 'vending.sqlite')
  await db.init(dbPath)
  db.ensureSeeded(path.join(__dirname, 'seed.json'))

  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  db.close()
})
