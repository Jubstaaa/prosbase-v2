mod file;

use crate::error::CommandError;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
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

/// The config in memory, and which secrets the credential store could not be read for. An
/// unread secret is empty here without being empty in the store, so a save must leave it
/// alone rather than delete it, unless a new value was entered or it is being logged out.
#[derive(Debug, Clone, Default)]
struct Session {
    config: AppConfig,
    unread: BTreeSet<Secret>,
}

impl Session {
    fn value(&self, secret: Secret) -> &str {
        match secret {
            Secret::AdminToken => &self.config.auth_token,
            Secret::TwitchOauth => &self.config.settings.twitch_oauth,
        }
    }
}

/// The config as last loaded or saved, the only copy of the admin token outside the
/// credential store. Empty until `get_config` has run.
#[derive(Default)]
pub struct ConfigState {
    current: Mutex<Option<Session>>,
    // Held through a whole load or save, so two cannot interleave. The API commands only
    // take `current`, briefly, and never wait for a credential store prompt.
    saving: Mutex<()>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    // The session is only ever replaced whole, after a save succeeded, so a panic elsewhere
    // cannot leave it half-written.
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

const NOT_LOADED: &str =
    "The settings were not loaded, so nothing can be saved; load them again first";

impl ConfigState {
    fn read(&self, secret: Secret) -> Option<String> {
        lock(&self.current)
            .as_ref()
            .map(|session| session.value(secret).to_string())
            .filter(|value| !value.is_empty())
    }

    pub fn admin_token(&self) -> Result<String, CommandError> {
        self.read(Secret::AdminToken)
            .ok_or_else(|| CommandError::Unauthorized("Not logged in".to_string()))
    }

    pub fn twitch_oauth(&self) -> Result<String, CommandError> {
        self.read(Secret::TwitchOauth)
            .ok_or_else(|| CommandError::Invalid("No Twitch OAuth token is configured".to_string()))
    }

    // Credential store problems come back as warnings rather than errors: the settings are
    // still usable, and the front end shows the warnings. A config.json that cannot be read
    // at all fails the load, so nothing is saved over it.
    fn load(&self, path: &Path, store: &impl SecretStore) -> Result<LoadedConfig, CommandError> {
        let _saving = lock(&self.saving);
        let (on_disk, read_warning) =
            file::read_config_file(path).map_err(CommandError::Platform)?;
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
            settings: loaded.session.config.settings.clone(),
            authenticated: !loaded.session.config.auth_token.is_empty(),
            warnings: loaded.warnings,
        };
        *lock(&self.current) = Some(loaded.session);
        Ok(front_end)
    }

    /// Applies `change` to the current config and saves it: credential store first, then
    /// config.json, then memory. A step that fails undoes the credential store writes before
    /// it, so the three never disagree: a login the store refuses leaves the app logged out.
    fn update(
        &self,
        path: &Path,
        store: &impl SecretStore,
        change: impl FnOnce(&mut AppConfig),
    ) -> Result<Vec<String>, CommandError> {
        self.save(path, store, |session| {
            change(&mut session.config);
            for secret in Secret::ALL {
                if !session.value(secret).is_empty() {
                    session.unread.remove(&secret);
                }
            }
        })
    }

    /// Forgets the admin token, also when it could not be read at start: logging out must
    /// remove it from the store.
    fn logout(&self, path: &Path, store: &impl SecretStore) -> Result<Vec<String>, CommandError> {
        self.save(path, store, |session| {
            session.config.auth_token.clear();
            session.unread.remove(&Secret::AdminToken);
        })
    }

    fn save(
        &self,
        path: &Path,
        store: &impl SecretStore,
        change: impl FnOnce(&mut Session),
    ) -> Result<Vec<String>, CommandError> {
        let _saving = lock(&self.saving);
        let previous = lock(&self.current)
            .clone()
            .ok_or_else(|| CommandError::Invalid(NOT_LOADED.to_string()))?;
        let mut next = previous.clone();
        change(&mut next);

        let written = write_secrets(&previous, &next, store)?;
        let mut on_disk = next.config.clone();
        on_disk.auth_token.clear();
        on_disk.settings.twitch_oauth.clear();
        if let Err(e) = file::write_config_file(path, &on_disk) {
            return Err(undo(
                written.undo,
                store,
                format!("Could not save config.json: {}", e),
            ));
        }

        *lock(&self.current) = Some(next);
        Ok(written.warnings)
    }
}

