const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("__ELECTRON_BRIDGE__", {
  getVersion: () => ipcRenderer.invoke("get-version"),
  getSettings: () => ipcRenderer.invoke("get-settings"),
  updateSettings: (next) => ipcRenderer.invoke("update-settings", next),
  clearMess: () => ipcRenderer.invoke("clear-mess"),
  openSettings: () => ipcRenderer.invoke("open-settings"),
  getAutostart: () => ipcRenderer.invoke("get-autostart"),
  setAutostart: (enabled) => ipcRenderer.invoke("set-autostart", enabled),
  setOverlayInteractive: (interactive) => ipcRenderer.send("set-overlay-interactive", interactive),

  onSettingsUpdated: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on("settings-updated", listener);
    return () => ipcRenderer.removeListener("settings-updated", listener);
  },
  onClearMess: (cb) => {
    const listener = () => cb();
    ipcRenderer.on("clear-mess", listener);
    return () => ipcRenderer.removeListener("clear-mess", listener);
  },
  onGlobalMouse: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on("global-mouse", listener);
    return () => ipcRenderer.removeListener("global-mouse", listener);
  },
});
