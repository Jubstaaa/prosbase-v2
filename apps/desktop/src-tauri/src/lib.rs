mod config;

use config::{AppConfig, KeyringStore, LoadedConfig};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use tauri::Manager;

// Hardcoded on purpose. This used to live in config.json, and an old file left over
// from the beta pointed the app at beta.prosbase.com, which now 301s to the apex — a
// redirect that drops the auth header and the POST body, so nothing worked.
const API_URL: &str = "https://prosbase.com";

const HTTP_TIMEOUT: Duration = Duration::from_secs(15);

#[cfg(target_os = "macos")]
const MACOS_LEAGUE_PROCESS: &str = "LeagueofLegends";

struct Http(reqwest::Client);

#[cfg(target_os = "windows")]
fn detect_lol_game_dir() -> String {
    let paths = [
        "C:\\Riot Games\\League of Legends\\Game",
        "D:\\Riot Games\\League of Legends\\Game",
        "C:\\Program Files\\Riot Games\\League of Legends\\Game",
        "C:\\Program Files (x86)\\Riot Games\\League of Legends\\Game",
    ];

    for path in paths {
        if std::path::Path::new(path).exists() {
            return path.to_string();
        }
    }

    paths[0].to_string()
}

fn config_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No app data directory: {}", e))?;
    // Reading needs no directory, and a missing one fails the next save with its own error.
    fs::create_dir_all(&dir).ok();
    Ok(dir.join("config.json"))
}

// The next save overwrites config.json, so a file we could not read is copied aside instead
// of losing the credentials in it, and the warning tells the user why the settings are empty.
fn read_config_file(path: &Path) -> (AppConfig, Option<String>) {
    if !path.exists() {
        return (AppConfig::default(), None);
    }

    let parsed = fs::read_to_string(path)
        .map_err(|e| e.to_string())
        .and_then(|data| serde_json::from_str(&data).map_err(|e| e.to_string()));

    match parsed {
        Ok(config) => (config, None),
        Err(reason) => {
            let backup = path.with_file_name("config.invalid.json");
            let warning = match fs::copy(path, &backup) {
                Ok(_) => format!(
                    "config.json could not be read ({}), so settings start empty; the old file was kept as {}",
                    reason,
                    backup.display()
                ),
                Err(e) => format!(
                    "config.json could not be read ({}) or copied aside ({}), so settings start empty and the next save replaces it",
                    reason, e
                ),
            };
            (AppConfig::default(), Some(warning))
        }
    }
}

fn write_config_file(path: &Path, config: &AppConfig) -> Result<(), String> {
    let data = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
    fs::write(path, data).map_err(|e| e.to_string())
}

// Credential store problems come back as warnings rather than errors: the settings are
// still usable, and the front end shows the warnings in its log.
#[tauri::command]
fn get_config(app: tauri::AppHandle) -> Result<LoadedConfig, String> {
    let path = config_path(&app)?;
    let (on_disk, read_warning) = read_config_file(&path);
    let mut loaded = config::load(on_disk, &KeyringStore);
    loaded.warnings.extend(read_warning);

    if let Some(on_disk) = &loaded.rewrite {
        if let Err(e) = write_config_file(&path, on_disk) {
            loaded.warnings.push(format!(
                "Secrets are in the credential store, but config.json still has a copy: {}",
                e
            ));
        }
    }

    Ok(LoadedConfig {
        config: loaded.config,
        warnings: loaded.warnings,
    })
}

