use crate::api::Http;

// Cut by characters: a byte offset can land inside a multi-byte character, and slicing
// there panics.
fn preview(body: &str) -> String {
    body.chars().take(200).collect()
}

#[tauri::command]
pub(crate) async fn update_twitch_title(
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
}
