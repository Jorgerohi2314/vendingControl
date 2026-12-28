const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('state:get'),

  createPlace: (input) => ipcRenderer.invoke('place:create', input),
  updatePlace: (id, input) => ipcRenderer.invoke('place:update', id, input),
  deletePlace: (id) => ipcRenderer.invoke('place:delete', id),

  createVisit: (input) => ipcRenderer.invoke('visit:create', input),
  updateVisit: (id, input) => ipcRenderer.invoke('visit:update', id, input),
  deleteVisit: (id) => ipcRenderer.invoke('visit:delete', id),

  createPurchase: (input) => ipcRenderer.invoke('purchase:create', input),
  updatePurchase: (id, input) => ipcRenderer.invoke('purchase:update', id, input),
  deletePurchase: (id) => ipcRenderer.invoke('purchase:delete', id),

  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),

  importExcel: () => ipcRenderer.invoke('import:excel'),
  exportText: (payload) => ipcRenderer.invoke('export:text', payload),
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  appInfo: () => ipcRenderer.invoke('app:info'),
})
