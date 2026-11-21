use crate::api::Http;
use crate::config::ConfigState;
use crate::error::CommandError;
use serde::{Deserialize, Serialize};

// Cut by characters: a byte offset can land inside a multi-byte character, and slicing
// there panics.
fn preview(body: &str) -> String {
    body.chars().take(200).collect()
}

// Only the fields the command reads; Helix sends many more.
#[derive(Deserialize)]
struct HelixUsers {
    data: Vec<HelixUser>,
}

#[derive(Deserialize)]
struct HelixUser {
    id: String,
}

#[derive(Serialize)]
struct ChannelUpdate<'a> {
    title: &'a str,
}

fn broadcaster_id(user_body: &str) -> Result<String, CommandError> {
    let users: HelixUsers = serde_json::from_str(user_body).map_err(|e| {
        CommandError::Invalid(format!(
            "Failed to parse user response: {} body: {}",
            e,
            preview(user_body)
        ))
    })?;
    users
        .data
        .into_iter()
        .next()
        .map(|user| user.id)
        .ok_or_else(|| {
            CommandError::Invalid(format!(
                "Could not get broadcaster ID from: {}",
                preview(user_body)
            ))
        })
}

/// What update_twitch_title takes, as one struct so contract_tests can check the names. The
/// OAuth token is read from the backend's own config.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TitleRequest {
    pub client_id: String,
    pub channel: String,
    pub title: String,
}

#[tauri::command]
pub(crate) async fn update_twitch_title(
    http: tauri::State<'_, Http>,
    config: tauri::State<'_, ConfigState>,
    request: TitleRequest,
) -> Result<(), CommandError> {
    let TitleRequest {
        client_id,
        channel,
        title,
    } = request;
    let client = &http.0;
    let oauth_token = config.twitch_oauth()?;

    let token = oauth_token.strip_prefix("oauth:").unwrap_or(&oauth_token);

    let clean_channel = channel.trim_start_matches('#').to_lowercase();

    let user_res = client
        .get("https://api.twitch.tv/helix/users")
        .query(&[("login", &clean_channel)])
        .header("Client-ID", &client_id)
        .bearer_auth(token)
        .send()
        .await?;

    let user_status = user_res.status();
    let user_body = user_res.text().await?;
    if !user_status.is_success() {
        return Err(CommandError::from_status(
            user_status,
            format!(
                "Twitch user lookup failed: {} {}",
                user_status,
                preview(&user_body)
            ),
        ));
    }
    let broadcaster_id = broadcaster_id(&user_body)?;

    let res = client
        .patch("https://api.twitch.tv/helix/channels")
        .query(&[("broadcaster_id", &broadcaster_id)])
        .header("Client-ID", &client_id)
        .bearer_auth(token)
        .json(&ChannelUpdate { title: &title })
        .send()
        .await?;

    let status = res.status();
    if !status.is_success() {
        let body = res.text().await.unwrap_or_default();
        return Err(CommandError::from_status(
            status,
            format!("Title update failed: {}", preview(&body)),
        ));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preview_cuts_inside_multibyte_text_without_panicking() {
        let body = "ğ".repeat(150);

        assert_eq!(preview(&body), "ğ".repeat(150));
        assert_eq!(preview(&"ğ".repeat(300)).chars().count(), 200);
        assert_eq!(preview(&format!("{}ğ", "a".repeat(199))).len(), 201);
    }

    #[test]
    fn broadcaster_id_is_the_first_user_helix_returns() {
        let body =
            r#"{"data":[{"id":"141981764","login":"twitchdev","display_name":"TwitchDev"}]}"#;

        assert_eq!(broadcaster_id(body), Ok("141981764".to_string()));
    }

    #[test]
    fn an_unknown_channel_has_no_broadcaster_id() {
        let error = broadcaster_id(r#"{"data":[]}"#).unwrap_err();

        assert_eq!(
            error,
            CommandError::Invalid(r#"Could not get broadcaster ID from: {"data":[]}"#.to_string())
        );
    }

    #[test]
    fn a_response_without_users_is_reported_with_its_body() {
        let error = broadcaster_id("<html>maintenance</html>").unwrap_err();

        assert!(matches!(&error, CommandError::Invalid(_)));
        assert!(error
            .to_string()
            .starts_with("Failed to parse user response"));
        assert!(error
            .to_string()
            .ends_with("body: <html>maintenance</html>"));
    }
}
