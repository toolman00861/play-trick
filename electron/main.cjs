const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray } = require("electron");

const DEFAULT_SETTINGS = {
  paused: false,
  modes: {
    cockroach: {
      enabled: true,
      maxCount: 5,
      scale: 1.0,
      poopIntervalSec: 10.0,
      corpseLifetimeSec: 8.0,
      poopLifetimeSec: 13.0,
      maxCorpses: 20,
      maxPoops: 60,
      soundEnabled: true,
    },
    dungBeetle: {
      enabled: true,
      maxCount: 2,
      scale: 1.0,
      maxBallSize: 26,
      eatCockroachPoop: true,
      soundEnabled: true,
    },
  },
};

// 防重复运行
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let overlayWin = null;
let settingsWin = null;
let tray = null;
let isQuitting = false;
let mouseTimer = null;
let currentSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
let virtualBounds = { x: 0, y: 0, width: 1280, height: 720 };

function settingsFilePath() {
  return path.join(app.getPath("userData"), "settings.json");
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(settingsFilePath(), "utf8");
    const parsed = JSON.parse(raw);
    currentSettings = {
      paused: Boolean(parsed.paused),
      modes: {
        ...DEFAULT_SETTINGS.modes,
        ...(parsed.modes || {}),
        cockroach: {
          ...DEFAULT_SETTINGS.modes.cockroach,
          ...((parsed.modes && parsed.modes.cockroach) || {}),
        },
        dungBeetle: {
          ...DEFAULT_SETTINGS.modes.dungBeetle,
          ...((parsed.modes && parsed.modes.dungBeetle) || {}),
        },
      },
    };
  } catch {
    currentSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  }
  return currentSettings;
}

function saveSettings(next) {
  currentSettings = next;
  try {
    fs.mkdirSync(path.dirname(settingsFilePath()), { recursive: true });
    fs.writeFileSync(settingsFilePath(), JSON.stringify(currentSettings, null, 2), "utf8");
  } catch {
    // ignore disk errors
  }
  broadcastSettings();
  return currentSettings;
}

function broadcastSettings() {
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.webContents.send("settings-updated", currentSettings);
  }
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send("settings-updated", currentSettings);
  }
}

function getVirtualBounds() {
  const displays = screen.getAllDisplays();
  if (!displays.length) return { x: 0, y: 0, width: 1280, height: 720 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const d of displays) {
    minX = Math.min(minX, d.bounds.x);
    minY = Math.min(minY, d.bounds.y);
    maxX = Math.max(maxX, d.bounds.x + d.bounds.width);
    maxY = Math.max(maxY, d.bounds.y + d.bounds.height);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

function syncOverlayBounds() {
  virtualBounds = getVirtualBounds();
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setBounds(virtualBounds);
  }
}

function showSettingsWindow() {
  if (!settingsWin || settingsWin.isDestroyed()) {
    createSettingsWindow();
  }
  settingsWin.show();
  if (settingsWin.isMinimized()) settingsWin.restore();
  settingsWin.focus();
}

function iconPath() {
  return path.join(__dirname, "..", "src-tauri", "icons", "icon.png");
}

function createOverlayWindow() {
  virtualBounds = getVirtualBounds();

  overlayWin = new BrowserWindow({
    x: virtualBounds.x,
    y: virtualBounds.y,
    width: virtualBounds.width,
    height: virtualBounds.height,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  overlayWin.setAlwaysOnTop(true, "screen-saver");
  overlayWin.setIgnoreMouseEvents(true);
  overlayWin.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

function createSettingsWindow() {
  settingsWin = new BrowserWindow({
    width: 500,
    height: 470,
    resizable: false,
    autoHideMenuBar: true,
    show: false,
    title: "Play Trick",
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  settingsWin.setMenuBarVisibility(false);
  settingsWin.loadFile(path.join(__dirname, "..", "dist", "settings.html"));

  settingsWin.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault();
      settingsWin.hide();
    }
  });
}

function createTray() {
  const img = nativeImage.createFromPath(iconPath());
  tray = new Tray(img);
  tray.setToolTip("Play Trick");

  const menu = Menu.buildFromTemplate([
    { label: "设置", click: () => showSettingsWindow() },
    {
      label: "暂停 / 继续",
      click: () => {
        saveSettings({ ...currentSettings, paused: !currentSettings.paused });
      },
    },
    {
      label: "一键清理",
      click: () => {
        if (overlayWin && !overlayWin.isDestroyed()) {
          overlayWin.webContents.send("clear-mess");
        }
      },
    },
    { type: "separator" },
    {
      label: "退出",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on("click", () => showSettingsWindow());
}

function startMousePolling() {
  let prevX = -99999;
  let prevY = -99999;
  mouseTimer = setInterval(() => {
    if (!overlayWin || overlayWin.isDestroyed()) return;
    const pt = screen.getCursorScreenPoint();
    if (pt.x === prevX && pt.y === prevY) return;
    prevX = pt.x;
    prevY = pt.y;
    const nx = (pt.x - virtualBounds.x) / virtualBounds.width;
    const ny = (pt.y - virtualBounds.y) / virtualBounds.height;
    overlayWin.webContents.send("global-mouse", { kind: "move", nx, ny });
  }, 16);
}

function registerIpc() {
  ipcMain.handle("get-version", () => app.getVersion());
  ipcMain.handle("get-settings", () => currentSettings);
  ipcMain.handle("update-settings", (_e, next) => saveSettings(next));
  ipcMain.handle("clear-mess", () => {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.webContents.send("clear-mess");
    }
  });
  ipcMain.handle("open-settings", () => showSettingsWindow());
  ipcMain.handle("get-autostart", () => Boolean(app.getLoginItemSettings().openAtLogin));
  ipcMain.handle("set-autostart", (_e, enabled) => {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
    return Boolean(app.getLoginItemSettings().openAtLogin);
  });
  ipcMain.on("set-overlay-interactive", (_e, interactive) => {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.setIgnoreMouseEvents(!interactive);
    }
  });
}

app.on("second-instance", () => {
  showSettingsWindow();
});

app.whenReady().then(() => {
  loadSettings();
  registerIpc();
  createOverlayWindow();
  createSettingsWindow();
  createTray();
  startMousePolling();

  screen.on("display-metrics-changed", syncOverlayBounds);
  screen.on("display-added", syncOverlayBounds);
  screen.on("display-removed", syncOverlayBounds);
});

app.on("before-quit", () => {
  isQuitting = true;
  if (mouseTimer) {
    clearInterval(mouseTimer);
    mouseTimer = null;
  }
});

app.on("window-all-closed", () => {
  if (isQuitting) app.quit();
});
