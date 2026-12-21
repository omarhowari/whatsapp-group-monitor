const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wgm', {
  getState: () => ipcRenderer.invoke('app:get-state'),
  saveConfig: (cfg) => ipcRenderer.invoke('config:save', cfg),
  generateReport: (opts) => ipcRenderer.invoke('report:generate', opts),
  getReport: (id) => ipcRenderer.invoke('report:get', id),
  getChatMessages: (jid) => ipcRenderer.invoke('chats:get', jid),
  openChatWindow: (jid) => ipcRenderer.invoke('chats:open-window', jid),
  openReportsFolder: () => ipcRenderer.invoke('report:open-folder'),
  openReportFile: (filePath) => ipcRenderer.invoke('report:open-file', filePath),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  copyText: (text) => ipcRenderer.invoke('app:copy', text),
  logout: () => ipcRenderer.invoke('whatsapp:logout'),
  reconnect: () => ipcRenderer.invoke('whatsapp:reconnect'),
  checkUpdate: () => ipcRenderer.invoke('app:check-update'),
  openUpdate: (url) => ipcRenderer.invoke('app:open-update', url),
  downloadUpdate: () => ipcRenderer.invoke('app:download-update'),
  installUpdate: () => ipcRenderer.invoke('app:install-update'),
  openRepo: () => ipcRenderer.invoke('app:open-repo'),
  onEvent: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on('wgm:event', listener);
    return () => ipcRenderer.removeListener('wgm:event', listener);
  }
});
