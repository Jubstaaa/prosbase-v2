use super::*;
use std::cell::{Cell, RefCell};
use std::collections::{BTreeSet, HashMap, HashSet};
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
            "Could not save the admin token in the credential store: store unavailable".to_string()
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
