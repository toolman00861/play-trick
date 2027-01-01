use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct CockroachSettings {
    pub enabled: bool,
    pub max_count: u32,
    pub scale: f32,
    pub poop_interval_sec: f32,
    pub corpse_lifetime_sec: f32,
    pub poop_lifetime_sec: f32,
    pub max_corpses: u32,
    pub max_poops: u32,
    pub sound_enabled: bool,
}

impl Default for CockroachSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            max_count: 5,
            scale: 1.0,
            poop_interval_sec: 10.0,
            corpse_lifetime_sec: 8.0,
            poop_lifetime_sec: 13.0,
            max_corpses: 20,
            max_poops: 60,
            sound_enabled: true,
        }
    }
}

impl CockroachSettings {
    pub fn sanitize(&mut self) {
        self.max_count = self.max_count.clamp(1, 50);
        self.scale = self.scale.clamp(0.5, 1.8);
        self.poop_interval_sec = self.poop_interval_sec.clamp(2.0, 60.0);
        self.corpse_lifetime_sec = self.corpse_lifetime_sec.clamp(1.0, 60.0);
        self.poop_lifetime_sec = self.poop_lifetime_sec.clamp(1.0, 120.0);
        self.max_corpses = self.max_corpses.clamp(1, 100);
        self.max_poops = self.max_poops.clamp(1, 200);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct DungBeetleSettings {
    pub enabled: bool,
    pub max_count: u32,
    pub scale: f32,
    pub max_ball_size: f32,
    pub eat_cockroach_poop: bool,
    pub sound_enabled: bool,
}

impl Default for DungBeetleSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            max_count: 2,
            scale: 1.0,
            max_ball_size: 26.0,
            eat_cockroach_poop: true,
            sound_enabled: true,
        }
    }
}

impl DungBeetleSettings {
    pub fn sanitize(&mut self) {
        self.max_count = self.max_count.clamp(1, 15);
        self.scale = self.scale.clamp(0.5, 1.8);
        self.max_ball_size = self.max_ball_size.clamp(16.0, 44.0);
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ModesSettings {
    pub cockroach: CockroachSettings,
    pub dung_beetle: DungBeetleSettings,
    #[serde(flatten)]
    pub extra: serde_json::Map<String, serde_json::Value>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppSettings {
    pub paused: bool,
    pub modes: ModesSettings,
}

impl AppSettings {
    pub fn sanitize(&mut self) {
        self.modes.cockroach.sanitize();
        self.modes.dung_beetle.sanitize();
    }
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join("settings.json"))
}

pub fn load_settings(app: &AppHandle) -> AppSettings {
    let Some(path) = settings_path(app) else {
        return AppSettings::default();
    };
    let Ok(raw) = fs::read_to_string(&path) else {
        return AppSettings::default();
    };
    let mut parsed: AppSettings = serde_json::from_str(&raw).unwrap_or_default();
    parsed.sanitize();
    parsed
}

pub fn save_settings(app: &AppHandle, settings: &AppSettings) -> Result<(), String> {
    let path = settings_path(app).ok_or_else(|| "无法获取配置目录".to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())
}
