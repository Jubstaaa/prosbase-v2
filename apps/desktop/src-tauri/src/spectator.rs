use crate::error::CommandError;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

/// Emitted with a message when the game the app launched exits with an error soon after
/// starting, which the launch command itself cannot see.
pub(crate) const SPECTATOR_EXITED_EVENT: &str = "spectator-exited";

// Long enough to cover a client that refuses an outdated install or a spectator feed that
// is not available yet, short enough not to report a stream PC user closing the game.
#[cfg(any(target_os = "macos", target_os = "windows"))]
const EARLY_EXIT_WINDOW: Duration = Duration::from_secs(60);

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

/// Where to look for the game, and the places that could not be checked.
#[derive(Default)]
struct GameSearch {
    candidates: Vec<PathBuf>,
    problems: Vec<String>,
}

#[cfg_attr(
    not(any(target_os = "macos", target_os = "windows", test)),
    allow(dead_code)
)]
fn find_game_dir(search: GameSearch) -> Result<PathBuf, CommandError> {
    if let Some(dir) = search
        .candidates
        .iter()
        .find(|dir| dir.join(GAME_EXECUTABLE).is_file())
    {
        return Ok(dir.clone());
    }
    let looked_in: Vec<String> = search
        .candidates
        .iter()
        .map(|dir| dir.display().to_string())
        .collect();
    let mut message = format!(
        "League of Legends was not found. Looked in: {}",
        looked_in.join(", ")
    );
    if !search.problems.is_empty() {
        message.push_str(&format!(
            ". Could not check: {}",
            search.problems.join("; ")
        ));
    }
    Err(CommandError::Platform(message))
}

// The Riot Client registers each install for uninstalling, per user or for the machine, with
// its folder as InstallLocation. The default folders follow for an install made without it.
#[cfg(target_os = "windows")]
fn game_search() -> GameSearch {
    const UNINSTALL_KEY: &str =
        r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Riot Game league_of_legends.live";
    // HRESULT_FROM_WIN32(ERROR_FILE_NOT_FOUND): no install registered there, the usual case.
    const NOT_FOUND: i32 = 0x8007_0002_u32 as i32;

    let mut search = GameSearch::default();
    for (name, root) in [
        ("HKCU", windows_registry::CURRENT_USER),
        ("HKLM", windows_registry::LOCAL_MACHINE),
    ] {
        match root
            .open(UNINSTALL_KEY)
            .and_then(|key| key.get_string("InstallLocation"))
        {
            Ok(install) => search.candidates.push(PathBuf::from(install).join("Game")),
            Err(e) if e.code().0 == NOT_FOUND => {}
            Err(e) => search
                .problems
                .push(format!(r"{}\{}: {}", name, UNINSTALL_KEY, e)),
        }
    }
    search.candidates.extend(
        [
            r"C:\Riot Games\League of Legends\Game",
            r"D:\Riot Games\League of Legends\Game",
            r"C:\Program Files\Riot Games\League of Legends\Game",
            r"C:\Program Files (x86)\Riot Games\League of Legends\Game",
        ]
        .map(PathBuf::from),
    );
    search
}

#[cfg(target_os = "macos")]
fn game_search() -> GameSearch {
    GameSearch {
        candidates: vec![PathBuf::from(
            "/Applications/League of Legends.app/Contents/LoL/Game",
        )],
        problems: Vec::new(),
    }
}

/// Starts the process and waits for it on its own thread, so it does not stay behind as a
/// zombie once it closes. An exit with an error within `window` of the start is handed to
/// `on_early_exit`: the client refusing to run is otherwise invisible to the app.
fn spawn_watched(
    command: &mut Command,
    window: Duration,
    on_early_exit: impl FnOnce(String) + Send + 'static,
) -> std::io::Result<u32> {
    let mut child = command.spawn()?;
    let pid = child.id();
    let started = Instant::now();
    std::thread::spawn(move || match child.wait() {
        Ok(status) if !status.success() && started.elapsed() < window => on_early_exit(format!(
            "League of Legends closed right after starting ({})",
            status
        )),
        Ok(_) => {}
        Err(e) => on_early_exit(format!("Could not watch League of Legends: {}", e)),
    });
    Ok(pid)
}

fn start_game(
    executable: &Path,
    game_dir: &Path,
    spectator_arg: &str,
    window: Duration,
    on_early_exit: impl FnOnce(String) + Send + 'static,
) -> Result<(), CommandError> {
    // Only -UseRads and -GameBaseDir, as on macOS where spectating works. -SkipBuild also
    // suppressed the client's own version check, which is why a two-patch-old install
    // showed a black screen instead of saying it needed an update.
    spawn_watched(
        Command::new(executable)
            .arg(spectator_arg)
            .arg("-UseRads")
            .arg("-GameBaseDir=..")
            .env("riot_launched", "true")
            .current_dir(game_dir),
        window,
        on_early_exit,
    )
    .map(|_| ())
    // The argument carries the game's encryption key, so it stays out of the message.
    .map_err(|e| CommandError::Platform(format!("Could not start {}: {}", executable.display(), e)))
}

