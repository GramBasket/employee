const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gbtDesktop", {
  isElectron: true,
  platform: process.platform,
  notify: (payload) => ipcRenderer.send("gbt:notify", payload),
});
