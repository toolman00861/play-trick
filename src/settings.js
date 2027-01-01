import { getVersion } from "@tauri-apps/api/app";
import pkg from "../package.json";
import {
  clearMess,
  getAutostart,
  getSettings,
  isTauriEnv,
  onSettingsUpdated,
  setAutostart,
  updateSettings,
} from "./bridge.js";
import { DEFAULT_APP_SETTINGS } from "./defaults.js";
import { MODE_REGISTRY } from "./modes/registry.js";

const modeTabsEl = document.getElementById("modeTabs");
const panelHostEl = document.getElementById("panelHost");
const pauseToggle = document.getElementById("pauseToggle");
const autostartToggle = document.getElementById("autostartToggle");
const autostartWrap = document.getElementById("autostartWrap");
const clearBtn = document.getElementById("clearBtn");
const contactInfo = document.getElementById("contactInfo");

let currentSettings = structuredClone(DEFAULT_APP_SETTINGS);
let activeModeId = MODE_REGISTRY[0].id;

function createSwitchRow(label, checked, onChange) {
  const row = document.createElement("div");
  row.className = "row";

  const span = document.createElement("span");
  span.className = "row-label";
  span.textContent = label;

  const sw = document.createElement("label");
  sw.className = "switch";

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = Boolean(checked);
  input.addEventListener("change", () => onChange(input.checked));

  const slider = document.createElement("span");
  slider.className = "slider";

  sw.append(input, slider);
  row.append(span, sw);
  return row;
}

function createRangeRow(label, { min, max, step, value, format, onChange }) {
  const row = document.createElement("div");
  row.className = "row";

  const span = document.createElement("span");
  span.className = "row-label";
  span.textContent = label;

  const ctrl = document.createElement("div");
  ctrl.className = "row-control";

  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  const valEl = document.createElement("span");
  valEl.className = "row-val";
  valEl.textContent = format(value);

  input.addEventListener("input", () => {
    const num = Number(input.value);
    valEl.textContent = format(num);
    onChange(num);
  });

  ctrl.append(input, valEl);
  row.append(span, ctrl);
  return row;
}

async function patchSettings(mutator) {
  const draft = structuredClone(currentSettings);
  mutator(draft);
  currentSettings = await updateSettings(draft);
}

/**
 * 每个玩法独立一个设置渲染器；新增玩法时在此追加即可
 */
const MODE_PANELS = {
  cockroach(host, cfg) {
    host.append(
      createSwitchRow("启用", cfg.enabled, (v) =>
        patchSettings((s) => {
          s.modes.cockroach.enabled = v;
        })
      ),
      createRangeRow("最多数量", {
        min: 1,
        max: 50,
        step: 1,
        value: cfg.maxCount,
        format: (v) => `${v}`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.cockroach.maxCount = v;
          }),
      }),
      createRangeRow("体型", {
        min: 0.5,
        max: 1.8,
        step: 0.05,
        value: cfg.scale,
        format: (v) => `${v.toFixed(2)}x`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.cockroach.scale = v;
          }),
      }),
      createRangeRow("拉粑粑间隔", {
        min: 2,
        max: 60,
        step: 1,
        value: cfg.poopIntervalSec,
        format: (v) => `${v}s`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.cockroach.poopIntervalSec = v;
          }),
      }),
      createRangeRow("尸体停留", {
        min: 1,
        max: 60,
        step: 1,
        value: cfg.corpseLifetimeSec,
        format: (v) => `${v}s`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.cockroach.corpseLifetimeSec = v;
          }),
      }),
      createRangeRow("粑粑停留", {
        min: 1,
        max: 120,
        step: 1,
        value: cfg.poopLifetimeSec,
        format: (v) => `${v}s`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.cockroach.poopLifetimeSec = v;
          }),
      }),
      createSwitchRow("音效", cfg.soundEnabled, (v) =>
        patchSettings((s) => {
          s.modes.cockroach.soundEnabled = v;
        })
      )
    );
  },

  dungBeetle(host, cfg) {
    host.append(
      createSwitchRow("启用", cfg.enabled, (v) =>
        patchSettings((s) => {
          s.modes.dungBeetle.enabled = v;
        })
      ),
      createRangeRow("最多数量", {
        min: 1,
        max: 15,
        step: 1,
        value: cfg.maxCount,
        format: (v) => `${v}`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.dungBeetle.maxCount = v;
          }),
      }),
      createRangeRow("体型", {
        min: 0.5,
        max: 1.8,
        step: 0.05,
        value: cfg.scale,
        format: (v) => `${v.toFixed(2)}x`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.dungBeetle.scale = v;
          }),
      }),
      createRangeRow("粪球上限", {
        min: 16,
        max: 44,
        step: 2,
        value: cfg.maxBallSize,
        format: (v) => `${v}px`,
        onChange: (v) =>
          patchSettings((s) => {
            s.modes.dungBeetle.maxBallSize = v;
          }),
      }),
      createSwitchRow("收集蟑螂粑粑", cfg.eatCockroachPoop, (v) =>
        patchSettings((s) => {
          s.modes.dungBeetle.eatCockroachPoop = v;
        })
      ),
      createSwitchRow("音效", cfg.soundEnabled, (v) =>
        patchSettings((s) => {
          s.modes.dungBeetle.soundEnabled = v;
        })
      )
    );
  },
};

function renderTabs() {
  modeTabsEl.innerHTML = "";
  for (const mode of MODE_REGISTRY) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tab-btn${mode.id === activeModeId ? " active" : ""}`;
    btn.textContent = mode.label;
    btn.addEventListener("click", () => {
      activeModeId = mode.id;
      renderTabs();
      renderPanel();
    });
    modeTabsEl.append(btn);
  }
}

function renderPanel() {
  panelHostEl.innerHTML = "";
  const renderer = MODE_PANELS[activeModeId];
  const cfg = currentSettings.modes?.[activeModeId];
  if (renderer && cfg) {
    renderer(panelHostEl, cfg);
  }
}

function syncFooter() {
  pauseToggle.checked = Boolean(currentSettings.paused);
}

async function init() {
  currentSettings = await getSettings();
  renderTabs();
  renderPanel();
  syncFooter();

  if (isTauriEnv()) {
    try {
      const ver = await getVersion();
      contactInfo.textContent = `v${ver} · 微信：toolman2004`;
    } catch {
      contactInfo.textContent = `v${pkg.version} · 微信：toolman2004`;
    }
    autostartToggle.checked = await getAutostart();
    autostartToggle.addEventListener("change", async () => {
      autostartToggle.checked = await setAutostart(autostartToggle.checked);
    });
  } else {
    contactInfo.textContent = `v${pkg.version} · 微信：toolman2004`;
    autostartWrap.style.display = "none";
  }

  pauseToggle.addEventListener("change", () => {
    patchSettings((s) => {
      s.paused = pauseToggle.checked;
    });
  });

  clearBtn.addEventListener("click", () => {
    clearMess();
  });

  await onSettingsUpdated((next) => {
    currentSettings = next;
    syncFooter();
    // 拖拽滑块时不重建 DOM，避免打断交互
    const active = document.activeElement;
    if (!active || !panelHostEl.contains(active) || active.type !== "range") {
      renderPanel();
    }
  });
}

init();
