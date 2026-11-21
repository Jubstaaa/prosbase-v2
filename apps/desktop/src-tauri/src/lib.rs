mod api;
mod config;
#[cfg(test)]
mod contract_tests;
mod error;
mod overlay;
mod scoreboard;
mod spectator;
mod twitch;

use std::time::Duration;

const HTTP_TIMEOUT: Duration = Duration::from_secs(15);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http = reqwest::Client::builder()
        .timeout(HTTP_TIMEOUT)
        .build()
        .expect("failed to build http client");

    tauri::Builder::default()
        .manage(api::Http(http))
        .manage(config::ConfigState::default())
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
            config::get_config,
            config::save_config,
            config::logout,
            api::admin_login,
            api::fetch_active_games,
            api::check_game_status,
            api::set_overlay_state,
            api::fetch_live_game,
            spectator::launch_spectator,
            twitch::update_twitch_title,
            spectator::kill_league,
            scoreboard::toggle_scoreboard,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