struct Written {
    /// What each changed secret held before, to put back if a later step fails.
    undo: Vec<(Secret, String)>,
    warnings: Vec<String>,
}

/// Puts each known secret in the credential store, or removes it there when it is empty. A
/// secret the store refuses fails the save: writing it to config.json instead would leave
/// it readable as plain text. An admin token that cannot be removed fails it too, since it
/// would be logged in again at the next start; a Twitch token that cannot be removed is
/// only reported.
fn write_secrets(
    previous: &Session,
    next: &Session,
    store: &impl SecretStore,
) -> Result<Written, CommandError> {
    let mut written = Written {
        undo: Vec::new(),
        warnings: Vec::new(),
    };

    for secret in Secret::ALL {
        if next.unread.contains(&secret) {
            continue;
        }
        let value = next.value(secret);
        let result = if value.is_empty() {
            store.delete(secret.key())
        } else {
            store.set(secret.key(), value)
        };

        match result {
            Ok(()) => {
                // A secret that was not read is not put back: what the store held is unknown.
                if !previous.unread.contains(&secret) {
                    written
                        .undo
                        .push((secret, previous.value(secret).to_string()));
                }
            }
            Err(e) if value.is_empty() && secret == Secret::TwitchOauth => {
                written.warnings.push(format!(
                    "Could not remove the {} from the credential store: {}",
                    secret.label(),
                    e
                ));
            }
            Err(e) => {
                let message = if value.is_empty() {
                    format!(
                        "Could not remove the {} from the credential store: {}",
                        secret.label(),
                        e
                    )
                } else {
                    format!(
                        "Could not save the {} in the credential store: {}",
                        secret.label(),
                        e
                    )
                };
                return Err(undo(written.undo, store, message));
            }
        }
    }

    Ok(written)
}

