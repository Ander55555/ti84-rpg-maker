// The renderer's only way to the disk: a few named calls.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  openProject: () => ipcRenderer.invoke('project:open'),
  openFolder: () => ipcRenderer.invoke('project:openFolder'),
  saveBytes: (o) => ipcRenderer.invoke('project:saveBytes', o),
  openCalcFiles: () => ipcRenderer.invoke('calcfiles:open'),
  saveProject: (o) => ipcRenderer.invoke('project:save', o),
  chooseFolder: (s) => ipcRenderer.invoke('export:folder', s),
  writeFiles: (o) => ipcRenderer.invoke('export:write', o),
  showFolder: (f) => ipcRenderer.invoke('export:show', f),
  engineFiles: () => ipcRenderer.invoke('engine:files'),
  readSample: (n) => ipcRenderer.invoke('sample:read', n),
  confirmClose: () => ipcRenderer.invoke('app:confirm-close'),
  ask: (o) => ipcRenderer.invoke('app:ask', o),
  version: () => ipcRenderer.invoke('app:version'),
  onMenu: (fn) => ipcRenderer.on('menu', (e, cmd) => fn(cmd)),
  onCloseRequest: (fn) => ipcRenderer.on('app:close-request', () => fn()),
});
