//! The active games and overlay state, as `packages/shared/src/overlay.ts` defines them.
//! The API validates the overlay state with its own schema; these types only have to keep
//! what the front end sends, which `contract_tests` checks against the front end's fixtures.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProPlayer {
    pub roster_name: Option<String>,
    pub slug: String,
    pub role: Option<String>,
    pub photo: Option<String>,
    pub nationalities: Vec<String>,
    pub champion_id: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub team_id: Option<i64>,
    pub game_name: String,
    pub tag_line: String,
    pub rank: Option<String>,
    pub league_points: Option<i64>,
}

/// A game from `/api/live/active`, which always sets the region.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ActiveGame {
    pub game_id: u64,
    pub platform_id: String,
    pub game_length: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub game_start_time: Option<i64>,
    pub region: String,
    pub pro_players: Vec<ProPlayer>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum PollStatus {
    Idle,
    Active,
    Ended,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PollOption {
    pub index: i64,
    pub label: String,
    pub players: Vec<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub player_slugs: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub region: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub game_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tag_line: Option<String>,
    pub votes: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Poll {
    pub status: PollStatus,
    pub options: Vec<PollOption>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub winner: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub time_left: Option<i64>,
    pub total_votes: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "lowercase")]
pub(crate) enum OverlayState {
    Idle,
    Poll {
        poll: Poll,
        #[serde(
            rename = "activeGames",
            default,
            skip_serializing_if = "Option::is_none"
        )]
        active_games: Option<Vec<ActiveGame>>,
    },
    Spectating {
        region: String,
        #[serde(rename = "gameName")]
        game_name: String,
        #[serde(rename = "tagLine")]
        tag_line: String,
    },
}