fn undo(written: Vec<(Secret, String)>, store: &impl SecretStore, message: String) -> CommandError {
    let failed: Vec<String> = written
        .into_iter()
        .rev()
        .filter_map(|(secret, value)| {
            let result = if value.is_empty() {
                store.delete(secret.key())
            } else {
                store.set(secret.key(), &value)
            };
            result.err().map(|e| format!("{}: {}", secret.label(), e))
        })
        .collect();

    if failed.is_empty() {
        CommandError::Platform(message)
    } else {
        CommandError::Platform(format!(
            "{}; could not put back the {}",
            message,
            failed.join(", ")
        ))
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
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

struct Loaded {
    session: Session,
    /// Set when config.json still held a secret that is now in the credential store, so
    /// the file has to be written again without it.
    rewrite: Option<AppConfig>,
    warnings: Vec<String>,
}

/// Builds the full config from config.json and the credential store. A secret still in
/// config.json was left there by a version that kept it there and is the newest copy, so
/// it is moved into the store. If the store refuses it, it stays where it already is so
/// the app keeps working, and the failure is reported.
fn load(file: AppConfig, store: &impl SecretStore) -> Loaded {
    let mut session = Session {
        config: file.clone(),
        unread: BTreeSet::new(),
    };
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
            Ok(value) => *secret.field(&mut session.config) = value.unwrap_or_default(),
            Err(e) => {
                session.unread.insert(secret);
                warnings.push(format!(
                    "Could not read the {} from the credential store, so it is left there untouched: {}",
                    secret.label(),
                    e
                ));
            }
        }
    }

    Loaded {
        session,
        rewrite: migrated.then_some(on_disk),
        warnings,
    }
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
    with_config(app, |state, path| state.load(path, &KeyringStore)).await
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
    with_config(app, |state, path| state.logout(path, &KeyringStore)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};
    use std::collections::{HashMap, HashSet};
    use std::path::PathBuf;

    #[derive(Default)]
    struct FakeStore {
        secrets: RefCell<HashMap<String, String>>,
        broken: Cell<bool>,
        unreadable: RefCell<HashSet<String>>,
        unwritable: RefCell<HashSet<String>>,
        undeletable: RefCell<HashSet<String>>,
        refused_values: RefCell<HashSet<String>>,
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
            let store = Self::default();
            store.broken.set(true);
            store
        }

        fn value(&self, key: &str) -> Option<String> {
            self.secrets.borrow().get(key).cloned()
        }

        fn fail_if(&self, refused: &RefCell<HashSet<String>>, key: &str) -> Result<(), String> {
            if self.broken.get() || refused.borrow().contains(key) {
                Err("store unavailable".to_string())
            } else {
                Ok(())
            }
        }
    }

    impl SecretStore for FakeStore {
        fn get(&self, key: &str) -> Result<Option<String>, String> {
            self.fail_if(&self.unreadable, key)?;
            Ok(self.value(key))
        }

        fn set(&self, key: &str, value: &str) -> Result<(), String> {
            self.fail_if(&self.unwritable, key)?;
            self.fail_if(&self.refused_values, value)?;
            self.secrets
                .borrow_mut()
                .insert(key.to_string(), value.to_string());
            Ok(())
        }

        fn delete(&self, key: &str) -> Result<(), String> {
            self.fail_if(&self.undeletable, key)?;
            self.secrets.borrow_mut().remove(key);
            Ok(())
        }
    }

    fn refuse(set: &RefCell<HashSet<String>>, key: &str) {
        set.borrow_mut().insert(key.to_string());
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

    struct Fixture {
        state: ConfigState,
        path: PathBuf,
        front_end: LoadedConfig,
        _dir: tempfile::TempDir,
    }

    fn loaded_state(store: &FakeStore) -> Fixture {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.json");
        file::write_config_file(&path, &settings()).unwrap();
        let state = ConfigState::default();
        let front_end = state.load(&path, store).unwrap();
        Fixture {
            state,
            path,
            front_end,
            _dir: dir,
        }
    }

    fn on_disk(path: &Path) -> AppConfig {
        file::read_config_file(path).unwrap().0
    }

    fn not_logged_in() -> Result<String, CommandError> {
        Err(CommandError::Unauthorized("Not logged in".to_string()))
    }

    #[test]
    fn the_front_end_gets_the_settings_and_whether_it_is_logged_in_but_never_the_token() {
        let store = FakeStore::with(&[("auth_token", "admin"), ("twitch_oauth", "oauth:abc")]);

        let loaded = loaded_state(&store);

        assert_eq!(
            loaded.front_end.settings,
            with_secrets("", "oauth:abc").settings
        );
        assert!(loaded.front_end.authenticated);
        assert!(!serde_json::to_string(&loaded.front_end)
            .unwrap()
            .contains("admin"));
        assert_eq!(loaded.state.twitch_oauth(), Ok("oauth:abc".to_string()));
    }

    #[test]
    fn without_a_twitch_token_the_title_cannot_be_updated() {
        let loaded = loaded_state(&FakeStore::default());

        assert_eq!(
            loaded.state.twitch_oauth(),
            Err(CommandError::Invalid(
                "No Twitch OAuth token is configured".to_string()
            ))
        );
    }

    #[test]
    fn a_config_json_that_cannot_be_read_fails_the_load() {
        let dir = tempfile::tempdir().unwrap();
        // A directory where the file should be: it exists but cannot be read as one.
        let path = dir.path().join("config.json");
        std::fs::create_dir(&path).unwrap();
        let state = ConfigState::default();

        let result = state.load(&path, &FakeStore::default());

        assert!(matches!(result, Err(CommandError::Platform(_))));
        assert_eq!(
            state.update(&path, &FakeStore::default(), |_| {}),
            Err(CommandError::Invalid(NOT_LOADED.to_string()))
        );
    }

    #[test]
    fn a_login_keeps_the_admin_token_in_the_store_and_in_memory() {
        let store = FakeStore::default();
        let loaded = loaded_state(&store);
        assert!(!loaded.front_end.authenticated);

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
        let loaded = loaded_state(&store);
        store.broken.set(true);

        let result = loaded.state.update(&loaded.path, &store, |config| {
            config.auth_token = "admin".into()
        });

        assert_eq!(
            result,
            Err(CommandError::Platform(
                "Could not save the admin token in the credential store: store unavailable"
                    .to_string()
            ))
        );
        assert_eq!(loaded.state.admin_token(), not_logged_in());
        assert_eq!(on_disk(&loaded.path), settings());
    }

    #[test]
    fn saving_the_settings_keeps_the_admin_token() {
        let store = FakeStore::with(&[("auth_token", "admin")]);
        let loaded = loaded_state(&store);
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
    fn a_cleared_twitch_token_is_removed_and_one_that_cannot_be_is_reported() {
        let store = FakeStore::with(&[("twitch_oauth", "oauth:abc")]);
        let loaded = loaded_state(&store);
        refuse(&store.undeletable, "twitch_oauth");

        let warnings = loaded
            .state
            .update(&loaded.path, &store, |config| {
                config.settings.twitch_oauth.clear()
            })
            .unwrap();

        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].starts_with("Could not remove the Twitch OAuth token"));

        store.undeletable.borrow_mut().clear();
        loaded.state.update(&loaded.path, &store, |_| {}).unwrap();
        assert_eq!(store.value("twitch_oauth"), None);
    }

    #[test]
    fn a_secret_that_could_not_be_read_is_never_deleted_by_a_save() {
        let store = FakeStore::with(&[("auth_token", "admin"), ("twitch_oauth", "oauth:abc")]);
        refuse(&store.unreadable, "twitch_oauth");
        let loaded = loaded_state(&store);
        assert_eq!(loaded.front_end.settings.twitch_oauth, "");
        assert!(loaded.front_end.warnings[0].contains("left there untouched"));

        loaded
            .state
            .update(&loaded.path, &store, |config| {
                config.settings.twitch_channel = "#renamed".into()
            })
            .unwrap();

        assert_eq!(store.value("twitch_oauth").as_deref(), Some("oauth:abc"));
    }

    #[test]
    fn a_secret_that_could_not_be_read_is_replaced_by_a_new_value() {
        let store = FakeStore::with(&[("twitch_oauth", "oauth:old")]);
        refuse(&store.unreadable, "twitch_oauth");
        let loaded = loaded_state(&store);

        loaded
            .state
            .update(&loaded.path, &store, |config| {
                config.settings.twitch_oauth = "oauth:new".into()
            })
            .unwrap();
        loaded
            .state
            .update(&loaded.path, &store, |config| {
                config.settings.twitch_oauth.clear()
            })
            .unwrap();

        assert_eq!(store.value("twitch_oauth"), None);
    }

    #[test]
    fn a_logout_removes_the_admin_token() {
        let store = FakeStore::with(&[("auth_token", "admin")]);
        let loaded = loaded_state(&store);

        loaded.state.logout(&loaded.path, &store).unwrap();

        assert_eq!(loaded.state.admin_token(), not_logged_in());
        assert_eq!(store.value("auth_token"), None);
    }

    #[test]
    fn a_logout_removes_an_admin_token_that_could_not_be_read() {
        let store = FakeStore::with(&[("auth_token", "admin")]);
        refuse(&store.unreadable, "auth_token");
        let loaded = loaded_state(&store);
        assert!(!loaded.front_end.authenticated);

        loaded.state.logout(&loaded.path, &store).unwrap();

        assert_eq!(store.value("auth_token"), None);
    }

    #[test]
    fn a_logout_that_cannot_remove_the_admin_token_fails_and_stays_logged_in() {
        let store = FakeStore::with(&[("auth_token", "admin")]);
        let loaded = loaded_state(&store);
        refuse(&store.undeletable, "auth_token");

        let result = loaded.state.logout(&loaded.path, &store);

        assert_eq!(
            result,
            Err(CommandError::Platform(
                "Could not remove the admin token from the credential store: store unavailable"
                    .to_string()
            ))
        );
        assert_eq!(loaded.state.admin_token(), Ok("admin".to_string()));
        assert_eq!(store.value("auth_token").as_deref(), Some("admin"));
    }

    #[test]
    fn a_secret_refused_after_another_was_saved_puts_the_first_one_back() {
        let store = FakeStore::with(&[("auth_token", "old"), ("twitch_oauth", "oauth:old")]);
        let loaded = loaded_state(&store);
        refuse(&store.unwritable, "twitch_oauth");

        let result = loaded.state.update(&loaded.path, &store, |config| {
            config.auth_token = "new".into();
            config.settings.twitch_oauth = "oauth:new".into();
        });

        assert!(matches!(result, Err(CommandError::Platform(_))));
        assert_eq!(store.value("auth_token").as_deref(), Some("old"));
        assert_eq!(loaded.state.admin_token(), Ok("old".to_string()));
    }

    #[test]
    fn a_config_json_that_cannot_be_written_puts_the_secrets_back() {
        let store = FakeStore::default();
        let loaded = loaded_state(&store);
        let unwritable = loaded.path.parent().unwrap().join("missing/config.json");

        let result = loaded.state.update(&unwritable, &store, |config| {
            config.auth_token = "admin".into()
        });

        let Err(CommandError::Platform(message)) = result else {
            panic!("expected a platform error, got {:?}", result);
        };
        assert!(
            message.starts_with("Could not save config.json"),
            "{}",
            message
        );
        assert_eq!(store.value("auth_token"), None);
        assert_eq!(loaded.state.admin_token(), not_logged_in());
    }

    #[test]
    fn a_failed_undo_is_part_of_the_error() {
        let store = FakeStore::with(&[("auth_token", "old")]);
        let loaded = loaded_state(&store);
        refuse(&store.unwritable, "twitch_oauth");
        refuse(&store.refused_values, "old");

        let result = loaded.state.update(&loaded.path, &store, |config| {
            config.auth_token = "new".into();
            config.settings.twitch_oauth = "oauth:new".into();
        });

        let Err(CommandError::Platform(message)) = result else {
            panic!("expected a platform error, got {:?}", result);
        };
        assert!(
            message.contains("could not put back the admin token"),
            "{}",
            message
        );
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

        assert_eq!(result, Err(CommandError::Invalid(NOT_LOADED.to_string())));
        assert_eq!(state.admin_token(), not_logged_in());
    }

    #[test]
    fn load_moves_secrets_left_in_config_json_into_the_store() {
        let store = FakeStore::default();

        let loaded = load(with_secrets("admin", "oauth:abc"), &store);

        assert_eq!(loaded.session.config, with_secrets("admin", "oauth:abc"));
        assert_eq!(loaded.rewrite, Some(settings()));
        assert!(loaded.warnings.is_empty());
        assert_eq!(store.value("auth_token").as_deref(), Some("admin"));
        assert_eq!(store.value("twitch_oauth").as_deref(), Some("oauth:abc"));
    }

    #[test]
    fn load_keeps_secrets_in_config_json_when_the_store_refuses_them() {
        let loaded = load(with_secrets("admin", "oauth:abc"), &FakeStore::broken());

        assert_eq!(loaded.session.config, with_secrets("admin", "oauth:abc"));
        assert_eq!(loaded.rewrite, None);
        assert_eq!(loaded.warnings.len(), 2);
        assert!(loaded.warnings[0].contains("stays in config.json"));
        assert!(loaded.warnings[0].contains("store unavailable"));
    }

    #[test]
    fn load_prefers_the_secret_in_config_json_over_an_older_one_in_the_store() {
        let store = FakeStore::with(&[("auth_token", "old")]);

        let loaded = load(with_secrets("new", ""), &store);

        assert_eq!(loaded.session.config.auth_token, "new");
        assert_eq!(store.value("auth_token").as_deref(), Some("new"));
    }

    #[test]
    fn load_reads_secrets_from_the_store_without_rewriting_config_json() {
        let store = FakeStore::with(&[("auth_token", "admin"), ("twitch_oauth", "oauth:abc")]);

        let loaded = load(settings(), &store);

        assert_eq!(loaded.session.config, with_secrets("admin", "oauth:abc"));
        assert!(loaded.session.unread.is_empty());
        assert_eq!(loaded.rewrite, None);
        assert!(loaded.warnings.is_empty());
    }

    #[test]
    fn load_reports_a_store_it_cannot_read_and_keeps_the_settings() {
        let loaded = load(settings(), &FakeStore::broken());

        assert_eq!(loaded.session.config, settings());
        assert_eq!(
            loaded.session.unread,
            BTreeSet::from([Secret::AdminToken, Secret::TwitchOauth])
        );
        assert_eq!(loaded.warnings.len(), 2);
        assert!(loaded.warnings[0].contains("Could not read the admin token"));
    }

    #[test]
    fn a_saved_config_loads_back_unchanged() {
        let store = FakeStore::default();
        let loaded = loaded_state(&store);

        loaded
            .state
            .update(&loaded.path, &store, |config| {
                *config = with_secrets("admin", "oauth:abc")
            })
            .unwrap();
        let reloaded = ConfigState::default();
        let front_end = reloaded.load(&loaded.path, &store).unwrap();

        assert_eq!(on_disk(&loaded.path), settings());
        assert_eq!(front_end.settings, with_secrets("", "oauth:abc").settings);
        assert_eq!(reloaded.admin_token(), Ok("admin".to_string()));
    }
}
