// preload.js — safe bridge between the editor UI (renderer) and main process.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getVersion: () => ipcRenderer.invoke('get-version'),
  getData: () => ipcRenderer.invoke('get-data'),
  saveData: (data) => ipcRenderer.invoke('save-data', data),
  generateHtml: () => ipcRenderer.invoke('generate-html'),
  preview: () => ipcRenderer.invoke('preview'),
  exportHtml: () => ipcRenderer.invoke('export-html'),
  publish: () => ipcRenderer.invoke('publish'),
  onPublishProgress: (cb) => ipcRenderer.on('publish-progress', (_e, msg) => cb(msg)),
  pickImage: (filePath) => ipcRenderer.invoke('process-image', filePath),
  getFilePath: (file) => webUtils.getPathForFile(file),
  hasToken: () => ipcRenderer.invoke('has-token'),
  setToken: (token) => ipcRenderer.invoke('set-token', token),
  clearToken: () => ipcRenderer.invoke('clear-token'),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  exportBackup: () => ipcRenderer.invoke('export-backup'),
  importBackup: () => ipcRenderer.invoke('import-backup'),
  resetToSeed: () => ipcRenderer.invoke('reset-to-seed'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  showMessage: (title, message) => ipcRenderer.invoke('show-message', title, message)
});
