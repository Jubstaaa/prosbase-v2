mod file;

use crate::error::CommandError;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::Manager;

const KEYRING_SERVICE: &str = "com.prosbase.stream-manager";

/// The settings the front end shows and edits. The admin token is not one of them: it stays
/// on this side, and commands that call the API read it from `ConfigState`.
#[derive(Debug, Serialize, Deserialize, Clone, Default, PartialEq)]
#[serde(default)]
pub struct Settings {
    pub twitch_channel: String,
    pub twitch_oauth: String,
    pub twitch_client_id: String,
}

/// Everything the app keeps. config.json has this shape with the secrets left empty.
#[derive(Debug, Serialize, Deserialize, Clone, Default, PartialEq)]
#[serde(default)]
pub struct AppConfig {
    #[serde(flatten)]
    pub settings: Settings,
    pub auth_token: String,
}

#[derive(Debug, Serialize)]
pub struct LoadedConfig {
    pub settings: Settings,
    pub authenticated: bool,
    pub warnings: Vec<String>,
}

/// The config as last loaded or saved, the only copy of the admin token outside the
/// credential store. Empty until `get_config` has run.
#[derive(Default)]
pub struct ConfigState(Mutex<Option<AppConfig>>);

impl ConfigState {
    fn lock(&self) -> MutexGuard<'_, Option<AppConfig>> {
        // A panic while holding the lock cannot leave a half-written config behind: the value
        // is only replaced once the change has been saved.
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn admin_token(&self) -> Result<String, CommandError> {
        self.lock()
            .as_ref()
            .map(|config| config.auth_token.clone())
            .filter(|token| !token.is_empty())
            .ok_or_else(|| CommandError::Unauthorized("Not logged in".to_string()))
    }

    // Credential store problems come back as warnings rather than errors: the settings are
    // still usable, and the front end shows the warnings in its log.
    fn load(&self, path: &Path, store: &impl SecretStore) -> LoadedConfig {
        let (on_disk, read_warning) = file::read_config_file(path);
        let mut loaded = load(on_disk, store);
        loaded.warnings.extend(read_warning);

        if let Some(on_disk) = &loaded.rewrite {
            if let Err(e) = file::write_config_file(path, on_disk) {
                loaded.warnings.push(format!(
                    "Secrets are in the credential store, but config.json still has a copy: {}",
                    e
                ));
            }
        }

        let front_end = LoadedConfig {
            settings: loaded.config.settings.clone(),
            authenticated: !loaded.config.auth_token.is_empty(),
            warnings: loaded.warnings,
        };
        *self.lock() = Some(loaded.config);
        front_end
    }

    /// Applies `change` to the current config and saves it. The lock is held throughout so
    /// two saves cannot interleave, and the new config only replaces the old one once it is
    /// saved: a login the credential store refuses leaves the app logged out.
    fn update(
        &self,
        path: &Path,
        store: &impl SecretStore,
        change: impl FnOnce(&mut AppConfig),
    ) -> Result<Vec<String>, CommandError> {
        let mut current = self.lock();
        let mut next = current
            .clone()
            .ok_or_else(|| CommandError::Invalid("The settings are not loaded yet".to_string()))?;
        change(&mut next);
        let (on_disk, warnings) = save(&next, store)?;
        file::write_config_file(path, &on_disk).map_err(CommandError::Platform)?;
        *current = Some(next);
        Ok(warnings)
    }
}

pub trait SecretStore {
    fn get(&self, key: &str) -> Result<Option<String>, String>;
    fn set(&self, key: &str, value: &str) -> Result<(), String>;
    fn delete(&self, key: &str) -> Result<(), String>;
}

/// Windows Credential Manager on the stream PC, the login Keychain on a Mac.
pub struct KeyringStore;

impl KeyringStore {
    fn entry(key: &str) -> Result<keyring::Entry, String> {
        keyring::Entry::new(KEYRING_SERVICE, key).map_err(|e| e.to_string())
    }
}

