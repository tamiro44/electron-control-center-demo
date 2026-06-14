const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('electronAPI', {
  getAppMetrics: () => ipcRenderer.invoke('get-app-metrics'),
  notify: (payload) => ipcRenderer.invoke('notify', payload),
  openFloating: (payload) => ipcRenderer.invoke('open-floating', payload),
  crashWebContents: (wcId) => ipcRenderer.invoke('crash-webcontents', wcId),
  captureWebContents: (payload) => ipcRenderer.invoke('capture-webcontents', payload),
  startRecording: (payload) => ipcRenderer.invoke('start-recording', payload),
  stopRecording: (wcId) => ipcRenderer.invoke('stop-recording', wcId)
});
