use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;
use tauri::Manager;

// Hardcoded on purpose. This used to live in config.json, and an old file left over
// from the beta pointed the app at beta.prosbase.com, which now 301s to the apex — a
// redirect that drops the auth header and the POST body, so nothing worked.
const API_URL: &str = "https://prosbase.com";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AppConfig {
    pub twitch_channel: String,
    pub twitch_oauth: String,
    pub twitch_client_id: String,
    #[serde(default)]
    pub auth_token: String,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            twitch_channel: String::new(),
            twitch_oauth: String::new(),
            twitch_client_id: String::new(),
            auth_token: String::new(),
        }
    }
}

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

fn config_path(app: &tauri::AppHandle) -> PathBuf {
    let dir = app.path().app_data_dir().expect("no app data dir");
    fs::create_dir_all(&dir).ok();
    dir.join("config.json")
}

#[tauri::command]
fn get_config(app: tauri::AppHandle) -> AppConfig {
    let path = config_path(&app);
    if path.exists() {
        let data = fs::read_to_string(&path).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or_default()
    } else {
        AppConfig::default()
    }
}

#[tauri::command]
fn save_config(app: tauri::AppHandle, config: AppConfig) -> Result<(), String> {
    let path = config_path(&app);
    let data = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&path, data).map_err(|e| e.to_string())?;
    Ok(())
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
    region: String,
    game_name: String,
    tag_line: String,
) -> Result<Option<LiveGameData>, String> {
    let url = format!(
        "{}/api/live/check?region={}&gameName={}&tagLine={}",
        API_URL, region, game_name, tag_line
    );
    let res = reqwest::get(&url).await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Ok(None);
    }
    let game: LiveGameData = res.json().await.map_err(|e| e.to_string())?;
    Ok(Some(game))
}