impl SecretStore for KeyringStore {
    fn get(&self, key: &str) -> Result<Option<String>, String> {
        match Self::entry(key)?.get_password() {
            Ok(value) => Ok(Some(value)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    fn set(&self, key: &str, value: &str) -> Result<(), String> {
        Self::entry(key)?
            .set_password(value)
            .map_err(|e| e.to_string())
    }

    fn delete(&self, key: &str) -> Result<(), String> {
        match Self::entry(key)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

#[derive(Clone, Copy)]
enum Secret {
    AdminToken,
    TwitchOauth,
}

impl Secret {
    const ALL: [Secret; 2] = [Secret::AdminToken, Secret::TwitchOauth];

    fn key(self) -> &'static str {
        match self {
            Secret::AdminToken => "auth_token",
            Secret::TwitchOauth => "twitch_oauth",
        }
    }

    fn label(self) -> &'static str {
        match self {
            Secret::AdminToken => "admin token",
            Secret::TwitchOauth => "Twitch OAuth token",
        }
    }

    fn field(self, config: &mut AppConfig) -> &mut String {
        match self {
            Secret::AdminToken => &mut config.auth_token,
            Secret::TwitchOauth => &mut config.settings.twitch_oauth,
        }
    }
}

pub struct Loaded {
    pub config: AppConfig,
    /// Set when config.json still held a secret that is now in the credential store, so
    /// the file has to be written again without it.
    pub rewrite: Option<AppConfig>,
    pub warnings: Vec<String>,
}

/// Builds the full config from config.json and the credential store. A secret still in
/// config.json was left there by a version that kept it there and is the newest copy, so
/// it is moved into the store. If the store refuses it, it stays where it already is so
/// the app keeps working, and the failure is reported.
pub fn load(file: AppConfig, store: &impl SecretStore) -> Loaded {
    let mut config = file.clone();
    let mut on_disk = file;
    let mut migrated = false;
    let mut warnings = Vec::new();

    for secret in Secret::ALL {
        let in_file = secret.field(&mut on_disk).clone();
        if !in_file.is_empty() {
            match store.set(secret.key(), &in_file) {
                Ok(()) => {
                    secret.field(&mut on_disk).clear();
                    migrated = true;
                }
                Err(e) => warnings.push(format!(
                    "Could not move the {} into the credential store, it stays in config.json: {}",
                    secret.label(),
                    e
                )),
            }
            continue;
        }

        match store.get(secret.key()) {
            Ok(value) => *secret.field(&mut config) = value.unwrap_or_default(),
            Err(e) => warnings.push(format!(
                "Could not read the {} from the credential store: {}",
                secret.label(),
                e
            )),
        }
    }

    Loaded {
        config,
        rewrite: migrated.then_some(on_disk),
        warnings,
    }
}

/// Puts each secret in the credential store, or removes it there when it was cleared,
/// and returns what config.json should hold. A secret the store refuses fails the save:
/// writing it to config.json instead would leave it readable as plain text.
pub fn save(
    config: &AppConfig,
    store: &impl SecretStore,
) -> Result<(AppConfig, Vec<String>), CommandError> {
    let mut on_disk = config.clone();
    let mut warnings = Vec::new();

    for secret in Secret::ALL {
        let value = std::mem::take(secret.field(&mut on_disk));
        if value.is_empty() {
            if let Err(e) = store.delete(secret.key()) {
                warnings.push(format!(
                    "Could not remove the {} from the credential store: {}",
                    secret.label(),
                    e
                ));
            }
            continue;
        }

        store.set(secret.key(), &value).map_err(|e| {
            CommandError::Platform(format!(
                "Could not save the {} in the credential store: {}",
                secret.label(),
                e
            ))
        })?;
    }

    Ok((on_disk, warnings))
}

// The credential store can block on a system prompt (the macOS Keychain asks before
// letting the app read its items), so every command that touches it runs off the main
// thread, where it would freeze the window.
async fn with_config<T: Send + 'static>(
    app: tauri::AppHandle,
    run: impl FnOnce(&ConfigState, &Path) -> Result<T, CommandError> + Send + 'static,
) -> Result<T, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = file::config_path(&app).map_err(CommandError::Platform)?;
        run(&app.state::<ConfigState>(), &path)
    })
    .await
    .map_err(|e| CommandError::Platform(e.to_string()))?
}

