export const DEFAULT_COCKROACH_SETTINGS = {
  enabled: true,
  maxCount: 5,
  scale: 1.0,
  poopIntervalSec: 10.0,
  corpseLifetimeSec: 8.0,
  poopLifetimeSec: 13.0,
  maxCorpses: 20,
  maxPoops: 60,
  soundEnabled: true,
};

export const DEFAULT_DUNG_BEETLE_SETTINGS = {
  enabled: true,
  maxCount: 2,
  scale: 1.0,
  maxBallSize: 26,
  eatCockroachPoop: true,
  soundEnabled: true,
};

export const DEFAULT_APP_SETTINGS = {
  paused: false,
  modes: {
    cockroach: { ...DEFAULT_COCKROACH_SETTINGS },
    dungBeetle: { ...DEFAULT_DUNG_BEETLE_SETTINGS },
  },
};

function clamp(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const modes = src.modes && typeof src.modes === "object" ? src.modes : {};
  const rc = modes.cockroach && typeof modes.cockroach === "object" ? modes.cockroach : {};
  const db = modes.dungBeetle && typeof modes.dungBeetle === "object" ? modes.dungBeetle : {};

  return {
    paused: Boolean(src.paused),
    modes: {
      ...modes,
      cockroach: {
        enabled: rc.enabled !== undefined ? Boolean(rc.enabled) : DEFAULT_COCKROACH_SETTINGS.enabled,
        maxCount: Math.round(clamp(rc.maxCount, 1, 50, DEFAULT_COCKROACH_SETTINGS.maxCount)),
        scale: Number(clamp(rc.scale, 0.5, 1.8, DEFAULT_COCKROACH_SETTINGS.scale).toFixed(2)),
        poopIntervalSec: Number(clamp(rc.poopIntervalSec, 2, 60, DEFAULT_COCKROACH_SETTINGS.poopIntervalSec).toFixed(1)),
        corpseLifetimeSec: Number(clamp(rc.corpseLifetimeSec, 1, 60, DEFAULT_COCKROACH_SETTINGS.corpseLifetimeSec).toFixed(1)),
        poopLifetimeSec: Number(clamp(rc.poopLifetimeSec, 1, 120, DEFAULT_COCKROACH_SETTINGS.poopLifetimeSec).toFixed(1)),
        maxCorpses: Math.round(clamp(rc.maxCorpses, 1, 100, DEFAULT_COCKROACH_SETTINGS.maxCorpses)),
        maxPoops: Math.round(clamp(rc.maxPoops, 1, 200, DEFAULT_COCKROACH_SETTINGS.maxPoops)),
        soundEnabled: rc.soundEnabled !== undefined ? Boolean(rc.soundEnabled) : DEFAULT_COCKROACH_SETTINGS.soundEnabled,
      },
      dungBeetle: {
        enabled: db.enabled !== undefined ? Boolean(db.enabled) : DEFAULT_DUNG_BEETLE_SETTINGS.enabled,
        maxCount: Math.round(clamp(db.maxCount, 1, 15, DEFAULT_DUNG_BEETLE_SETTINGS.maxCount)),
        scale: Number(clamp(db.scale, 0.5, 1.8, DEFAULT_DUNG_BEETLE_SETTINGS.scale).toFixed(2)),
        maxBallSize: Math.round(clamp(db.maxBallSize, 16, 44, DEFAULT_DUNG_BEETLE_SETTINGS.maxBallSize)),
        eatCockroachPoop:
          db.eatCockroachPoop !== undefined
            ? Boolean(db.eatCockroachPoop)
            : DEFAULT_DUNG_BEETLE_SETTINGS.eatCockroachPoop,
        soundEnabled:
          db.soundEnabled !== undefined
            ? Boolean(db.soundEnabled)
            : DEFAULT_DUNG_BEETLE_SETTINGS.soundEnabled,
      },
    },
  };
}