/// What launch_spectator takes, as one struct so contract_tests can check the names.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SpectateRequest {
    pub platform_id: String,
    pub encryption_key: String,
    pub game_id: u64,
}

#[tauri::command]
pub(crate) fn launch_spectator(
    app: tauri::AppHandle,
    request: SpectateRequest,
) -> Result<(), CommandError> {
    let SpectateRequest {
        platform_id,
        encryption_key,
        game_id,
    } = request;
    let spectator_host = spectator_host(&platform_id)
        .ok_or_else(|| CommandError::Invalid(format!("Unsupported platform: {}", platform_id)))?;

    #[cfg(any(target_os = "macos", target_os = "windows"))]
    {
        use tauri::Emitter;
        let spectator_arg = format!(
            "spectator {}:8080 {} {} {}",
            spectator_host,
            encryption_key,
            game_id,
            platform_id.to_uppercase()
        );
        let game_dir = find_game_dir(game_search())?;
        start_game(
            &game_dir.join(GAME_EXECUTABLE),
            &game_dir,
            &spectator_arg,
            EARLY_EXIT_WINDOW,
            move |message| {
                if let Err(e) = app.emit(SPECTATOR_EXITED_EVENT, &message) {
                    // No window left to tell; stderr is all there is.
                    eprintln!("{} ({})", message, e);
                }
            },
        )
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = (app, spectator_host, encryption_key, game_id);
        Err(CommandError::Platform("Unsupported OS".to_string()))
    }
}

#[tauri::command]
pub(crate) async fn kill_league() -> Result<(), CommandError> {
    tauri::async_runtime::spawn_blocking(|| {
        // taskkill returns before Windows has finished tearing the process down. Launching
        // the next spectator while the old one still holds its handles is what broke every
        // game after the first: the second started on top of a half-dead process and failed
        // to fetch chunks. So wait for it to actually go.
        close_league(
            kill_command,
            league_is_running,
            40,
            Duration::from_millis(250),
        )
    })
    .await
    .map_err(|e| CommandError::Platform(e.to_string()))?
}

/// Runs `kill`, then waits until `is_running` says the game is gone. Nothing to kill is the
/// usual case, so a kill command that fails only matters when the game is still there: it
/// is then part of the error, as is a check that cannot tell.
fn close_league(
    kill: impl FnOnce() -> Result<(), String>,
    mut is_running: impl FnMut() -> Result<bool, String>,
    attempts: u32,
    interval: Duration,
) -> Result<(), CommandError> {
    let kill_error = kill().err();
    let fail = |message: String| {
        CommandError::Platform(match &kill_error {
            Some(kill_error) => format!("{}; the kill command failed: {}", message, kill_error),
            None => message,
        })
    };

    for _ in 0..attempts {
        match is_running() {
            Ok(false) => return Ok(()),
            Ok(true) => std::thread::sleep(interval),
            Err(e) => {
                return Err(fail(format!(
                    "Could not check whether League of Legends is still running: {}",
                    e
                )))
            }
        }
    }
    Err(fail(format!(
        "League of Legends is still running after {}s",
        (interval * attempts).as_secs()
    )))
}

fn kill_command() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let output = Command::new("pkill")
        .args(["-f", MACOS_LEAGUE_PROCESS])
        .output();

    // The game may have been started by an earlier run of the app, so there is no child
    // handle to kill it through.
    #[cfg(target_os = "windows")]
    let output = console_command("taskkill")
        .args(["/F", "/IM", WINDOWS_LEAGUE_PROCESS])
        .output();

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let output: std::io::Result<std::process::Output> = Ok(std::process::Output {
        status: Default::default(),
        stdout: Vec::new(),
        stderr: Vec::new(),
    });

    // Its exit status only says whether there was a game to kill.
    output.map(|_| ()).map_err(|e| e.to_string())
}

