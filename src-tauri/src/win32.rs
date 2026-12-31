use serde::Serialize;
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalMousePayload {
    pub kind: &'static str, // "move" | "click"
    pub nx: f64,            // normalized [0..1] across overlay client width
    pub ny: f64,            // normalized [0..1] across overlay client height
}

#[cfg(windows)]
mod imp {
    use super::GlobalMousePayload;
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicI64, AtomicIsize, Ordering};
    use std::sync::OnceLock;
    use std::time::{SystemTime, UNIX_EPOCH};
    use tauri::{AppHandle, Emitter};
    use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::ScreenToClient;
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, GetClientRect, GetMessageW, GetSystemMetrics, GetWindowLongPtrW,
        SetLayeredWindowAttributes, SetWindowLongPtrW, SetWindowPos, SetWindowsHookExW,
        UnhookWindowsHookEx, GWL_EXSTYLE, HWND_TOPMOST, LWA_ALPHA, MSG, MSLLHOOKSTRUCT,
        SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
        SWP_FRAMECHANGED, SWP_NOACTIVATE, WH_MOUSE_LL, WM_LBUTTONDOWN, WM_MOUSEMOVE,
        WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };

    static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
    static OVERLAY_HWND: AtomicIsize = AtomicIsize::new(0);
    static LAST_MOVE_MS: AtomicI64 = AtomicI64::new(0);

    fn now_ms() -> i64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0)
    }

    pub fn apply_overlay_styles(raw_hwnd: isize) {
        OVERLAY_HWND.store(raw_hwnd, Ordering::Relaxed);
        let hwnd = HWND(raw_hwnd as *mut c_void);

        unsafe {
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let target_flags = (WS_EX_LAYERED.0
                | WS_EX_TRANSPARENT.0
                | WS_EX_TOOLWINDOW.0
                | WS_EX_NOACTIVATE.0) as isize;
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | target_flags);
            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);

            let vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
            let vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
            let vw = GetSystemMetrics(SM_CXVIRTUALSCREEN);
            let vh = GetSystemMetrics(SM_CYVIRTUALSCREEN);

            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                vx,
                vy,
                vw,
                vh,
                SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }

    unsafe extern "system" fn low_level_mouse_proc(
        ncode: i32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if ncode >= 0 {
            let msg = wparam.0 as u32;
            let kind = match msg {
                WM_MOUSEMOVE => {
                    let now = now_ms();
                    let prev = LAST_MOVE_MS.load(Ordering::Relaxed);
                    if now - prev >= 16 {
                        LAST_MOVE_MS.store(now, Ordering::Relaxed);
                        Some("move")
                    } else {
                        None
                    }
                }
                WM_LBUTTONDOWN => Some("click"),
                _ => None,
            };

            if let Some(kind) = kind {
                let raw_hwnd = OVERLAY_HWND.load(Ordering::Relaxed);
                if raw_hwnd != 0 {
                    let info = &*(lparam.0 as *const MSLLHOOKSTRUCT);
                    let mut pt = POINT {
                        x: info.pt.x,
                        y: info.pt.y,
                    };
                    let hwnd = HWND(raw_hwnd as *mut c_void);
                    let mut rect = RECT::default();

                    if ScreenToClient(hwnd, &mut pt).as_bool()
                        && GetClientRect(hwnd, &mut rect).is_ok()
                    {
                        let cw = (rect.right - rect.left) as f64;
                        let ch = (rect.bottom - rect.top) as f64;
                        if cw > 0.0 && ch > 0.0 {
                            if let Some(app) = APP_HANDLE.get() {
                                let payload = GlobalMousePayload {
                                    kind,
                                    nx: pt.x as f64 / cw,
                                    ny: pt.y as f64 / ch,
                                };
                                let _ = app.emit_to("overlay", "global-mouse", payload);
                            }
                        }
                    }
                }
            }
        }
        CallNextHookEx(None, ncode, wparam, lparam)
    }

    pub fn start_mouse_hook(app: AppHandle) {
        let _ = APP_HANDLE.set(app);
        std::thread::spawn(|| unsafe {
            let Ok(hook) = SetWindowsHookExW(WH_MOUSE_LL, Some(low_level_mouse_proc), None, 0)
            else {
                return;
            };
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {}
            let _ = UnhookWindowsHookEx(hook);
        });
    }
}

#[cfg(not(windows))]
mod imp {
    use tauri::AppHandle;
    pub fn apply_overlay_styles(_raw_hwnd: isize) {}
    pub fn start_mouse_hook(_app: AppHandle) {}
}

pub fn apply_overlay_styles(raw_hwnd: isize) {
    imp::apply_overlay_styles(raw_hwnd);
}

pub fn start_mouse_hook(app: AppHandle) {
    imp::start_mouse_hook(app);
}