#[tauri::command]
async fn update_twitch_title(
    client_id: String,
    oauth_token: String,
    channel: String,
    title: String,
) -> Result<(), String> {
    let client = reqwest::Client::new();

    let token = oauth_token.strip_prefix("oauth:").unwrap_or(&oauth_token);

    let clean_channel = channel.trim_start_matches('#').to_lowercase();

    let user_res = client
        .get(format!("https://api.twitch.tv/helix/users?login={}", clean_channel))
        .header("Client-ID", &client_id)
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let user_body = user_res.text().await.map_err(|e| e.to_string())?;
    let user_data: serde_json::Value = serde_json::from_str(&user_body)
        .map_err(|e| format!("Failed to parse user response: {} body: {}", e, &user_body[..200.min(user_body.len())]))?;
    let broadcaster_id = user_data["data"][0]["id"]
        .as_str()
        .ok_or(format!("Could not get broadcaster ID from: {}", &user_body[..200.min(user_body.len())]))?
        .to_string();

    let res = client
        .patch(format!("https://api.twitch.tv/helix/channels?broadcaster_id={}", broadcaster_id))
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

#[tauri::command]
fn launch_spectator(
    platform_id: String,
    encryption_key: String,
    game_id: u64,
) -> Result<String, String> {
    let spectator_host = match platform_id.to_lowercase().as_str() {
        "euw1" => "spectator.euw1.lol.pvp.net",
        "eun1" => "spectator.eun1.lol.pvp.net",
        "na1" => "spectator.na1.lol.pvp.net",
        "kr" => "spectator.kr.lol.pvp.net",
        "br1" => "spectator.br1.lol.pvp.net",
        "la1" => "spectator.la1.lol.pvp.net",
        "la2" => "spectator.la2.lol.pvp.net",
        "oc1" => "spectator.oc1.lol.pvp.net",
        "tr1" => "spectator.tr1.lol.pvp.net",
        "ru" => "spectator.ru.lol.pvp.net",
        "jp1" => "spectator.jp1.lol.pvp.net",
        "ph2" => "spectator.ph2.lol.pvp.net",
        "sg2" => "spectator.sg2.lol.pvp.net",
        "th2" => "spectator.th2.lol.pvp.net",
        "tw2" => "spectator.tw2.lol.pvp.net",
        "vn2" => "spectator.vn2.lol.pvp.net",
        _ => "spectator.euw1.lol.pvp.net",
    };

    let spectator_arg = format!(
        "spectator {}:8080 {} {} {}",
        spectator_host, encryption_key, game_id, platform_id.to_uppercase()
    );

    // macOS: run from Game directory with riot_launched env, UseRads and GameBaseDir
    #[cfg(target_os = "macos")]
    {
        let game_dir = std::path::PathBuf::from("/Applications/League of Legends.app/Contents/LoL/Game");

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
            Ok(_) => Ok(format!("Launched: exe={} dir={} arg={}", exe_path, game_dir, spectator_arg)),
            Err(e) => Err(format!("Failed: exe={} dir={} err={}", exe_path, game_dir, e)),
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        Err("Unsupported OS".to_string())
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LoginResponse {
    pub success: Option<bool>,
    pub error: Option<String>,
}

#[tauri::command]
async fn admin_login(password: String) -> Result<String, String> {
    let client = reqwest::Client::new();
    let res = client
        .post(format!("{}/api/admin/login", API_URL))
        .json(&serde_json::json!({ "password": password }))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err("Invalid password".to_string());
    }

    let cookies = res
        .headers()
        .get_all("set-cookie")
        .iter()
        .filter_map(|v| v.to_str().ok())
        .collect::<Vec<_>>()
        .join("; ");

    let token = cookies
        .split("admin_token=")
        .nth(1)
        .and_then(|s| s.split(';').next())
        .map(|s| s.replace("%3D", "=").replace("%2B", "+").replace("%2F", "/"))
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
    token: String,
    region: String,
    game_name: String,
    tag_line: String,
) -> Result<GameStatus, String> {
    let client = reqwest::Client::new();
    let url = format!(
        "{}/api/live/status?region={}&gameName={}&tagLine={}",
        API_URL, region, game_name, tag_line
    );
    let res = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Ok(GameStatus { active: false, game_length: None });
    }

    res.json().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_overlay_state(token: String, state: serde_json::Value) -> Result<(), String> {
    let client = reqwest::Client::new();
    let res = client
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
async fn fetch_active_games(token: String) -> Result<Vec<serde_json::Value>, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    let res = client
        .get(format!("{}/api/live/active", API_URL))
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
fn kill_league() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        Command::new("pkill")
            .args(["-f", "LeagueOfLegends"])
            .output()
            .ok();
    }

    #[cfg(target_os = "windows")]
    {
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
        return Command::new("cmd")
            .args(["/C", "tasklist", "/FI", "IMAGENAME eq League of Legends.exe", "/NH"])
            .output()
            .map(|out| String::from_utf8_lossy(&out.stdout).contains("League of Legends.exe"))
            .unwrap_or(false);
    }

    #[cfg(target_os = "macos")]
    {
        return Command::new("pgrep")
            .args(["-f", "LeagueOfLegends"])
            .output()
            .map(|out| !out.stdout.is_empty())
            .unwrap_or(false);
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    false
}

// Sends the "X" key to the League spectator client to cycle the scoreboard
// between item view and gold view.
#[tauri::command]
fn toggle_scoreboard() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use windows::core::w;
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
            KEYEVENTF_KEYUP, KEYEVENTF_SCANCODE, VIRTUAL_KEY,
        };
        use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, SetForegroundWindow};

        // Set-1 scan code for the "X" key. Games read raw/DirectInput and ignore
        // virtual-key-only SendInput events, so we must send the hardware scan code.
        const SCANCODE_X: u16 = 0x2D;

        unsafe {
            if let Ok(hwnd) = FindWindowW(w!("RiotWindowClass"), None) {
                if !hwnd.is_invalid() {
                    let _ = SetForegroundWindow(hwnd);
                    std::thread::sleep(std::time::Duration::from_millis(100));
                }
            }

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

            SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }

        Ok(())
    }

    #[cfg(target_os = "macos")]
    {
        use core_graphics::event::{CGEvent, CGEventTapLocation};
        use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};

        const KVK_ANSI_X: u16 = 0x07;

        let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
            .map_err(|_| "Failed to create event source".to_string())?;

        let down = CGEvent::new_keyboard_event(source.clone(), KVK_ANSI_X, true)
            .map_err(|_| "Failed to create key-down event".to_string())?;
        let up = CGEvent::new_keyboard_event(source, KVK_ANSI_X, false)
            .map_err(|_| "Failed to create key-up event".to_string())?;

        down.post(CGEventTapLocation::HID);
        up.post(CGEventTapLocation::HID);

        Ok(())
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        Err("Unsupported OS".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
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