fn league_is_running() -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        let output = console_command("tasklist")
            .args([
                "/FI",
                &format!("IMAGENAME eq {}", WINDOWS_LEAGUE_PROCESS),
                "/NH",
            ])
            .output()
            .map_err(|e| e.to_string())?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
        }
        Ok(String::from_utf8_lossy(&output.stdout).contains(WINDOWS_LEAGUE_PROCESS))
    }

    #[cfg(target_os = "macos")]
    {
        let output = Command::new("pgrep")
            .args(["-f", MACOS_LEAGUE_PROCESS])
            .output()
            .map_err(|e| e.to_string())?;
        // pgrep exits 1 when nothing matches and higher when it could not look.
        match output.status.code() {
            Some(0) => Ok(true),
            Some(1) => Ok(false),
            _ => Err(String::from_utf8_lossy(&output.stderr).trim().to_string()),
        }
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    Ok(false)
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

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(unix)]
    use std::sync::mpsc;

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

        let search = GameSearch {
            candidates: vec![empty.path().to_path_buf(), installed.path().to_path_buf()],
            problems: Vec::new(),
        };

        assert_eq!(find_game_dir(search), Ok(installed.path().to_path_buf()));
    }

    #[test]
    fn a_missing_install_names_every_place_looked_in_and_every_one_that_failed() {
        let search = GameSearch {
            candidates: vec![
                PathBuf::from("/nowhere/first"),
                PathBuf::from("/nowhere/second"),
            ],
            problems: vec![r"HKLM\Uninstall: Access is denied.".to_string()],
        };

        let error = find_game_dir(search).unwrap_err();

        let CommandError::Platform(message) = error else {
            panic!("expected a platform error, got {:?}", error);
        };
        assert!(message.starts_with("League of Legends was not found"));
        assert!(message.contains("/nowhere/first"), "{}", message);
        assert!(message.contains("/nowhere/second"), "{}", message);
        assert!(
            message.contains(r"Could not check: HKLM\Uninstall: Access is denied."),
            "{}",
            message
        );
    }

    #[test]
    fn a_launch_that_fails_never_shows_the_spectator_argument() {
        let dir = tempfile::tempdir().unwrap();
        let sentinel = "spectator host:8080 SECRET-ENCRYPTION-KEY 42 KR";

        let error = start_game(
            &dir.path().join("missing-game"),
            dir.path(),
            sentinel,
            Duration::from_secs(1),
            |_| {},
        )
        .unwrap_err();

        let CommandError::Platform(message) = error else {
            panic!("expected a platform error, got {:?}", error);
        };
        assert!(message.contains("missing-game"), "{}", message);
        assert!(!message.contains("SECRET-ENCRYPTION-KEY"), "{}", message);
    }

    #[cfg(unix)]
    fn watch(script: &str, window: Duration) -> (u32, mpsc::Receiver<String>) {
        let (sender, receiver) = mpsc::channel();
        let pid = spawn_watched(
            Command::new("sh").args(["-c", script]),
            window,
            move |message| sender.send(message).unwrap(),
        )
        .unwrap();
        (pid, receiver)
    }

    #[cfg(unix)]
    #[test]
    fn a_game_that_fails_right_after_starting_is_reported() {
        let (_, exits) = watch("exit 3", Duration::from_secs(30));

        let message = exits.recv_timeout(Duration::from_secs(10)).unwrap();

        assert!(message.starts_with("League of Legends closed right after starting"));
        assert!(message.contains('3'), "{}", message);
    }

    #[cfg(unix)]
    #[test]
    fn a_game_that_fails_after_the_window_is_not_reported() {
        let (_, exits) = watch("sleep 0.3; exit 3", Duration::from_millis(50));

        assert!(exits.recv_timeout(Duration::from_secs(3)).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn a_launched_process_is_reaped_once_it_exits() {
        let (pid, exits) = watch("exit 0", Duration::from_secs(30));

        // A child nobody waits for stays in the process table as a zombie (state Z).
        let deadline = Instant::now() + Duration::from_secs(10);
        while Instant::now() < deadline {
            let listed = Command::new("ps")
                .args(["-o", "stat=", "-p", &pid.to_string()])
                .output()
                .unwrap();
            let state = String::from_utf8_lossy(&listed.stdout).trim().to_string();
            if state.is_empty() {
                assert!(exits.try_recv().is_err(), "a clean exit is not reported");
                return;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        panic!("process {} was never reaped", pid);
    }

    #[test]
    fn closing_waits_until_the_game_is_gone() {
        let mut checks = 0;

        let result = close_league(
            || Ok(()),
            || {
                checks += 1;
                Ok(checks < 3)
            },
            10,
            Duration::ZERO,
        );

        assert_eq!(result, Ok(()));
        assert_eq!(checks, 3);
    }

    #[test]
    fn a_failed_kill_does_not_matter_when_no_game_is_running() {
        let result = close_league(|| Err("no pkill".into()), || Ok(false), 10, Duration::ZERO);

        assert_eq!(result, Ok(()));
    }

    #[test]
    fn a_game_that_stays_reports_the_failed_kill() {
        let result = close_league(|| Err("no pkill".into()), || Ok(true), 3, Duration::ZERO);

        assert_eq!(
            result,
            Err(CommandError::Platform(
                "League of Legends is still running after 0s; the kill command failed: no pkill"
                    .to_string()
            ))
        );
    }

    #[test]
    fn a_check_that_cannot_tell_fails_instead_of_counting_as_closed() {
        let result = close_league(|| Ok(()), || Err("no pgrep".into()), 3, Duration::ZERO);

        assert_eq!(
            result,
            Err(CommandError::Platform(
                "Could not check whether League of Legends is still running: no pgrep".to_string()
            ))
        );
    }
}
