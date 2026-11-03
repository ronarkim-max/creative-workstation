'use strict';
const {contextBridge, ipcRenderer} = require('electron');
// One bounded capability per method. Never expose IPC, shell, or filesystem access.
contextBridge.exposeInMainWorld('creativeConnections', Object.freeze({
  askLocalAI: payload => ipcRenderer.invoke('cw:local-ai', payload),
  sendOsc: payload => ipcRenderer.invoke('cw:osc', payload),
  streamMotion: payload => ipcRenderer.invoke('cw:motion', payload),
  blenderRequest: payload => ipcRenderer.invoke('cw:blender', payload),
}));
