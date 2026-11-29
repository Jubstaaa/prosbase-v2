use super::secrets::{Secret, SecretStore};
use super::AppConfig;
use crate::error::CommandError;
use std::collections::BTreeSet;

/// The config in memory, and which secrets the credential store could not be read for. An
/// unread secret is empty here without being empty in the store, so a save must leave it
/// alone rather than delete it, unless a new value was entered or it is being logged out.
#[derive(Debug, Clone, Default)]
pub(super) struct Session {
    pub(super) config: AppConfig,
    pub(super) unread: BTreeSet<Secret>,
}

impl Session {
    pub(super) fn value(&self, secret: Secret) -> &str {
        match secret {
            Secret::AdminToken => &self.config.auth_token,
            Secret::TwitchOauth => &self.config.settings.twitch_oauth,
        }
    }
}

pub(super) struct Written {
    /// What each changed secret held before, to put back if a later step fails.
    pub(super) undo: Vec<(Secret, String)>,
    pub(super) warnings: Vec<String>,
}

/// Puts each known secret in the credential store, or removes it there when it is empty. A
/// secret the store refuses fails the save: writing it to config.json instead would leave
/// it readable as plain text. An admin token that cannot be removed fails it too, since it
/// would be logged in again at the next start; a Twitch token that cannot be removed is
/// only reported.
pub(super) fn write_secrets(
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

pub(super) fn undo(
    written: Vec<(Secret, String)>,
    store: &impl SecretStore,
    message: String,
) -> CommandError {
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

pub(super) struct Loaded {
    pub(super) session: Session,
    /// Set when config.json still held a secret that is now in the credential store, so
    /// the file has to be written again without it.
    pub(super) rewrite: Option<AppConfig>,
    pub(super) warnings: Vec<String>,
}

/// Builds the full config from config.json and the credential store. A secret still in
/// config.json was left there by a version that kept it there and is the newest copy, so
/// it is moved into the store. If the store refuses it, it stays where it already is so
/// the app keeps working, and the failure is reported.
pub(super) fn load(file: AppConfig, store: &impl SecretStore) -> Loaded {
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
