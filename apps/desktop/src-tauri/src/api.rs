use percent_encoding::percent_decode_str;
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

// The API's cookie helper percent-encodes the value, so it is decoded whatever the token
// format; a value that does not decode to UTF-8 is not a token we issued.
fn admin_token<'a>(
    mut cookies: impl Iterator<Item = reqwest::cookie::Cookie<'a>>,
) -> Option<String> {
    let cookie = cookies.find(|cookie| cookie.name() == "admin_token")?;
    let token = percent_decode_str(cookie.value()).decode_utf8().ok()?;
    (!token.is_empty()).then(|| token.into_owned())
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

    admin_token(res.cookies()).ok_or_else(|| "Could not extract auth token".to_string())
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
        .bearer_auth(&token)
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
        .bearer_auth(&token)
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
        .bearer_auth(&token)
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

    fn response_setting(cookies: &[&str]) -> reqwest::Response {
        let mut response = tauri::http::Response::builder();
        for cookie in cookies {
            response = response.header("set-cookie", *cookie);
        }
        reqwest::Response::from(response.body("").unwrap())
    }

    #[test]
    fn admin_token_matches_the_whole_cookie_name() {
        let res = response_setting(&[
            "old_admin_token=stale; Path=/",
            "admin_token=header.payload.signature; Max-Age=604800; Path=/; HttpOnly",
        ]);
        assert_eq!(
            admin_token(res.cookies()).as_deref(),
            Some("header.payload.signature")
        );

        let res = response_setting(&["other=1; Path=/"]);
        assert_eq!(admin_token(res.cookies()), None);
    }

    #[test]
    fn admin_token_decodes_every_percent_escape() {
        let res = response_setting(&["admin_token=a%2Bb%2Fc%3D%25.d; Path=/"]);
        assert_eq!(admin_token(res.cookies()).as_deref(), Some("a+b/c=%.d"));
    }

    #[test]
    fn admin_token_refuses_an_empty_or_undecodable_value() {
        assert_eq!(
            admin_token(response_setting(&["admin_token=; Path=/"]).cookies()),
            None
        );
        assert_eq!(
            admin_token(response_setting(&["admin_token=%FF; Path=/"]).cookies()),
            None
        );
    }
}
