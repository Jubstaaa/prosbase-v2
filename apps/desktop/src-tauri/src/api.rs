use crate::config::{self, ConfigState};
use crate::error::CommandError;
use crate::overlay::{ActiveGame, OverlayState};
use percent_encoding::percent_decode_str;
use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use std::time::Duration;

// Hardcoded on purpose. This used to live in config.json, and an old file left over
// from the beta pointed the app at beta.prosbase.com, which now 301s to the apex — a
// redirect that drops the auth header and the POST body, so nothing worked.
const API_URL: &str = "https://prosbase.com";

pub(crate) struct Http(pub(crate) reqwest::Client);

// Commands take their arguments as one struct, so the names the front end sends are these
// fields and contract_tests can check them; Tauri matches loose parameters by name only.

/// A player's Riot ID and region: what fetch_live_game and check_game_status look up.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GameTarget {
    pub region: String,
    pub game_name: String,
    pub tag_line: String,
}

impl GameTarget {
    fn query(&self) -> [(&str, &str); 3] {
        [
            ("region", &self.region),
            ("gameName", &self.game_name),
            ("tagLine", &self.tag_line),
        ]
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub(crate) struct LoginRequest {
    pub password: String,
    pub code: Option<String>,
}

// Only the fields the front end reads; /api/live/check sends many more per participant.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LiveGameData {
    pub game_id: Option<u64>,
    pub platform_id: Option<String>,
    pub observers: Option<Observers>,
    pub participants: Option<Vec<LiveParticipant>>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Observers {
    pub encryption_key: String,
}

/// A player in the game; `player` is set only for a known pro.
#[derive(Debug, Serialize, Deserialize)]
pub(crate) struct LiveParticipant {
    pub player: Option<LivePlayer>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LivePlayer {
    pub roster_name: Option<String>,
    pub slug: String,
}

// Each command reads its response through one of these, so the status-to-error mapping can
// be tested without a server.
fn ensure_success(
    res: reqwest::Response,
    message: impl FnOnce(StatusCode) -> String,
) -> Result<reqwest::Response, CommandError> {
    let status = res.status();
    if status.is_success() {
        Ok(res)
    } else {
        Err(CommandError::from_status(status, message(status)))
    }
}

// The API answers 404 for a Riot ID it cannot find and null for a player who is not in a
// game. Any other failure must reach the caller as one: read as "no game", a rate limit or
// an outage would make a live game look over.
async fn read_live_game(res: reqwest::Response) -> Result<Option<LiveGameData>, CommandError> {
    if res.status() == StatusCode::NOT_FOUND {
        return Ok(None);
    }
    let res = ensure_success(res, |status| format!("Live game check failed: {}", status))?;
    Ok(res.json().await?)
}

#[tauri::command]
pub(crate) async fn fetch_live_game(
    http: tauri::State<'_, Http>,
    request: GameTarget,
) -> Result<Option<LiveGameData>, CommandError> {
    let res = http
        .0
        .get(format!("{}/api/live/check", API_URL))
        .query(&request.query())
        .send()
        .await?;
    read_live_game(res).await
}

fn login_error(status: StatusCode) -> String {
    match status {
        StatusCode::UNAUTHORIZED => "Invalid password or code".to_string(),
        StatusCode::TOO_MANY_REQUESTS => "Too many login attempts. Try again later.".to_string(),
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

fn read_login(res: reqwest::Response) -> Result<String, CommandError> {
    let res = ensure_success(res, login_error)?;
    admin_token(res.cookies())
        .ok_or_else(|| CommandError::Invalid("Could not extract auth token".to_string()))
}

/// Logs in and keeps the token on this side; the front end only learns that it worked, and
/// any credential store warnings.
#[tauri::command]
pub(crate) async fn admin_login(
    app: tauri::AppHandle,
    http: tauri::State<'_, Http>,
    request: LoginRequest,
) -> Result<Vec<String>, CommandError> {
    let res = http
        .0
        .post(format!("{}/api/admin/login", API_URL))
        .json(&login_body(&request.password, request.code.as_deref()))
        .send()
        .await?;
    let token = read_login(res)?;
    config::store_admin_token(app, token).await
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GameStatus {
    pub active: bool,
    pub game_length: Option<i64>,
}

async fn read_game_status(res: reqwest::Response) -> Result<GameStatus, CommandError> {
    let res = ensure_success(res, |status| {
        format!("Game status check failed: {}", status)
    })?;
    Ok(res.json().await?)
}

#[tauri::command]
pub(crate) async fn check_game_status(
    http: tauri::State<'_, Http>,
    config: tauri::State<'_, ConfigState>,
    request: GameTarget,
) -> Result<GameStatus, CommandError> {
    let res = http
        .0
        .get(format!("{}/api/live/status", API_URL))
        .query(&request.query())
        .bearer_auth(config.admin_token()?)
        .send()
        .await?;
    read_game_status(res).await
}

fn read_overlay_update(res: reqwest::Response) -> Result<(), CommandError> {
    ensure_success(res, |status| {
        format!("Overlay state update failed: {}", status)
    })?;
    Ok(())
}

#[tauri::command]
pub(crate) async fn set_overlay_state(
    http: tauri::State<'_, Http>,
    config: tauri::State<'_, ConfigState>,
    state: OverlayState,
) -> Result<(), CommandError> {
    let res = http
        .0
        .post(format!("{}/api/overlay/state", API_URL))
        .bearer_auth(config.admin_token()?)
        .json(&state)
        .send()
        .await?;
    read_overlay_update(res)
}

async fn read_active_games(res: reqwest::Response) -> Result<Vec<ActiveGame>, CommandError> {
    let res = ensure_success(res, |status| format!("API error: {}", status.as_u16()))?;
    Ok(res.json().await?)
}

#[tauri::command]
pub(crate) async fn fetch_active_games(
    http: tauri::State<'_, Http>,
    config: tauri::State<'_, ConfigState>,
) -> Result<Vec<ActiveGame>, CommandError> {
    let res = http
        .0
        .get(format!("{}/api/live/active", API_URL))
        .timeout(Duration::from_secs(30))
        .bearer_auth(config.admin_token()?)
        .send()
        .await?;
    read_active_games(res).await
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

    fn response(status: u16, body: &'static str) -> reqwest::Response {
        reqwest::Response::from(
            tauri::http::Response::builder()
                .status(status)
                .body(body)
                .unwrap(),
        )
    }

    fn http_error(status: u16, message: &str) -> CommandError {
        CommandError::Http {
            status,
            message: message.to_string(),
        }
    }

    fn unauthorized(message: &str) -> CommandError {
        CommandError::Unauthorized(message.to_string())
    }

    #[test]
    fn a_rejected_login_keeps_its_own_messages() {
        assert_eq!(
            read_login(response(401, "")),
            Err(unauthorized("Invalid password or code"))
        );
        assert_eq!(
            read_login(response(429, "")),
            Err(http_error(429, "Too many login attempts. Try again later."))
        );
        assert_eq!(
            read_login(response(502, "")),
            Err(http_error(502, "Login failed: 502 Bad Gateway"))
        );
    }

    #[test]
    fn a_login_without_the_token_cookie_is_invalid() {
        assert_eq!(
            read_login(response(200, "")),
            Err(CommandError::Invalid(
                "Could not extract auth token".to_string()
            ))
        );
        assert_eq!(
            read_login(response_setting(&["admin_token=abc; Path=/"])),
            Ok("abc".to_string())
        );
    }

    #[test]
    fn only_a_404_or_a_null_body_means_there_is_no_live_game() {
        let read = |res| tauri::async_runtime::block_on(read_live_game(res));

        assert_eq!(
            read(response(404, "{}")).map(|game| game.is_none()),
            Ok(true)
        );
        assert_eq!(
            read(response(200, "null")).map(|game| game.is_none()),
            Ok(true)
        );
        assert_eq!(
            read(response(200, r#"{"gameId":42,"platformId":"EUW1"}"#))
                .map(|game| game.and_then(|game| game.game_id)),
            Ok(Some(42))
        );
    }

    #[test]
    fn a_failed_live_game_check_is_an_error_and_not_a_missing_game() {
        let read = |res| tauri::async_runtime::block_on(read_live_game(res));

        assert_eq!(
            read(response(429, "")).unwrap_err(),
            http_error(429, "Live game check failed: 429 Too Many Requests")
        );
        assert_eq!(
            read(response(500, "")).unwrap_err(),
            http_error(500, "Live game check failed: 500 Internal Server Error")
        );
    }

    #[test]
    fn a_failed_game_status_check_carries_its_status() {
        let read = |res| tauri::async_runtime::block_on(read_game_status(res));

        assert_eq!(
            read(response(401, "")).unwrap_err(),
            unauthorized("Game status check failed: 401 Unauthorized")
        );
        assert_eq!(
            read(response(502, "")).unwrap_err(),
            http_error(502, "Game status check failed: 502 Bad Gateway")
        );
        assert_eq!(
            read(response(200, r#"{"active":true,"gameLength":900}"#))
                .map(|status| (status.active, status.game_length)),
            Ok((true, Some(900)))
        );
    }

    #[test]
    fn a_body_that_does_not_decode_is_invalid() {
        let read = |res| tauri::async_runtime::block_on(read_game_status(res));

        assert!(matches!(
            read(response(200, "<html>")).unwrap_err(),
            CommandError::Invalid(_)
        ));
        assert!(matches!(
            tauri::async_runtime::block_on(read_live_game(response(200, r#"{"gameId":"x"}"#)))
                .unwrap_err(),
            CommandError::Invalid(_)
        ));
    }

    #[test]
    fn a_failed_overlay_update_carries_its_status() {
        assert_eq!(
            read_overlay_update(response(401, "")),
            Err(unauthorized(
                "Overlay state update failed: 401 Unauthorized"
            ))
        );
        assert_eq!(
            read_overlay_update(response(503, "")),
            Err(http_error(
                503,
                "Overlay state update failed: 503 Service Unavailable"
            ))
        );
        assert_eq!(read_overlay_update(response(204, "")), Ok(()));
    }

    #[test]
    fn a_failed_active_games_fetch_carries_its_status() {
        let read = |res| tauri::async_runtime::block_on(read_active_games(res));

        assert_eq!(
            read(response(401, "")).unwrap_err(),
            unauthorized("API error: 401")
        );
        assert_eq!(
            read(response(502, "")).unwrap_err(),
            http_error(502, "API error: 502")
        );
        assert_eq!(read(response(200, "[]")).map(|games| games.len()), Ok(0));
    }

    // Shaped like what the API's active-games service sends, extra fields and nulls included.
    const RECORDED_ACTIVE_GAMES: &str = r#"[{
        "gameId": 7412345678, "platformId": "KR", "encryptionKey": "c2VjcmV0",
        "gameStartTime": 1763700000000, "gameLength": 612, "region": "kr",
        "proPlayers": [{
            "rosterName": "Faker", "slug": "faker", "role": null, "photo": null,
            "nationalities": [], "championId": 103, "teamId": 100,
            "gameName": "Hide on bush", "tagLine": "KR1", "rank": null, "leaguePoints": null
        }]
    }]"#;

    // Shaped like /api/live/check: Riot's spectator game with the known players joined in.
    const RECORDED_LIVE_GAME: &str = r#"{
        "gameId": 7412345678, "mapId": 11, "gameMode": "CLASSIC", "gameType": "MATCHED",
        "gameQueueConfigId": 420, "platformId": "KR", "gameStartTime": 1763700000000,
        "gameLength": 612, "bannedChampions": [],
        "observers": { "encryptionKey": "c2VjcmV0" },
        "participants": [
            {
                "puuid": "abc", "teamId": 100, "championId": 103, "riotId": "Hide on bush#KR1",
                "summoner": { "id": "abc", "gameName": "Hide on bush", "rank": null },
                "player": { "id": 1, "rosterName": null, "slug": "faker", "photo": null,
                            "role": "mid", "nationalities": [{ "code": "KR" }] }
            },
            { "puuid": "def", "teamId": 200, "championId": 1, "summoner": null, "player": null }
        ]
    }"#;

    #[test]
    fn a_recorded_active_games_response_reads_with_its_extra_fields_and_nulls() {
        let games: Vec<ActiveGame> = serde_json::from_str(RECORDED_ACTIVE_GAMES).unwrap();

        let player = &games[0].pro_players[0];
        assert_eq!(player.roster_name.as_deref(), Some("Faker"));
        assert_eq!(player.role, None);
        assert_eq!(player.league_points, None);
        assert_eq!(games[0].game_start_time, Some(1_763_700_000_000));
    }

    #[test]
    fn a_recorded_live_game_response_reads_with_its_extra_fields_and_nulls() {
        let game: LiveGameData = serde_json::from_str(RECORDED_LIVE_GAME).unwrap();

        let participants = game.participants.unwrap();
        let known = participants[0].player.as_ref().unwrap();
        assert_eq!(known.roster_name, None);
        assert_eq!(known.slug, "faker");
        assert!(participants[1].player.is_none());
        assert_eq!(game.observers.unwrap().encryption_key, "c2VjcmV0");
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
