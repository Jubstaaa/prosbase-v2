use crate::error::CommandError;
use std::process::Command;
use std::time::Duration;

#[cfg(target_os = "macos")]
const MACOS_LEAGUE_PROCESS: &str = "LeagueofLegends";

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

#[tauri::command]
pub(crate) fn launch_spectator(
    platform_id: String,
    encryption_key: String,
    game_id: u64,
) -> Result<String, CommandError> {
    let spectator_host = spectator_host(&platform_id)
        .ok_or_else(|| CommandError::Invalid(format!("Unsupported platform: {}", platform_id)))?;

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
            Err(e) => Err(CommandError::Platform(format!(
                "Failed to launch LoL: {}",
                e
            ))),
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
            Err(e) => Err(CommandError::Platform(format!(
                "Failed: exe={} dir={} err={}",
                exe_path, game_dir, e
            ))),
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        Err(CommandError::Platform("Unsupported OS".to_string()))
    }
}

#[tauri::command]
pub(crate) async fn kill_league() -> Result<(), CommandError> {
    tauri::async_runtime::spawn_blocking(kill_league_and_wait)
        .await
        .map_err(|e| CommandError::Platform(e.to_string()))?
}

fn kill_league_and_wait() -> Result<(), CommandError> {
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

    Err(CommandError::Platform(
        "League of Legends is still running after 10s".to_string(),
    ))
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

#[cfg(test)]
mod tests {
    use super::*;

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
}
