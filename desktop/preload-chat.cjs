const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wgmChat', {
  getChat: (jid) => ipcRenderer.invoke('chat:get', jid),
  listChats: () => ipcRenderer.invoke('chats:list'),
  summarize: (jid) => ipcRenderer.invoke('chat:summarize', jid),
  copyText: (text) => ipcRenderer.invoke('app:copy', text),
  onEvent: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on('wgm:event', listener);
    return () => ipcRenderer.removeListener('wgm:event', listener);
  }
});
