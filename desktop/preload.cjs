'use strict';
const {contextBridge, ipcRenderer} = require('electron');
// One bounded capability per method. Never expose IPC, shell, or filesystem access.
contextBridge.exposeInMainWorld('creativeConnections', Object.freeze({
  askLocalAI: payload => ipcRenderer.invoke('cw:local-ai', payload),
  sendOsc: payload => ipcRenderer.invoke('cw:osc', payload),
  streamMotion: payload => ipcRenderer.invoke('cw:motion', payload),
  startTdLink: () => ipcRenderer.invoke('cw:td-link-start'),
  stopTdLink: () => ipcRenderer.invoke('cw:td-link-stop'),
  // Push channel: TD keeps sending after start() already resolved, so values arrive as events, not replies.
  onTdValue: callback => {
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('cw:td-value', handler);
    return () => ipcRenderer.removeListener('cw:td-value', handler);
  },
  blenderRequest: payload => ipcRenderer.invoke('cw:blender', payload),
  startBlenderLink: () => ipcRenderer.invoke('cw:blender-link-start'),
  stopBlenderLink: () => ipcRenderer.invoke('cw:blender-link-stop'),
  onBlenderValue: callback => {
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('cw:blender-value', handler);
    return () => ipcRenderer.removeListener('cw:blender-value', handler);
  },
}));
