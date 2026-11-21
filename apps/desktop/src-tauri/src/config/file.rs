use super::AppConfig;
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use tauri::Manager;

pub(super) fn config_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No app data directory: {}", e))?;
    // Reading needs no directory, and a missing one fails the next save with its own error.
    fs::create_dir_all(&dir).ok();
    Ok(dir.join("config.json"))
}

/// Reads config.json. A file that cannot be read at all (locked, no permission) is an
/// error, so nothing is saved over it. A file that reads but is not a config is copied aside
/// instead, since the next save overwrites it, and the warning says why the settings are
/// empty.
pub(super) fn read_config_file(path: &Path) -> Result<(AppConfig, Option<String>), String> {
    let data = match fs::read_to_string(path) {
        Ok(data) => data,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok((AppConfig::default(), None)),
        Err(e) => return Err(format!("config.json could not be read: {}", e)),
    };

    match serde_json::from_str(&data) {
        Ok(config) => Ok((config, None)),
        Err(reason) => {
            let backup = path.with_file_name("config.invalid.json");
            let warning = match fs::copy(path, &backup) {
                Ok(_) => format!(
                    "config.json is not a valid config ({}), so settings start empty; the old file was kept as {}",
                    reason,
                    backup.display()
                ),
                Err(e) => format!(
                    "config.json is not a valid config ({}) and could not be copied aside ({}), so settings start empty and the next save replaces it",
                    reason, e
                ),
            };
            Ok((AppConfig::default(), Some(warning)))
        }
    }
}

// Written to a temporary file next to config.json and renamed over it, so a crash or a full
// disk mid-write leaves the previous file instead of a truncated one. The temporary file is
// created owner-only (0600 on Unix) and keeps that mode through the rename.
pub(super) fn write_config_file(path: &Path, config: &AppConfig) -> Result<(), String> {
    let data = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
    let dir = path
        .parent()
        .ok_or_else(|| format!("{} has no parent directory", path.display()))?;
    let mut file = tempfile::NamedTempFile::new_in(dir).map_err(|e| e.to_string())?;
    file.write_all(data.as_bytes())
        .and_then(|()| file.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    file.persist(path).map_err(|e| e.error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_config_file_loads_empty_without_a_warning() {
        let dir = tempfile::tempdir().unwrap();

        let read = read_config_file(&dir.path().join("config.json"));

        assert_eq!(read, Ok((AppConfig::default(), None)));
    }

    #[test]
    fn a_config_file_that_is_not_a_config_is_kept_aside_and_reported() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.json");
        fs::write(&path, "{ not json").unwrap();

        let (config, warning) = read_config_file(&path).unwrap();

        assert_eq!(config, AppConfig::default());
        let warning = warning.expect("a broken config must be reported");
        assert!(
            warning.starts_with("config.json is not a valid config"),
            "{}",
            warning
        );
        assert!(warning.contains("config.invalid.json"), "{}", warning);
        assert_eq!(
            fs::read_to_string(dir.path().join("config.invalid.json")).unwrap(),
            "{ not json"
        );
    }

    #[test]
    fn a_config_file_that_cannot_be_read_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.json");
        fs::create_dir(&path).unwrap();

        let error = read_config_file(&path).unwrap_err();

        assert!(
            error.starts_with("config.json could not be read"),
            "{}",
            error
        );
    }

    #[test]
    fn writing_replaces_the_file_and_leaves_no_temporary_file_behind() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.json");
        fs::write(&path, "old").unwrap();
        let config = AppConfig {
            settings: super::super::Settings {
                twitch_channel: "jubstaaa".to_string(),
                ..Default::default()
            },
            ..AppConfig::default()
        };

        write_config_file(&path, &config).unwrap();

        assert_eq!(read_config_file(&path), Ok((config, None)));
        let names: Vec<_> = fs::read_dir(dir.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect();
        assert_eq!(names, vec![std::ffi::OsString::from("config.json")]);
    }

    #[cfg(unix)]
    #[test]
    fn the_config_file_is_readable_by_its_owner_only() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.json");

        write_config_file(&path, &AppConfig::default()).unwrap();

        let mode = fs::metadata(&path).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }
}
