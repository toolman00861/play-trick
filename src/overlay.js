import {
  clearMess,
  getSettings,
  isElectronEnv,
  isTauriEnv,
  onClearMess,
  onGlobalMouse,
  onSettingsUpdated,
  openSettings,
  setOverlayInteractive,
} from "./bridge.js";
import { DEFAULT_APP_SETTINGS } from "./defaults.js";
import { drawPoopPellet } from "./modes/cockroach/renderer.js";
import { MODE_REGISTRY } from "./modes/registry.js";

const canvas = document.getElementById("overlayCanvas");
const ctx = canvas.getContext("2d");

let width = window.innerWidth;
let height = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 2);
let appSettings = structuredClone(DEFAULT_APP_SETTINGS);

const activeModes = MODE_REGISTRY.map((entry) => entry.create());

const world = {
  poops: [],
  addPoop(pellet, maxPoops = 80) {
    this.poops.push(pellet);
    const limit = Math.max(20, maxPoops);
    while (this.poops.length > limit) {
      this.poops.shift();
    }
  },
  clearPoops() {
    this.poops.length = 0;
  },
};

function resizeCanvas() {
  width = window.innerWidth;
  height = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

let lastMouseX = -9999;
let lastMouseY = -9999;
let lastInteractive = false;

function updateElectronHitTest() {
  if (!isElectronEnv()) return;
  let hit = false;
  if (!appSettings.paused) {
    for (const mode of activeModes) {
      const modeCfg = appSettings.modes?.[mode.id];
      if (modeCfg && mode.hitTest?.(lastMouseX, lastMouseY, modeCfg)) {
        hit = true;
        break;
      }
    }
  }
  if (hit !== lastInteractive) {
    lastInteractive = hit;
    setOverlayInteractive(hit);
  }
}

function dispatchMouseMove(x, y) {
  lastMouseX = x;
  lastMouseY = y;
  const now = performance.now();
  for (const mode of activeModes) {
    mode.onMouseMove?.(x, y, now);
  }
  updateElectronHitTest();
}

function dispatchMouseClick(x, y) {
  if (appSettings.paused) return;
  for (const mode of activeModes) {
    const modeCfg = appSettings.modes?.[mode.id];
    if (modeCfg) {
      mode.onMouseClick?.(x, y, modeCfg, world);
    }
  }
}

function clearAllMess() {
  world.clearPoops();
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

  if (isTauriEnv() || isElectronEnv()) {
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

    if (isElectronEnv()) {
      canvas.addEventListener("mousedown", (e) => {
        if (e.button === 0) {
          dispatchMouseClick(e.clientX, e.clientY);
          updateElectronHitTest();
        }
      });
    }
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
      const poopLifetime = appSettings.modes?.cockroach?.poopLifetimeSec ?? 13;
      const maxPoops = Math.max(60, appSettings.modes?.cockroach?.maxPoops ?? 60);
      for (let i = world.poops.length - 1; i >= 0; i--) {
        const p = world.poops[i];
        p.age += dt;
        if (p.vx || p.vy) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const damp = Math.exp(-8 * dt);
          p.vx *= damp;
          p.vy *= damp;
          if (Math.hypot(p.vx, p.vy) < 4) {
            p.vx = 0;
            p.vy = 0;
          }
        }
        if (p.lifetime > poopLifetime * 1.35) {
          p.lifetime = poopLifetime;
        }
        if (p.age >= p.lifetime) {
          world.poops.splice(i, 1);
        }
      }
      while (world.poops.length > maxPoops) {
        world.poops.shift();
      }

      for (const mode of activeModes) {
        const modeCfg = appSettings.modes?.[mode.id];
        if (modeCfg) {
          mode.update?.(dt, now, width, height, modeCfg, world);
        }
      }
      updateElectronHitTest();
    }

    for (const pellet of world.poops) {
      drawPoopPellet(ctx, pellet);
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
