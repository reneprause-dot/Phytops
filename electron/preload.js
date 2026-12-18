'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nativeStore', {
  getItem: k => ipcRenderer.sendSync('store:get', String(k)),
  setItem: (k, v) => ipcRenderer.sendSync('store:set', String(k), String(v)),
  removeItem: k => ipcRenderer.sendSync('store:remove', String(k)),
  encrypted: () => ipcRenderer.sendSync('store:enc')
});

contextBridge.exposeInMainWorld('nativeMail', { send: (cfg, msg) => ipcRenderer.invoke('mail:send', cfg, msg) });
contextBridge.exposeInMainWorld('nativeKosit', { status: () => ipcRenderer.invoke('kosit:status'), validate: (n, b64) => ipcRenderer.invoke('kosit:validate', n, b64), open: p => ipcRenderer.invoke('kosit:open', p) });
contextBridge.exposeInMainWorld('nativeHook', { send: (url, body, secret) => ipcRenderer.invoke('hook:send', url, body, secret) });
