'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kumone', {
  call: (method, ...args) => ipcRenderer.invoke('api', method, args),
  win: {
    minimize: () => ipcRenderer.invoke('win:minimize'),
    maximize: () => ipcRenderer.invoke('win:maximize'),
    close: () => ipcRenderer.invoke('win:close'),
    focus: () => ipcRenderer.invoke('win:focus'),
    isMaximized: () => ipcRenderer.invoke('win:isMaximized'),
    dragStart: () => ipcRenderer.send('win:drag-start'),
    dragEnd: () => ipcRenderer.send('win:drag-end'),
    onMaximize: (fn) => {
      const handler = (_e, value) => fn(value);
      ipcRenderer.on('win:maximized', handler);
      return () => ipcRenderer.removeListener('win:maximized', handler);
    },
  },
  clipboard: {
    read: () => ipcRenderer.invoke('clip:read'),
    write: (text) => ipcRenderer.invoke('clip:write', text),
    arm: (on) => ipcRenderer.send('clip:arm', on),
    onAction: (fn) => {
      const handler = (_e, action) => fn(action);
      ipcRenderer.on('clip:action', handler);
      return () => ipcRenderer.removeListener('clip:action', handler);
    },
  },
  lyrics: {
    open: () => ipcRenderer.invoke('lyrics:open'),
    close: () => ipcRenderer.invoke('lyrics:close'),
    isOpen: () => ipcRenderer.invoke('lyrics:isOpen'),
    update: (payload) => ipcRenderer.invoke('lyrics:update', payload),
    onData: (fn) => {
      const handler = (_e, payload) => fn(payload);
      ipcRenderer.on('lyrics:data', handler);
      return () => ipcRenderer.removeListener('lyrics:data', handler);
    },
    onClosed: (fn) => {
      const handler = () => fn();
      ipcRenderer.on('lyrics:closed', handler);
      return () => ipcRenderer.removeListener('lyrics:closed', handler);
    },
    onOpened: (fn) => {
      const handler = () => fn();
      ipcRenderer.on('lyrics:opened', handler);
      return () => ipcRenderer.removeListener('lyrics:opened', handler);
    },
  },
  player: {
    sync: (payload) => ipcRenderer.invoke('player:sync', payload),
    onCommand: (fn) => {
      const handler = (_e, cmd) => fn(cmd);
      ipcRenderer.on('player:command', handler);
      return () => ipcRenderer.removeListener('player:command', handler);
    },
    onState: (fn) => {
      const handler = (_e, payload) => fn(payload);
      ipcRenderer.on('player:state', handler);
      return () => ipcRenderer.removeListener('player:state', handler);
    },
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  },
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    setNativeTheme: (mode) => ipcRenderer.invoke('theme:native', mode),
    chooseDataDir: () => ipcRenderer.invoke('app:chooseDataDir'),
    resetDataDir: () => ipcRenderer.invoke('app:resetDataDir'),
    openDataDir: () => ipcRenderer.invoke('app:openDataDir'),
    relaunch: () => ipcRenderer.invoke('app:relaunch'),
    setHwAccel: (on) => ipcRenderer.invoke('app:setHwAccel', on),
  },
});
