const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gbtDesktop", {
  isElectron: true,
  platform: process.platform,
  notify: (payload) => ipcRenderer.send("gbt:notify", payload),
  setBadgeCount: (count, dataUrl = "") =>
    ipcRenderer.send("gbt:set-badge", { count: Number(count || 0), dataUrl }),
  installAppUpdate: (downloadUrl, version = "") =>
    ipcRenderer.invoke("gbt:install-update", { downloadUrl, version }),
  getAuthStateSync: () => {
    try {
      return ipcRenderer.sendSync("gbt:get-auth-sync");
    } catch {
      return null;
    }
  },
  setAuthState: (state) => ipcRenderer.send("gbt:set-auth", state),
  clearAuthState: () => ipcRenderer.send("gbt:clear-auth"),
  onNavigate: (cb) => {
    const handler = (_evt, linkPath) => {
      if (typeof cb === "function") cb(linkPath);
    };
    ipcRenderer.on("gbt:navigate", handler);
    return () => ipcRenderer.removeListener("gbt:navigate", handler);
  },
});