#[tauri::command]
fn save_config(app: tauri::AppHandle, config: AppConfig) -> Result<Vec<String>, String> {
    let path = config_path(&app)?;
    let (on_disk, warnings) = config::save(&config, &KeyringStore);
    write_config_file(&path, &on_disk)?;
    Ok(warnings)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LiveGameData {
    #[serde(rename = "gameId")]
    pub game_id: Option<u64>,
    #[serde(rename = "platformId")]
    pub platform_id: Option<String>,
    pub observers: Option<Observers>,
    pub participants: Option<Vec<serde_json::Value>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Observers {
    #[serde(rename = "encryptionKey")]
    pub encryption_key: String,
}

#[tauri::command]
async fn fetch_live_game(
    http: tauri::State<'_, Http>,
    region: String,
    game_name: String,
    tag_line: String,
) -> Result<Option<LiveGameData>, String> {
    let res = http
        .0
        .get(format!("{}/api/live/check", API_URL))
        .query(&[
            ("region", &region),
            ("gameName", &game_name),
            ("tagLine", &tag_line),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Ok(None);
    }
    let game: LiveGameData = res.json().await.map_err(|e| e.to_string())?;
    Ok(Some(game))
}

// Cut by characters: a byte offset can land inside a multi-byte character, and slicing
// there panics.
fn preview(body: &str) -> String {
    body.chars().take(200).collect()
}

#[tauri::command]
async fn update_twitch_title(
    http: tauri::State<'_, Http>,
    client_id: String,
    oauth_token: String,
    channel: String,
    title: String,
) -> Result<(), String> {
    let client = &http.0;

    let token = oauth_token.strip_prefix("oauth:").unwrap_or(&oauth_token);

    let clean_channel = channel.trim_start_matches('#').to_lowercase();

    let user_res = client
        .get("https://api.twitch.tv/helix/users")
        .query(&[("login", &clean_channel)])
        .header("Client-ID", &client_id)
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let user_status = user_res.status();
    let user_body = user_res.text().await.map_err(|e| e.to_string())?;
    if !user_status.is_success() {
        return Err(format!(
            "Twitch user lookup failed: {} {}",
            user_status,
            preview(&user_body)
        ));
    }
    let user_data: serde_json::Value = serde_json::from_str(&user_body).map_err(|e| {
        format!(
            "Failed to parse user response: {} body: {}",
            e,
            preview(&user_body)
        )
    })?;
    let broadcaster_id = user_data["data"][0]["id"]
        .as_str()
        .ok_or_else(|| format!("Could not get broadcaster ID from: {}", preview(&user_body)))?
        .to_string();

    let res = client
        .patch("https://api.twitch.tv/helix/channels")
        .query(&[("broadcaster_id", &broadcaster_id)])
        .header("Client-ID", &client_id)
        .header("Authorization", format!("Bearer {}", token))
        .json(&serde_json::json!({ "title": title }))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        let body = res.text().await.unwrap_or_default();
        return Err(format!("Title update failed: {}", body));
    }

    Ok(())
}

// Riot names every spectator server after its platform id; the list keeps an unknown
// platform from being turned into a hostname.
const SPECTATOR_PLATFORMS: &[&str] = &[
    "euw1", "eun1", "na1", "kr", "br1", "la1", "la2", "oc1", "tr1", "ru", "jp1", "ph2", "sg2",
    "th2", "tw2", "vn2", "me1",
];

fn spectator_host(platform_id: &str) -> Option<String> {
    let platform = platform_id.to_lowercase();
    SPECTATOR_PLATFORMS
        .contains(&platform.as_str())
        .then(|| format!("spectator.{platform}.lol.pvp.net"))
}

#[tauri::command]
fn launch_spectator(
    platform_id: String,
    encryption_key: String,
    game_id: u64,
) -> Result<String, String> {
    let spectator_host = spectator_host(&platform_id)
        .ok_or_else(|| format!("Unsupported platform: {}", platform_id))?;

    let spectator_arg = format!(
        "spectator {}:8080 {} {} {}",
        spectator_host,
        encryption_key,
        game_id,
        platform_id.to_uppercase()
    );

    // macOS: run from Game directory with riot_launched env, UseRads and GameBaseDir
    #[cfg(target_os = "macos")]
    {
        let game_dir =
            std::path::PathBuf::from("/Applications/League of Legends.app/Contents/LoL/Game");

        let result = Command::new("./LeagueofLegends.app/Contents/MacOS/LeagueofLegends")
            .arg(&spectator_arg)
            .arg("-UseRads")
            .arg("-GameBaseDir=..")
            .env("riot_launched", "true")
            .current_dir(&game_dir)
            .spawn();

        match result {
            Ok(_) => Ok(format!("Launched: {}", spectator_arg)),
            Err(e) => Err(format!("Failed to launch LoL: {}", e)),
        }
    }

    // Windows: launch directly, no bat file
    #[cfg(target_os = "windows")]
    {
        let game_dir = detect_lol_game_dir();
        let exe_path = format!("{}\\League of Legends.exe", game_dir);

        // Only the two flags macOS uses, where spectating works. -SkipBuild also suppressed
        // the client's own version check, which is why a two-patch-old install showed a
        // black screen instead of saying it needed an update.
        let result = Command::new(&exe_path)
            .arg(&spectator_arg)
            .arg("-UseRads")
            .arg("-GameBaseDir=..")
            .env("riot_launched", "true")
            .current_dir(&game_dir)
            .spawn();

        match result {
            Ok(_) => Ok(format!(
                "Launched: exe={} dir={} arg={}",
                exe_path, game_dir, spectator_arg
            )),
            Err(e) => Err(format!(
                "Failed: exe={} dir={} err={}",
                exe_path, game_dir, e
            )),
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        Err("Unsupported OS".to_string())
    }
}

fn login_error(status: reqwest::StatusCode) -> String {
    match status {
        reqwest::StatusCode::UNAUTHORIZED => "Invalid password or code".to_string(),
        reqwest::StatusCode::TOO_MANY_REQUESTS => {
            "Too many login attempts. Try again later.".to_string()
        }
        _ => format!("Login failed: {}", status),
    }
}

fn cookie_value<'a>(
    set_cookie_headers: impl IntoIterator<Item = &'a str>,
    name: &str,
) -> Option<&'a str> {
    set_cookie_headers.into_iter().find_map(|header| {
        let (cookie_name, value) = header.split(';').next()?.split_once('=')?;
        (cookie_name.trim() == name).then_some(value.trim())
    })
}

// The code field is optional on the form because the API only asks for one once a second
// factor is configured; a blank field must not be sent as an empty code.
fn login_body(password: &str, code: Option<&str>) -> serde_json::Value {
    match code.map(str::trim).filter(|code| !code.is_empty()) {
        Some(code) => serde_json::json!({ "password": password, "code": code }),
        None => serde_json::json!({ "password": password }),
    }
}

#[tauri::command]
async fn admin_login(
    http: tauri::State<'_, Http>,
    password: String,
    code: Option<String>,
) -> Result<String, String> {
    let res = http
        .0
        .post(format!("{}/api/admin/login", API_URL))
        .json(&login_body(&password, code.as_deref()))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err(login_error(res.status()));
    }

    let set_cookie_headers = res
        .headers()
        .get_all("set-cookie")
        .iter()
        .filter_map(|v| v.to_str().ok());

    // The token is base64, a dot and a hex signature, so these three are the only
    // characters the API percent-encodes in the cookie value.
    let token = cookie_value(set_cookie_headers, "admin_token")
        .map(|s| {
            s.replace("%3D", "=")
                .replace("%2B", "+")
                .replace("%2F", "/")
        })
        .unwrap_or_default();

    if token.is_empty() {
        return Err("Could not extract auth token".to_string());
    }

    Ok(token)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GameStatus {
    pub active: bool,
    #[serde(rename = "gameLength")]
    pub game_length: Option<i64>,
}

#[tauri::command]
async fn check_game_status(
    http: tauri::State<'_, Http>,
    token: String,
    region: String,
    game_name: String,
    tag_line: String,
) -> Result<GameStatus, String> {
    let res = http
        .0
        .get(format!("{}/api/live/status", API_URL))
        .query(&[
            ("region", &region),
            ("gameName", &game_name),
            ("tagLine", &tag_line),
        ])
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err(format!("Game status check failed: {}", res.status()));
    }

    res.json().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_overlay_state(
    http: tauri::State<'_, Http>,
    token: String,
    state: serde_json::Value,
) -> Result<(), String> {
    let res = http
        .0
        .post(format!("{}/api/overlay/state", API_URL))
        .header("Authorization", format!("Bearer {}", token))
        .json(&state)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err(format!("Overlay state update failed: {}", res.status()));
    }

    Ok(())
}

