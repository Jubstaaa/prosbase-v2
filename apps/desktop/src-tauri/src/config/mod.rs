mod file;
mod secrets;
mod session;
#[cfg(test)]
mod tests;

use crate::error::CommandError;
use secrets::{KeyringStore, Secret, SecretStore};
use serde::{Deserialize, Serialize};
use session::{load, undo, write_secrets, Session};
use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::Manager;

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
