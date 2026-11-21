//! The front end parses every command result with a zod schema and sends typed arguments,
//! both in `src/tauri/commands.ts`. These tests and `src/tauri/contract.test.ts` meet in the
//! JSON fixtures under `src/tauri/fixtures/`: this side writes the results and must read the
//! arguments back unchanged, the front end writes the arguments and must parse the results.
//! A change to either side that the other does not follow fails one of the two suites.
//!
//! After a deliberate change, rerun with `UPDATE_CONTRACT_FIXTURES=1` on the side that
//! changed, then run the other side's tests.

use crate::api::{GameStatus, LiveGameData, LiveParticipant, LivePlayer, Observers};
use crate::config::{LoadedConfig, Settings};
use crate::error::CommandError;
use crate::overlay::{ActiveGame, OverlayState, ProPlayer};
use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::Value;
use std::path::PathBuf;

fn fixture_path(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../src/tauri/fixtures")
        .join(name)
}

fn read_fixture(name: &str) -> Value {
    let path = fixture_path(name);
    let text = std::fs::read_to_string(&path)
        .unwrap_or_else(|e| panic!("{} could not be read: {}", path.display(), e));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("{} is not JSON: {}", name, e))
}

/// A result type: what this side serialises must be what the fixture holds.
fn assert_writes_fixture<T: Serialize>(name: &str, samples: &T) {
    let actual = serde_json::to_value(samples).unwrap();
    if std::env::var_os("UPDATE_CONTRACT_FIXTURES").is_some() {
        let text = serde_json::to_string_pretty(&actual).unwrap() + "\n";
        std::fs::write(fixture_path(name), text).unwrap();
        return;
    }
    assert_eq!(
        actual,
        read_fixture(name),
        "{} changed: rerun with UPDATE_CONTRACT_FIXTURES=1, then make the front end parse it",
        name
    );
}

/// An argument type: the fixture the front end wrote must deserialise and serialise back
/// unchanged, so no field it sends is dropped or renamed on the way.
fn assert_reads_fixture<T: Serialize + DeserializeOwned>(name: &str) {
    let expected = read_fixture(name);
    let parsed: T = serde_json::from_value(expected.clone())
        .unwrap_or_else(|e| panic!("{} does not deserialise: {}", name, e));
    assert_eq!(serde_json::to_value(parsed).unwrap(), expected, "{}", name);
}

fn pro_player(name: &str) -> ProPlayer {
    ProPlayer {
        roster_name: Some(name.to_string()),
        slug: name.to_lowercase(),
        role: Some("mid".to_string()),
        photo: Some(format!(
            "https://cdn.prosbase.com/{}.png",
            name.to_lowercase()
        )),
        nationalities: vec!["KR".to_string()],
        champion_id: 103,
        team_id: Some(100),
        game_name: format!("{}Riot", name),
        tag_line: "KR1".to_string(),
        rank: Some("CHALLENGER".to_string()),
        league_points: Some(1432),
    }
}

#[test]
fn get_config_result() {
    assert_writes_fixture(
        "get-config.json",
        &LoadedConfig {
            settings: Settings {
                twitch_channel: "jubstaaa".to_string(),
                twitch_oauth: "oauth:abc".to_string(),
                twitch_client_id: "client".to_string(),
            },
            authenticated: true,
            warnings: vec![
                "Could not read the Twitch OAuth token from the credential store: denied"
                    .to_string(),
            ],
        },
    );
}

#[test]
fn check_game_status_results() {
    assert_writes_fixture(
        "check-game-status.json",
        &[
            GameStatus {
                active: true,
                game_length: Some(900),
            },
            GameStatus {
                active: false,
                game_length: None,
            },
        ],
    );
}

#[test]
fn fetch_live_game_results() {
    assert_writes_fixture(
        "fetch-live-game.json",
        &[
            Some(LiveGameData {
                game_id: Some(7_412_345_678),
                platform_id: Some("KR".to_string()),
                observers: Some(Observers {
                    encryption_key: "c2VjcmV0".to_string(),
                }),
                participants: Some(vec![
                    LiveParticipant {
                        player: Some(LivePlayer {
                            roster_name: Some("Faker".to_string()),
                            slug: "faker".to_string(),
                        }),
                    },
                    LiveParticipant {
                        player: Some(LivePlayer {
                            roster_name: None,
                            slug: "unknown-pro".to_string(),
                        }),
                    },
                    LiveParticipant { player: None },
                ]),
            }),
            Some(LiveGameData {
                game_id: None,
                platform_id: None,
                observers: None,
                participants: None,
            }),
            None,
        ],
    );
}

#[test]
fn fetch_active_games_result() {
    let minimal = ProPlayer {
        roster_name: None,
        role: None,
        photo: None,
        team_id: None,
        rank: None,
        league_points: None,
        ..pro_player("Zeus")
    };
    assert_writes_fixture(
        "fetch-active-games.json",
        &[
            ActiveGame {
                game_id: 7_412_345_678,
                platform_id: "KR".to_string(),
                game_length: 612,
                game_start_time: Some(1_763_700_000_000),
                region: "kr".to_string(),
                pro_players: vec![pro_player("Faker"), minimal],
            },
            ActiveGame {
                game_id: 7_000_000_001,
                platform_id: "EUW1".to_string(),
                game_length: 300,
                game_start_time: None,
                region: "euw".to_string(),
                pro_players: vec![],
            },
        ],
    );
}

#[test]
fn command_errors() {
    assert_writes_fixture(
        "command-errors.json",
        &[
            CommandError::Unauthorized("Not logged in".to_string()),
            CommandError::Http {
                status: 502,
                message: "API error: 502".to_string(),
            },
            CommandError::Network("timed out".to_string()),
            CommandError::Invalid("Unsupported platform: pbe1".to_string()),
            CommandError::Platform("League of Legends was not found".to_string()),
        ],
    );
}

#[test]
fn save_config_argument() {
    assert_reads_fixture::<Settings>("save-config-settings.json");
}

#[test]
fn set_overlay_state_argument() {
    assert_reads_fixture::<Vec<OverlayState>>("set-overlay-state.json");
}