#[tauri::command]
pub(crate) async fn get_config(app: tauri::AppHandle) -> Result<LoadedConfig, CommandError> {
    with_config(app, |state, path| Ok(state.load(path, &KeyringStore))).await
}

#[tauri::command]
pub(crate) async fn save_config(
    app: tauri::AppHandle,
    settings: Settings,
) -> Result<Vec<String>, CommandError> {
    with_config(app, move |state, path| {
        state.update(path, &KeyringStore, |config| config.settings = settings)
    })
    .await
}

/// Keeps the token a login returned; the login only counts once it is saved.
pub(crate) async fn store_admin_token(
    app: tauri::AppHandle,
    token: String,
) -> Result<Vec<String>, CommandError> {
    with_config(app, move |state, path| {
        state.update(path, &KeyringStore, |config| config.auth_token = token)
    })
    .await
}

#[tauri::command]
pub(crate) async fn logout(app: tauri::AppHandle) -> Result<Vec<String>, CommandError> {
    with_config(app, |state, path| {
        state.update(path, &KeyringStore, |config| config.auth_token.clear())
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};
    use std::collections::HashMap;

    #[derive(Default)]
    struct FakeStore {
        secrets: RefCell<HashMap<String, String>>,
        broken: Cell<bool>,
    }

    impl FakeStore {
        fn with(entries: &[(&str, &str)]) -> Self {
            let store = Self::default();
            for (key, value) in entries {
                store
                    .secrets
                    .borrow_mut()
                    .insert(key.to_string(), value.to_string());
            }
            store
        }

        fn broken() -> Self {
            Self {
                broken: Cell::new(true),
                ..Self::default()
            }
        }

        fn value(&self, key: &str) -> Option<String> {
            self.secrets.borrow().get(key).cloned()
        }

        fn fail_if_broken(&self) -> Result<(), String> {
            if self.broken.get() {
                Err("store unavailable".to_string())
            } else {
                Ok(())
            }
        }
    }

    impl SecretStore for FakeStore {
        fn get(&self, key: &str) -> Result<Option<String>, String> {
            self.fail_if_broken()?;
            Ok(self.value(key))
        }

        fn set(&self, key: &str, value: &str) -> Result<(), String> {
            self.fail_if_broken()?;
            self.secrets
                .borrow_mut()
                .insert(key.to_string(), value.to_string());
            Ok(())
        }

        fn delete(&self, key: &str) -> Result<(), String> {
            self.fail_if_broken()?;
            self.secrets.borrow_mut().remove(key);
            Ok(())
        }
    }

    fn settings() -> AppConfig {
        AppConfig {
            settings: Settings {
                twitch_channel: "jubstaaa".to_string(),
                twitch_client_id: "client".to_string(),
                ..Settings::default()
            },
            ..AppConfig::default()
        }
    }

    fn with_secrets(admin: &str, twitch: &str) -> AppConfig {
        let mut config = settings();
        config.auth_token = admin.to_string();
        config.settings.twitch_oauth = twitch.to_string();
        config
    }

    struct Session {
        state: ConfigState,
        path: std::path::PathBuf,
        _dir: tempfile::TempDir,
    }

    fn loaded_state(store: &FakeStore) -> (Session, LoadedConfig) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.json");
        file::write_config_file(&path, &settings()).unwrap();
        let state = ConfigState::default();
        let loaded = state.load(&path, store);
        (
            Session {
                state,
                path,
                _dir: dir,
            },
            loaded,
        )
    }

    fn on_disk(path: &std::path::Path) -> AppConfig {
        file::read_config_file(path).0
    }

    #[test]
    fn the_front_end_gets_the_settings_and_whether_it_is_logged_in_but_never_the_token() {
        let store = FakeStore::with(&[("auth_token", "admin"), ("twitch_oauth", "oauth:abc")]);

        let (_loaded, front_end) = loaded_state(&store);

        assert_eq!(front_end.settings, with_secrets("", "oauth:abc").settings);
        assert!(front_end.authenticated);
        assert!(!serde_json::to_string(&front_end).unwrap().contains("admin"));
    }

    #[test]
    fn a_login_keeps_the_admin_token_in_the_store_and_in_memory() {
        let store = FakeStore::default();
        let (loaded, front_end) = loaded_state(&store);
        assert!(!front_end.authenticated);

        let warnings = loaded
            .state
            .update(&loaded.path, &store, |config| {
                config.auth_token = "admin".into()
            })
            .unwrap();

        assert!(warnings.is_empty());
        assert_eq!(loaded.state.admin_token(), Ok("admin".to_string()));
        assert_eq!(store.value("auth_token").as_deref(), Some("admin"));
        assert_eq!(on_disk(&loaded.path), settings());
    }

    #[test]
    fn a_login_the_store_refuses_changes_nothing() {
        let store = FakeStore::default();
        let (loaded, _) = loaded_state(&store);
        store.broken.set(true);

        let result = loaded.state.update(&loaded.path, &store, |config| {
            config.auth_token = "admin".into()
        });

        assert!(matches!(result, Err(CommandError::Platform(_))));
        assert_eq!(
            loaded.state.admin_token(),
            Err(CommandError::Unauthorized("Not logged in".to_string()))
        );
        assert_eq!(on_disk(&loaded.path), settings());
    }

    #[test]
    fn saving_the_settings_keeps_the_admin_token() {
        let store = FakeStore::with(&[("auth_token", "admin")]);
        let (loaded, _) = loaded_state(&store);
        let mut edited = settings().settings;
        edited.twitch_channel = "#newchannel".into();

        loaded
            .state
            .update(&loaded.path, &store, |config| {
                config.settings = edited.clone()
            })
            .unwrap();

        assert_eq!(loaded.state.admin_token(), Ok("admin".to_string()));
        assert_eq!(on_disk(&loaded.path).settings, edited);
    }

    #[test]
    fn a_logout_removes_the_admin_token() {
        let store = FakeStore::with(&[("auth_token", "admin")]);
        let (loaded, _) = loaded_state(&store);

        loaded
            .state
            .update(&loaded.path, &store, |config| config.auth_token.clear())
            .unwrap();

        assert_eq!(
            loaded.state.admin_token(),
            Err(CommandError::Unauthorized("Not logged in".to_string()))
        );
        assert_eq!(store.value("auth_token"), None);
    }

    #[test]
    fn nothing_can_be_saved_before_the_config_is_loaded() {
        let dir = tempfile::tempdir().unwrap();
        let state = ConfigState::default();

        let result = state.update(
            &dir.path().join("config.json"),
            &FakeStore::default(),
            |_| {},
        );

        assert!(matches!(result, Err(CommandError::Invalid(_))));
    }

    #[test]
    fn load_moves_secrets_left_in_config_json_into_the_store() {
        let store = FakeStore::default();

        let loaded = load(with_secrets("admin", "oauth:abc"), &store);

        assert_eq!(loaded.config, with_secrets("admin", "oauth:abc"));
        assert_eq!(loaded.rewrite, Some(settings()));
        assert!(loaded.warnings.is_empty());
        assert_eq!(store.value("auth_token").as_deref(), Some("admin"));
        assert_eq!(store.value("twitch_oauth").as_deref(), Some("oauth:abc"));
    }

    #[test]
    fn load_keeps_secrets_in_config_json_when_the_store_refuses_them() {
        let loaded = load(with_secrets("admin", "oauth:abc"), &FakeStore::broken());

        assert_eq!(loaded.config, with_secrets("admin", "oauth:abc"));
        assert_eq!(loaded.rewrite, None);
        assert_eq!(loaded.warnings.len(), 2);
        assert!(loaded.warnings[0].contains("stays in config.json"));
        assert!(loaded.warnings[0].contains("store unavailable"));
    }

    #[test]
    fn load_prefers_the_secret_in_config_json_over_an_older_one_in_the_store() {
        let store = FakeStore::with(&[("auth_token", "old")]);

        let loaded = load(with_secrets("new", ""), &store);

        assert_eq!(loaded.config.auth_token, "new");
        assert_eq!(store.value("auth_token").as_deref(), Some("new"));
    }

    #[test]
    fn load_reads_secrets_from_the_store_without_rewriting_config_json() {
        let store = FakeStore::with(&[("auth_token", "admin"), ("twitch_oauth", "oauth:abc")]);

        let loaded = load(settings(), &store);

        assert_eq!(loaded.config, with_secrets("admin", "oauth:abc"));
        assert_eq!(loaded.rewrite, None);
        assert!(loaded.warnings.is_empty());
    }

    #[test]
    fn load_reports_a_store_it_cannot_read_and_keeps_the_settings() {
        let loaded = load(settings(), &FakeStore::broken());

        assert_eq!(loaded.config, settings());
        assert_eq!(loaded.rewrite, None);
        assert_eq!(loaded.warnings.len(), 2);
        assert!(loaded.warnings[0].contains("Could not read the admin token"));
    }

    #[test]
    fn save_keeps_secrets_out_of_config_json() {
        let store = FakeStore::default();

        let (on_disk, warnings) = save(&with_secrets("admin", "oauth:abc"), &store).unwrap();

        assert_eq!(on_disk, settings());
        assert!(warnings.is_empty());
        assert_eq!(store.value("auth_token").as_deref(), Some("admin"));
        assert_eq!(store.value("twitch_oauth").as_deref(), Some("oauth:abc"));
    }

    #[test]
    fn save_removes_a_cleared_secret_from_the_store() {
        let store = FakeStore::with(&[("auth_token", "expired"), ("twitch_oauth", "oauth:abc")]);

        let (on_disk, warnings) = save(&with_secrets("", "oauth:abc"), &store).unwrap();

        assert_eq!(on_disk, settings());
        assert!(warnings.is_empty());
        assert_eq!(store.value("auth_token"), None);
        assert_eq!(store.value("twitch_oauth").as_deref(), Some("oauth:abc"));
    }

    #[test]
    fn save_fails_instead_of_writing_a_secret_the_store_refuses_to_config_json() {
        let error = save(&with_secrets("admin", ""), &FakeStore::broken()).unwrap_err();

        assert_eq!(
            error,
            CommandError::Platform(
                "Could not save the admin token in the credential store: store unavailable"
                    .to_string()
            )
        );
    }

    #[test]
    fn save_reports_a_cleared_secret_the_store_could_not_remove() {
        let (on_disk, warnings) = save(&settings(), &FakeStore::broken()).unwrap();

        assert_eq!(on_disk, settings());
        assert_eq!(warnings.len(), 2);
        assert!(warnings[1].contains("Could not remove the Twitch OAuth token"));
    }

    #[test]
    fn a_saved_config_loads_back_unchanged() {
        let store = FakeStore::default();
        let config = with_secrets("admin", "oauth:abc");

        let (on_disk, _) = save(&config, &store).unwrap();
        let loaded = load(on_disk, &store);

        assert_eq!(loaded.config, config);
        assert_eq!(loaded.rewrite, None);
    }
}
