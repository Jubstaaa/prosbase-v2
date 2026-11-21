use super::AppConfig;
use std::fs;
use std::io::Write;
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

// The next save overwrites config.json, so a file we could not read is copied aside instead
// of losing the credentials in it, and the warning tells the user why the settings are empty.
pub(super) fn read_config_file(path: &Path) -> (AppConfig, Option<String>) {
    if !path.exists() {
        return (AppConfig::default(), None);
    }

    let parsed = fs::read_to_string(path)
        .map_err(|e| e.to_string())
        .and_then(|data| serde_json::from_str(&data).map_err(|e| e.to_string()));

    match parsed {
        Ok(config) => (config, None),
        Err(reason) => {
            let backup = path.with_file_name("config.invalid.json");
            let warning = match fs::copy(path, &backup) {
                Ok(_) => format!(
                    "config.json could not be read ({}), so settings start empty; the old file was kept as {}",
                    reason,
                    backup.display()
                ),
                Err(e) => format!(
                    "config.json could not be read ({}) or copied aside ({}), so settings start empty and the next save replaces it",
                    reason, e
                ),
            };
            (AppConfig::default(), Some(warning))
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

    fn temp_config_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("prosbase-{}-{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_missing_config_file_loads_empty_without_a_warning() {
        let dir = temp_config_dir("config-missing");

        let (config, warning) = read_config_file(&dir.join("config.json"));

        assert_eq!(config, AppConfig::default());
        assert_eq!(warning, None);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn an_unreadable_config_file_is_kept_aside_and_reported() {
        let dir = temp_config_dir("config-invalid");
        let path = dir.join("config.json");
        fs::write(&path, "{ not json").unwrap();

        let (config, warning) = read_config_file(&path);

        assert_eq!(config, AppConfig::default());
        let warning = warning.expect("an unreadable config must be reported");
        assert!(warning.contains("config.invalid.json"), "{}", warning);
        assert_eq!(
            fs::read_to_string(dir.join("config.invalid.json")).unwrap(),
            "{ not json"
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn writing_replaces_the_file_and_leaves_no_temporary_file_behind() {
        let dir = temp_config_dir("config-write");
        let path = dir.join("config.json");
        fs::write(&path, "old").unwrap();
        let config = AppConfig {
            settings: super::super::Settings {
                twitch_channel: "jubstaaa".to_string(),
                ..Default::default()
            },
            ..AppConfig::default()
        };

        write_config_file(&path, &config).unwrap();

        let (read_back, warning) = read_config_file(&path);
        assert_eq!(read_back, config);
        assert_eq!(warning, None);
        let names: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect();
        assert_eq!(names, vec![std::ffi::OsString::from("config.json")]);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn the_config_file_is_readable_by_its_owner_only() {
        use std::os::unix::fs::PermissionsExt;
        let dir = temp_config_dir("config-mode");
        let path = dir.join("config.json");

        write_config_file(&path, &AppConfig::default()).unwrap();

        let mode = fs::metadata(&path).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
        fs::remove_dir_all(&dir).unwrap();
    }
}
