use super::AppConfig;

const KEYRING_SERVICE: &str = "com.prosbase.stream-manager";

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
pub(super) enum Secret {
    AdminToken,
    TwitchOauth,
}

impl Secret {
    pub(super) const ALL: [Secret; 2] = [Secret::AdminToken, Secret::TwitchOauth];

    pub(super) fn key(self) -> &'static str {
        match self {
            Secret::AdminToken => "auth_token",
            Secret::TwitchOauth => "twitch_oauth",
        }
    }

    pub(super) fn label(self) -> &'static str {
        match self {
            Secret::AdminToken => "admin token",
            Secret::TwitchOauth => "Twitch OAuth token",
        }
    }

    pub(super) fn field(self, config: &mut AppConfig) -> &mut String {
        match self {
            Secret::AdminToken => &mut config.auth_token,
            Secret::TwitchOauth => &mut config.settings.twitch_oauth,
        }
    }
}
