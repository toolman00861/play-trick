mod settings;
mod win32;

use settings::{load_settings, save_settings, AppSettings};
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};
use tauri_plugin_autostart::MacosLauncher;

struct AppState {
    settings: Mutex<AppSettings>,
}

fn show_settings_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> AppSettings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    mut new_settings: AppSettings,
) -> Result<AppSettings, String> {
    new_settings.sanitize();
    save_settings(&app, &new_settings)?;
    {
        let mut guard = state.settings.lock().unwrap();
        *guard = new_settings.clone();
    }
    let _ = app.emit("settings-updated", &new_settings);
    Ok(new_settings)
}

#[tauri::command]
fn clear_mess(app: AppHandle) {
    let _ = app.emit_to("overlay", "clear-mess", ());
}

#[tauri::command]
fn open_settings(app: AppHandle) {
    show_settings_window(&app);
}

#[tauri::command]
fn sync_overlay_bounds(app: AppHandle) {
    #[cfg(windows)]
    if let Some(overlay) = app.get_webview_window("overlay") {
        if let Ok(hwnd) = overlay.hwnd() {
            win32::apply_overlay_styles(hwnd.0 as isize);
        }
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_settings_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let initial_settings = load_settings(app.handle());
            app.manage(AppState {
                settings: Mutex::new(initial_settings),
            });

            // Hide settings window instead of closing it
            if let Some(settings_win) = app.get_webview_window("settings") {
                let win_clone = settings_win.clone();
                settings_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                });
            }

            // Configure overlay window as click-through across virtual desktop
            #[cfg(windows)]
            if let Some(overlay_win) = app.get_webview_window("overlay") {
                if let Ok(hwnd) = overlay_win.hwnd() {
                    win32::apply_overlay_styles(hwnd.0 as isize);
                }
            }

            // Start low-level global mouse hook
            win32::start_mouse_hook(app.handle().clone());

            // Build minimal system tray
            let open_item = MenuItem::with_id(app, "open_settings", "设置", true, None::<&str>)?;
            let pause_item = MenuItem::with_id(app, "toggle_pause", "暂停 / 继续", true, None::<&str>)?;
            let clear_item = MenuItem::with_id(app, "clear_mess", "一键清理", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &pause_item, &clear_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Play Trick")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open_settings" => show_settings_window(app),
                    "toggle_pause" => {
                        let state = app.state::<AppState>();
                        let updated = {
                            let mut guard = state.settings.lock().unwrap();
                            guard.paused = !guard.paused;
                            guard.clone()
                        };
                        let _ = save_settings(app, &updated);
                        let _ = app.emit("settings-updated", &updated);
                    }
                    "clear_mess" => {
                        let _ = app.emit_to("overlay", "clear-mess", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_settings_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _ = tray_builder.build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            update_settings,
            clear_mess,
            open_settings,
            sync_overlay_bounds
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
