import { getVersion as getTauriVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  isEnabled as isAutostartEnabled,
  enable as enableAutostart,
  disable as disableAutostart,
} from "@tauri-apps/plugin-autostart";
import pkg from "../package.json";
import { DEFAULT_APP_SETTINGS, sanitizeSettings } from "./defaults.js";

const STORAGE_KEY = "play-trick-settings-v1";
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("play-trick-bus") : null;

export function isTauriEnv() {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

export function isElectronEnv() {
  return typeof window !== "undefined" && Boolean(window.__ELECTRON_BRIDGE__);
}

export function isDesktopEnv() {
  return isTauriEnv() || isElectronEnv();
}

function loadLocalSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return sanitizeSettings(DEFAULT_APP_SETTINGS);
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return sanitizeSettings(DEFAULT_APP_SETTINGS);
  }
}

export async function getAppVersion() {
  if (isElectronEnv()) {
    try {
      return await window.__ELECTRON_BRIDGE__.getVersion();
    } catch {
      return pkg.version;
    }
  }
  if (isTauriEnv()) {
    try {
      return await getTauriVersion();
    } catch {
      return pkg.version;
    }
  }
  return pkg.version;
}

export async function getSettings() {
  if (isElectronEnv()) {
    const data = await window.__ELECTRON_BRIDGE__.getSettings();
    return sanitizeSettings(data);
  }
  if (isTauriEnv()) {
    const data = await invoke("get_settings");
    return sanitizeSettings(data);
  }
  return loadLocalSettings();
}

export async function updateSettings(nextSettings) {
  const clean = sanitizeSettings(nextSettings);
  if (isElectronEnv()) {
    const saved = await window.__ELECTRON_BRIDGE__.updateSettings(clean);
    return sanitizeSettings(saved);
  }
  if (isTauriEnv()) {
    const saved = await invoke("update_settings", { newSettings: clean });
    return sanitizeSettings(saved);
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  channel?.postMessage({ type: "settings-updated", payload: clean });
  return clean;
}

export async function clearMess() {
  if (isElectronEnv()) {
    await window.__ELECTRON_BRIDGE__.clearMess();
    return;
  }
  if (isTauriEnv()) {
    await invoke("clear_mess");
    return;
  }
  channel?.postMessage({ type: "clear-mess" });
}

export async function openSettings() {
  if (isElectronEnv()) {
    await window.__ELECTRON_BRIDGE__.openSettings();
    return;
  }
  if (isTauriEnv()) {
    await invoke("open_settings");
    return;
  }
  window.open("./settings.html", "play-trick-settings", "width=520,height=480");
}

export async function syncOverlayBounds() {
  if (isTauriEnv()) {
    await invoke("sync_overlay_bounds");
  }
}

export function setOverlayInteractive(interactive) {
  if (isElectronEnv()) {
    window.__ELECTRON_BRIDGE__.setOverlayInteractive(Boolean(interactive));
  }
}

export async function onSettingsUpdated(handler) {
  if (isElectronEnv()) {
    return window.__ELECTRON_BRIDGE__.onSettingsUpdated((payload) => {
      handler(sanitizeSettings(payload));
    });
  }
  if (isTauriEnv()) {
    return await listen("settings-updated", (event) => {
      handler(sanitizeSettings(event.payload));
    });
  }
  const onMsg = (e) => {
    if (e.data?.type === "settings-updated") {
      handler(sanitizeSettings(e.data.payload));
    }
  };
  channel?.addEventListener("message", onMsg);
  return () => channel?.removeEventListener("message", onMsg);
}

export async function onClearMess(handler) {
  if (isElectronEnv()) {
    return window.__ELECTRON_BRIDGE__.onClearMess(() => handler());
  }
  if (isTauriEnv()) {
    return await listen("clear-mess", () => handler());
  }
  const onMsg = (e) => {
    if (e.data?.type === "clear-mess") handler();
  };
  channel?.addEventListener("message", onMsg);
  return () => channel?.removeEventListener("message", onMsg);
}

export async function onGlobalMouse(handler) {
  if (isElectronEnv()) {
    return window.__ELECTRON_BRIDGE__.onGlobalMouse((payload) => {
      handler(payload);
    });
  }
  if (isTauriEnv()) {
    return await listen("global-mouse", (event) => {
      handler(event.payload);
    });
  }
  return () => {};
}

export async function getAutostart() {
  if (isElectronEnv()) {
    try {
      return await window.__ELECTRON_BRIDGE__.getAutostart();
    } catch {
      return false;
    }
  }
  if (!isTauriEnv()) return false;
  try {
    return await isAutostartEnabled();
  } catch {
    return false;
  }
}

export async function setAutostart(enabled) {
  if (isElectronEnv()) {
    try {
      return await window.__ELECTRON_BRIDGE__.setAutostart(Boolean(enabled));
    } catch {
      return false;
    }
  }
  if (!isTauriEnv()) return false;
  try {
    if (enabled) {
      await enableAutostart();
    } else {
      await disableAutostart();
    }
    return await isAutostartEnabled();
  } catch {
    return false;
  }
}
