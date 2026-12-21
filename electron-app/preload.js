const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  quit: () => ipcRenderer.send('app-quit'),
  toggleFullscreen: () => ipcRenderer.send('toggle-fullscreen'),
  loadSaveSync: () => ipcRenderer.sendSync('load-save-sync'),
  saveGameData: (data) =>
    ipcRenderer.send(
      'save-game-data',
      typeof data === 'string' ? data : JSON.stringify(data)
    ),
  saveFileDialog: (name, content) =>
    ipcRenderer.invoke('save-file-dialog', name, content),
  getAppVersion: () => ipcRenderer.invoke('app-version'),
});