#[tauri::command]
async fn fetch_active_games(
    http: tauri::State<'_, Http>,
    token: String,
) -> Result<Vec<serde_json::Value>, String> {
    let res = http
        .0
        .get(format!("{}/api/live/active", API_URL))
        .timeout(Duration::from_secs(30))
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        let status = res.status().as_u16();
        return Err(format!("API error: {}", status));
    }

    res.json().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn kill_league() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(kill_league_and_wait)
        .await
        .map_err(|e| e.to_string())?
}

fn kill_league_and_wait() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        // Nothing to kill is the usual case, and a kill that did fail shows up below as a
        // process that is still running.
        Command::new("pkill")
            .args(["-f", MACOS_LEAGUE_PROCESS])
            .output()
            .ok();
    }

    #[cfg(target_os = "windows")]
    {
        // Same as pkill: the wait below is what reports a kill that failed.
        Command::new("cmd")
            .args(["/C", "taskkill", "/F", "/IM", "League of Legends.exe"])
            .output()
            .ok();
    }

    // taskkill returns before Windows has finished tearing the process down. Launching the
    // next spectator while the old one still holds its handles is what broke every game
    // after the first: the first launch has nothing to kill and works, the second starts on
    // top of a half-dead process and fails to fetch chunks. So wait for it to actually go.
    for _ in 0..40 {
        if !league_is_running() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(250));
    }

    Err("League of Legends is still running after 10s".to_string())
}

