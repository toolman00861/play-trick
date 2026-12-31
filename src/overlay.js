import {
  clearMess,
  getSettings,
  isTauriEnv,
  onClearMess,
  onGlobalMouse,
  onSettingsUpdated,
  openSettings,
} from "./bridge.js";
import { DEFAULT_APP_SETTINGS } from "./defaults.js";
import { MODE_REGISTRY } from "./modes/registry.js";

const canvas = document.getElementById("overlayCanvas");
const ctx = canvas.getContext("2d");

let width = window.innerWidth;
let height = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 2);
let appSettings = structuredClone(DEFAULT_APP_SETTINGS);

const activeModes = MODE_REGISTRY.map((entry) => entry.create());

function resizeCanvas() {
  width = window.innerWidth;
  height = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

function dispatchMouseMove(x, y) {
  const now = performance.now();
  for (const mode of activeModes) {
    mode.onMouseMove?.(x, y, now);
  }
}

function dispatchMouseClick(x, y) {
  if (appSettings.paused) return;
  for (const mode of activeModes) {
    const modeCfg = appSettings.modes?.[mode.id];
    if (modeCfg) {
      mode.onMouseClick?.(x, y, modeCfg);
    }
  }
}

function clearAllMess() {
  for (const mode of activeModes) {
    mode.clearMess?.();
  }
}

async function init() {
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  try {
    appSettings = await getSettings();
  } catch (err) {
    console.error("getSettings failed:", err);
  }

  try {
    await onSettingsUpdated((next) => {
      appSettings = next;
    });

    await onClearMess(() => {
      clearAllMess();
    });
  } catch (err) {
    console.error("event listen failed:", err);
  }

  if (isTauriEnv()) {
    await onGlobalMouse((evt) => {
      if (!evt) return;
      const x = evt.nx * width;
      const y = evt.ny * height;
      if (evt.kind === "move") {
        dispatchMouseMove(x, y);
      } else if (evt.kind === "click") {
        dispatchMouseClick(x, y);
      }
    });
  } else {
    // 浏览器直接预览模式：衬淡色背景 + 本地鼠标事件 + 快捷按钮
    document.body.style.background = "#efebe3";
    const previewBar = document.getElementById("previewBar");
    previewBar.style.display = "flex";
    document.getElementById("previewClearBtn").addEventListener("click", () => {
      clearAllMess();
      clearMess();
    });
    document.getElementById("previewSettingsBtn").addEventListener("click", () => {
      openSettings();
    });

    window.addEventListener("mousemove", (e) => {
      dispatchMouseMove(e.clientX, e.clientY);
    });
    canvas.addEventListener("mousedown", (e) => {
      if (e.button === 0) {
        dispatchMouseClick(e.clientX, e.clientY);
      }
    });
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (!appSettings.paused) {
      for (const mode of activeModes) {
        const modeCfg = appSettings.modes?.[mode.id];
        if (modeCfg) {
          mode.update?.(dt, now, width, height, modeCfg);
        }
      }
    }

    for (const mode of activeModes) {
      const modeCfg = appSettings.modes?.[mode.id];
      if (modeCfg) {
        mode.render?.(ctx, now, modeCfg);
      }
    }

    ctx.restore();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

init();
