use crate::error::CommandError;

#[cfg(target_os = "macos")]
fn league_is_frontmost() -> bool {
    use std::process::Command;

    let Ok(front) = Command::new("lsappinfo").arg("front").output() else {
        return false;
    };
    let asn = String::from_utf8_lossy(&front.stdout).trim().to_string();

    Command::new("lsappinfo")
        .args(["info", "-only", "name", &asn])
        .output()
        .map(|out| {
            String::from_utf8_lossy(&out.stdout)
                .to_lowercase()
                .contains("league")
        })
        .unwrap_or(false)
}

// The synthetic key press goes to whichever window has focus, so it may only be sent
// once League is confirmed to be that window.
fn send_key_if_focused(
    league_has_focus: impl FnOnce() -> bool,
    send_key: impl FnOnce() -> Result<(), String>,
) -> Result<(), String> {
    if !league_has_focus() {
        return Err("League is not the foreground window".to_string());
    }
    send_key()
}

// Sends the "X" key to the League spectator client to cycle the scoreboard
// between item view and gold view.
#[tauri::command]
pub(crate) async fn toggle_scoreboard() -> Result<(), CommandError> {
    tauri::async_runtime::spawn_blocking(send_scoreboard_key)
        .await
        .map_err(|e| CommandError::Platform(e.to_string()))?
        .map_err(CommandError::Platform)
}

#[cfg(target_os = "windows")]
fn send_scoreboard_key() -> Result<(), String> {
    use std::time::Duration;
    use windows::core::w;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
        KEYEVENTF_SCANCODE, VIRTUAL_KEY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetForegroundWindow, SetForegroundWindow,
    };

    // Set-1 scan code for the "X" key. Games read raw/DirectInput and ignore
    // virtual-key-only SendInput events, so we must send the hardware scan code.
    const SCANCODE_X: u16 = 0x2D;

    let hwnd = unsafe { FindWindowW(w!("RiotWindowClass"), None) }
        .ok()
        .filter(|hwnd| !hwnd.is_invalid())
        .ok_or("League window not found")?;

    send_key_if_focused(
        || unsafe {
            // Windows often refuses a foreground request from a background process, and
            // the return value does not say which window ended up in front. Ask instead.
            let _ = SetForegroundWindow(hwnd);
            std::thread::sleep(Duration::from_millis(100));
            GetForegroundWindow() == hwnd
        },
        || {
            let make_input = |flags: KEYBD_EVENT_FLAGS| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VIRTUAL_KEY(0),
                        wScan: SCANCODE_X,
                        dwFlags: flags,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            };

            let inputs = [
                make_input(KEYEVENTF_SCANCODE),
                make_input(KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP),
            ];

            let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
            if sent as usize != inputs.len() {
                return Err(format!(
                    "SendInput delivered {} of {} key events",
                    sent,
                    inputs.len()
                ));
            }
            Ok(())
        },
    )
}

#[cfg(target_os = "macos")]
fn send_scoreboard_key() -> Result<(), String> {
    use core_graphics::event::{CGEvent, CGEventTapLocation};
    use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};

    const KVK_ANSI_X: u16 = 0x07;

    send_key_if_focused(league_is_frontmost, || {
        let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
            .map_err(|_| "Failed to create event source".to_string())?;

        let down = CGEvent::new_keyboard_event(source.clone(), KVK_ANSI_X, true)
            .map_err(|_| "Failed to create key-down event".to_string())?;
        let up = CGEvent::new_keyboard_event(source, KVK_ANSI_X, false)
            .map_err(|_| "Failed to create key-up event".to_string())?;

        down.post(CGEventTapLocation::HID);
        up.post(CGEventTapLocation::HID);

        Ok(())
    })
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn send_scoreboard_key() -> Result<(), String> {
    Err("Unsupported OS".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn key_is_not_sent_when_league_lacks_focus() {
        let sent = Cell::new(false);

        let result = send_key_if_focused(
            || false,
            || {
                sent.set(true);
                Ok(())
            },
        );

        assert!(result.is_err());
        assert!(!sent.get());
    }

    #[test]
    fn key_is_sent_when_league_has_focus() {
        let sent = Cell::new(false);

        let result = send_key_if_focused(
            || true,
            || {
                sent.set(true);
                Ok(())
            },
        );

        assert_eq!(result, Ok(()));
        assert!(sent.get());
    }

    #[test]
    fn a_failed_key_send_reaches_the_caller() {
        let result = send_key_if_focused(|| true, || Err("blocked".to_string()));

        assert_eq!(result, Err("blocked".to_string()));
    }
}
