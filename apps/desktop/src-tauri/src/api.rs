use serde::{Deserialize, Serialize};
use std::time::Duration;

// Hardcoded on purpose. This used to live in config.json, and an old file left over
// from the beta pointed the app at beta.prosbase.com, which now 301s to the apex — a
// redirect that drops the auth header and the POST body, so nothing worked.
const API_URL: &str = "https://prosbase.com";

pub(crate) struct Http(pub(crate) reqwest::Client);

#[derive(Debug, Serialize, Deserialize)]
pub(crate) struct LiveGameData {
    #[serde(rename = "gameId")]
    pub game_id: Option<u64>,
    #[serde(rename = "platformId")]
    pub platform_id: Option<String>,
    pub observers: Option<Observers>,
    pub participants: Option<Vec<serde_json::Value>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub(crate) struct Observers {
    #[serde(rename = "encryptionKey")]
    pub encryption_key: String,
}

#[tauri::command]
pub(crate) async fn fetch_live_game(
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
pub(crate) async fn admin_login(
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
pub(crate) struct GameStatus {
    pub active: bool,
    #[serde(rename = "gameLength")]
    pub game_length: Option<i64>,
}

#[tauri::command]
pub(crate) async fn check_game_status(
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
pub(crate) async fn set_overlay_state(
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
pub(crate) async fn fetch_active_games(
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

#[cfg(test)]
mod tests {
    use super::*;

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