fn league_is_running() -> bool {
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args([
                "/C",
                "tasklist",
                "/FI",
                "IMAGENAME eq League of Legends.exe",
                "/NH",
            ])
            .output()
            .map(|out| String::from_utf8_lossy(&out.stdout).contains("League of Legends.exe"))
            .unwrap_or(false)
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("pgrep")
            .args(["-f", MACOS_LEAGUE_PROCESS])
            .output()
            .map(|out| !out.stdout.is_empty())
            .unwrap_or(false)
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    false
}

#[cfg(target_os = "macos")]
fn league_is_frontmost() -> bool {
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
async fn toggle_scoreboard() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(send_scoreboard_key)
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(target_os = "windows")]
fn send_scoreboard_key() -> Result<(), String> {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http = reqwest::Client::builder()
        .timeout(HTTP_TIMEOUT)
        .build()
        .expect("failed to build http client");

    tauri::Builder::default()
        .manage(Http(http))
        .setup(|app| {
            #[cfg(desktop)]
            {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
                app.handle().plugin(tauri_plugin_process::init())?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            admin_login,
            fetch_active_games,
            check_game_status,
            set_overlay_state,
            fetch_live_game,
            launch_spectator,
            update_twitch_title,
            kill_league,
            toggle_scoreboard,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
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

    fn temp_config_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("prosbase-{}-{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_missing_config_file_loads_empty_without_a_warning() {
        let dir = temp_config_dir("config-missing");

        let (config, warning) = read_config_file(&dir.join("config.json"));

        assert_eq!(config.twitch_channel, "");
        assert_eq!(warning, None);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn an_unreadable_config_file_is_kept_aside_and_reported() {
        let dir = temp_config_dir("config-invalid");
        let path = dir.join("config.json");
        fs::write(&path, "{ not json").unwrap();

        let (config, warning) = read_config_file(&path);

        assert_eq!(config.twitch_channel, "");
        let warning = warning.expect("an unreadable config must be reported");
        assert!(warning.contains("config.invalid.json"), "{}", warning);
        assert_eq!(
            fs::read_to_string(dir.join("config.invalid.json")).unwrap(),
            "{ not json"
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn preview_cuts_inside_multibyte_text_without_panicking() {
        let body = "ğ".repeat(150);

        assert_eq!(preview(&body), "ğ".repeat(150));
        assert_eq!(preview(&"ğ".repeat(300)).chars().count(), 200);
        assert_eq!(preview(&format!("{}ğ", "a".repeat(199))).len(), 201);
    }

    #[test]
    fn every_supported_region_has_a_spectator_host() {
        for platform in [
            "euw1", "eun1", "na1", "kr", "br1", "la1", "la2", "oc1", "tr1", "ru", "jp1", "ph2",
            "sg2", "th2", "tw2", "vn2", "me1",
        ] {
            assert_eq!(
                spectator_host(platform).as_deref(),
                Some(format!("spectator.{platform}.lol.pvp.net").as_str())
            );
        }
        assert_eq!(
            spectator_host("ME1").as_deref(),
            Some("spectator.me1.lol.pvp.net")
        );
        assert_eq!(spectator_host("pbe1"), None);
    }

    #[test]
    fn login_body_sends_the_code_only_when_one_was_typed() {
        assert_eq!(
            login_body("secret", Some("123456")),
            serde_json::json!({ "password": "secret", "code": "123456" })
        );
        assert_eq!(
            login_body("secret", Some("  ")),
            serde_json::json!({ "password": "secret" })
        );
        assert_eq!(
            login_body("secret", None),
            serde_json::json!({ "password": "secret" })
        );
    }

    #[test]
    fn login_error_only_blames_the_credentials_on_401() {
        assert_eq!(
            login_error(reqwest::StatusCode::UNAUTHORIZED),
            "Invalid password or code"
        );
        assert!(login_error(reqwest::StatusCode::TOO_MANY_REQUESTS).contains("Too many"));
        assert_eq!(
            login_error(reqwest::StatusCode::BAD_GATEWAY),
            "Login failed: 502 Bad Gateway"
        );
    }

    #[test]
    fn cookie_value_matches_the_whole_cookie_name() {
        let headers = [
            "old_admin_token=stale; Path=/",
            "admin_token=abc%3D.0f; Max-Age=604800; Path=/; HttpOnly",
        ];

        assert_eq!(cookie_value(headers, "admin_token"), Some("abc%3D.0f"));
        assert_eq!(cookie_value(["other=1; Path=/"], "admin_token"), None);
    }
}
