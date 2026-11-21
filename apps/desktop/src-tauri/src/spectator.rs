use crate::error::CommandError;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

#[cfg(target_os = "macos")]
const MACOS_LEAGUE_PROCESS: &str = "LeagueofLegends";

#[cfg(target_os = "windows")]
const WINDOWS_LEAGUE_PROCESS: &str = "League of Legends.exe";

/// The game client, relative to the install's Game directory.
#[cfg(target_os = "windows")]
const GAME_EXECUTABLE: &str = WINDOWS_LEAGUE_PROCESS;
#[cfg(not(target_os = "windows"))]
const GAME_EXECUTABLE: &str = "LeagueofLegends.app/Contents/MacOS/LeagueofLegends";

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

#[cfg_attr(
    not(any(target_os = "macos", target_os = "windows", test)),
    allow(dead_code)
)]
fn find_game_dir(candidates: Vec<PathBuf>) -> Result<PathBuf, CommandError> {
    if let Some(dir) = candidates
        .iter()
        .find(|dir| dir.join(GAME_EXECUTABLE).is_file())
    {
        return Ok(dir.clone());
    }
    let looked_in: Vec<String> = candidates
        .iter()
        .map(|dir| dir.display().to_string())
        .collect();
    Err(CommandError::Platform(format!(
        "League of Legends was not found. Looked in: {}",
        looked_in.join(", ")
    )))
}

// The Riot Client registers each install for uninstalling, per user or for the machine, with
// its folder as InstallLocation. The default folders follow for an install made without it.
#[cfg(target_os = "windows")]
fn game_dir_candidates() -> Vec<PathBuf> {
    const UNINSTALL_KEY: &str =
        r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Riot Game league_of_legends.live";

    let registered = [
        windows_registry::CURRENT_USER,
        windows_registry::LOCAL_MACHINE,
    ]
    .into_iter()
    .filter_map(|root| root.open(UNINSTALL_KEY).ok())
    .filter_map(|key| key.get_string("InstallLocation").ok())
    .map(|install| PathBuf::from(install).join("Game"));
    let defaults = [
        r"C:\Riot Games\League of Legends\Game",
        r"D:\Riot Games\League of Legends\Game",
        r"C:\Program Files\Riot Games\League of Legends\Game",
        r"C:\Program Files (x86)\Riot Games\League of Legends\Game",
    ]
    .map(PathBuf::from);
    registered.chain(defaults).collect()
}

#[cfg(target_os = "macos")]
fn game_dir_candidates() -> Vec<PathBuf> {
    vec![PathBuf::from(
        "/Applications/League of Legends.app/Contents/LoL/Game",
    )]
}

/// Starts the process and waits for it on its own thread, so it does not stay behind as a
/// zombie once the game closes. Returns its process id.
fn spawn_reaped(command: &mut Command) -> std::io::Result<u32> {
    let mut child = command.spawn()?;
    let pid = child.id();
    std::thread::spawn(move || {
        // Waiting is only for reaping; how the game exited changes nothing here.
        let _ = child.wait();
    });
    Ok(pid)
}

// A console program started from the GUI app would otherwise flash a console window.
#[cfg(target_os = "windows")]
fn console_command(program: &str) -> Command {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut command = Command::new(program);
    command.creation_flags(CREATE_NO_WINDOW);
    command
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn launch(game_dir: &std::path::Path, spectator_arg: &str) -> Result<(), CommandError> {
    let executable = game_dir.join(GAME_EXECUTABLE);
    // Only -UseRads and -GameBaseDir, as on macOS where spectating works. -SkipBuild also
    // suppressed the client's own version check, which is why a two-patch-old install
    // showed a black screen instead of saying it needed an update.
    spawn_reaped(
        Command::new(&executable)
            .arg(spectator_arg)
            .arg("-UseRads")
            .arg("-GameBaseDir=..")
            .env("riot_launched", "true")
            .current_dir(game_dir),
    )
    .map(|_| ())
    // The argument carries the game's encryption key, so it stays out of the message.
    .map_err(|e| CommandError::Platform(format!("Could not start {}: {}", executable.display(), e)))
}

#[tauri::command]
pub(crate) fn launch_spectator(
    platform_id: String,
    encryption_key: String,
    game_id: u64,
) -> Result<(), CommandError> {
    let spectator_host = spectator_host(&platform_id)
        .ok_or_else(|| CommandError::Invalid(format!("Unsupported platform: {}", platform_id)))?;

    #[cfg(any(target_os = "macos", target_os = "windows"))]
    {
        let spectator_arg = format!(
            "spectator {}:8080 {} {} {}",
            spectator_host,
            encryption_key,
            game_id,
            platform_id.to_uppercase()
        );
        launch(&find_game_dir(game_dir_candidates())?, &spectator_arg)
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = (spectator_host, encryption_key, game_id);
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
        // Same as pkill: the wait below is what reports a kill that failed. The game may
        // have been started by an earlier run of the app, so there is no child handle to
        // kill it through.
        console_command("taskkill")
            .args(["/F", "/IM", WINDOWS_LEAGUE_PROCESS])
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
        console_command("tasklist")
            .args([
                "/FI",
                &format!("IMAGENAME eq {}", WINDOWS_LEAGUE_PROCESS),
                "/NH",
            ])
            .output()
            .map(|out| String::from_utf8_lossy(&out.stdout).contains(WINDOWS_LEAGUE_PROCESS))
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

    #[test]
    fn the_game_directory_is_the_first_candidate_that_holds_the_game() {
        let empty = tempfile::tempdir().unwrap();
        let installed = tempfile::tempdir().unwrap();
        let executable = installed.path().join(GAME_EXECUTABLE);
        std::fs::create_dir_all(executable.parent().unwrap()).unwrap();
        std::fs::write(&executable, "").unwrap();

        assert_eq!(
            find_game_dir(vec![
                empty.path().to_path_buf(),
                installed.path().to_path_buf()
            ]),
            Ok(installed.path().to_path_buf())
        );
    }

    #[test]
    fn a_missing_install_is_an_error_naming_every_place_looked_in() {
        let error = find_game_dir(vec![
            PathBuf::from("/nowhere/first"),
            PathBuf::from("/nowhere/second"),
        ])
        .unwrap_err();

        let CommandError::Platform(message) = error else {
            panic!("expected a platform error, got {:?}", error);
        };
        assert!(message.starts_with("League of Legends was not found"));
        assert!(message.contains("/nowhere/first"), "{}", message);
        assert!(message.contains("/nowhere/second"), "{}", message);
    }

    #[cfg(unix)]
    #[test]
    fn a_launched_process_is_reaped_once_it_exits() {
        let pid = spawn_reaped(&mut Command::new("true")).unwrap();

        // A child nobody waits for stays in the process table as a zombie.
        for _ in 0..100 {
            let listed = Command::new("ps")
                .args(["-o", "stat=", "-p", &pid.to_string()])
                .output()
                .unwrap();
            if listed.stdout.is_empty() {
                return;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        panic!("process {} was never reaped", pid);
    }
}
