//! Local accounts, sessions and sync. Independent of Tauri so it can be tested directly.
//! The database and session locks are never held across a network call or password hashing.

use std::{
    collections::HashMap,
    path::Path,
    sync::{Mutex, MutexGuard},
    time::{SystemTime, UNIX_EPOCH},
};

use argon2::{
    password_hash::{
        rand_core::{OsRng, RngCore},
        PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
    },
    Argon2,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::{
    cloud::{Cloud, CloudError},
    error::{Error, Result},
    secrets::SecretStore,
};

const SESSION_KEY: &str = "session-token";
const FREE_ATTEMPTS: i64 = 5;
const MAX_LOCK_SECONDS: i64 = 900;
/// How long "Keep me signed in" lasts before the password is needed again.
const SESSION_SECONDS: i64 = 30 * 24 * 60 * 60;

/// Each entry upgrades the database by one version. Never edit a released entry; add another.
const MIGRATIONS: [&str; 5] = [
    "
    CREATE TABLE accounts (
        id              TEXT PRIMARY KEY,
        name            TEXT NOT NULL,
        email           TEXT NOT NULL UNIQUE,
        password_hash   TEXT NOT NULL,
        created_at      INTEGER NOT NULL,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until    INTEGER NOT NULL DEFAULT 0,
        sync_state      TEXT NOT NULL DEFAULT 'pending'
                        CHECK (sync_state IN ('pending', 'synced', 'conflict', 'error')),
        last_synced_at  INTEGER
    );
    CREATE TABLE trusted_session (
        id          INTEGER PRIMARY KEY CHECK (id = 1),
        account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        token_hash  TEXT NOT NULL,
        expires_at  INTEGER NOT NULL
    );
    ",
    "
    ALTER TABLE accounts ADD COLUMN pin_hash TEXT;
    ALTER TABLE accounts ADD COLUMN pin_failed INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE accounts ADD COLUMN pin_locked_until INTEGER NOT NULL DEFAULT 0;
    CREATE TABLE child_profiles (
        id          TEXT PRIMARY KEY,
        account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        nickname    TEXT NOT NULL COLLATE NOCASE,
        age         INTEGER NOT NULL,
        avatar      TEXT NOT NULL,
        age_group   TEXT CHECK (age_group IN ('explorer', 'builder', 'innovator')),
        created_at  INTEGER NOT NULL,
        UNIQUE (account_id, nickname)
    );
    CREATE TABLE game_progress (
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        game_id     TEXT NOT NULL,
        points      INTEGER NOT NULL DEFAULT 0,
        plays       INTEGER NOT NULL DEFAULT 0,
        saved_state TEXT,
        level       INTEGER NOT NULL DEFAULT 1,
        unlocked    INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (profile_id, game_id)
    );
    CREATE TABLE answers (
        id          INTEGER PRIMARY KEY,
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        game_id     TEXT NOT NULL,
        topic       TEXT NOT NULL,
        correct     INTEGER NOT NULL,
        hint_used   INTEGER NOT NULL,
        answered_at INTEGER NOT NULL
    );
    CREATE INDEX answers_by_profile ON answers (profile_id, id);
    CREATE TABLE disabled_games (
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        game_id     TEXT NOT NULL,
        PRIMARY KEY (profile_id, game_id)
    );
    ",
    "
    ALTER TABLE child_profiles ADD COLUMN frame TEXT;
    ALTER TABLE child_profiles ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
    CREATE TABLE ledger (
        id          TEXT PRIMARY KEY,
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        amount      INTEGER NOT NULL,
        reason      TEXT NOT NULL CHECK (reason IN ('round', 'purchase', 'claim', 'refund')),
        reference   TEXT NOT NULL,
        created_at  INTEGER NOT NULL,
        UNIQUE (profile_id, reason, reference)
    );
    INSERT INTO ledger (id, profile_id, amount, reason, reference, created_at)
        SELECT lower(hex(randomblob(16))), profile_id, points, 'round', 'earlier-' || game_id, 0
        FROM game_progress WHERE points > 0;
    CREATE TABLE rounds (
        id          TEXT PRIMARY KEY,
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        game_id     TEXT NOT NULL,
        stars       INTEGER NOT NULL,
        next_level  INTEGER NOT NULL,
        finished_at INTEGER NOT NULL
    );
    CREATE TABLE badges (
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        badge_id    TEXT NOT NULL,
        earned_at   INTEGER NOT NULL,
        PRIMARY KEY (profile_id, badge_id)
    );
    CREATE TABLE unlocks (
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        item_id     TEXT NOT NULL,
        PRIMARY KEY (profile_id, item_id)
    );
    CREATE TABLE rewards (
        id          TEXT PRIMARY KEY,
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        title       TEXT NOT NULL,
        cost        INTEGER NOT NULL
    );
    CREATE TABLE claims (
        id          TEXT PRIMARY KEY,
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        title       TEXT NOT NULL,
        cost        INTEGER NOT NULL,
        status      TEXT NOT NULL CHECK (status IN ('waiting', 'given', 'returned')),
        created_at  INTEGER NOT NULL
    );
    CREATE TABLE sync_queue (
        seq         INTEGER PRIMARY KEY AUTOINCREMENT,
        id          TEXT NOT NULL UNIQUE,
        account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        kind        TEXT NOT NULL,
        payload     TEXT NOT NULL,
        created_at  INTEGER NOT NULL,
        attempts    INTEGER NOT NULL DEFAULT 0,
        failed      INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE sync_log (
        id          INTEGER PRIMARY KEY,
        account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        at          INTEGER NOT NULL,
        message     TEXT NOT NULL
    );
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    ",
    "
    ALTER TABLE accounts ADD COLUMN share_children INTEGER NOT NULL DEFAULT 0;
    CREATE TABLE child_settings (
        profile_id    TEXT PRIMARY KEY REFERENCES child_profiles (id) ON DELETE CASCADE,
        daily_minutes INTEGER,
        max_level     INTEGER NOT NULL,
        sound         INTEGER NOT NULL,
        music         INTEGER NOT NULL
    );
    CREATE TABLE disabled_categories (
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        category    TEXT NOT NULL,
        PRIMARY KEY (profile_id, category)
    );
    CREATE TABLE play_time (
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        day         INTEGER NOT NULL,
        game_id     TEXT NOT NULL,
        seconds     INTEGER NOT NULL,
        PRIMARY KEY (profile_id, day, game_id)
    );
    CREATE TABLE play_sessions (
        id          TEXT PRIMARY KEY,
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        started_at  INTEGER NOT NULL,
        last_at     INTEGER NOT NULL,
        seconds     INTEGER NOT NULL,
        sent        INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE extra_time (
        profile_id  TEXT NOT NULL REFERENCES child_profiles (id) ON DELETE CASCADE,
        day         INTEGER NOT NULL,
        minutes     INTEGER NOT NULL,
        PRIMARY KEY (profile_id, day)
    );
    CREATE TABLE cloud_deletions (account_id TEXT PRIMARY KEY);
    ",
    "
    CREATE TABLE questions (
        id          INTEGER PRIMARY KEY,
        curriculum  TEXT NOT NULL,
        subject     TEXT NOT NULL,
        standard    TEXT NOT NULL,
        band        TEXT NOT NULL,
        tier        INTEGER NOT NULL,
        question    TEXT NOT NULL,
        answer      TEXT NOT NULL,
        wrong       TEXT NOT NULL,
        hint        TEXT NOT NULL,
        why         TEXT NOT NULL
    );
    CREATE INDEX questions_by_band ON questions (band, curriculum);
    CREATE TABLE child_curriculum (
        profile_id  TEXT PRIMARY KEY REFERENCES child_profiles (id) ON DELETE CASCADE,
        curriculum  TEXT NOT NULL
    );
    ",
];

fn migrate(db: &Connection) -> Result<()> {
    let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (index, migration) in MIGRATIONS.iter().enumerate().skip(version as usize) {
        db.execute_batch(&format!("BEGIN; {migration} PRAGMA user_version = {}; COMMIT;", index + 1))?;
    }
    Ok(())
}

#[derive(Debug, Serialize, PartialEq, Clone)]
pub struct Account {
    pub id: String,
    pub name: String,
    pub email: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    pub has_accounts: bool,
    pub account: Option<Account>,
    pub has_pin: bool,
}

struct Stored {
    account: Account,
    password_hash: String,
    failed_attempts: i64,
    locked_until: i64,
    sync_state: String,
}

pub struct Core {
    db: Mutex<Connection>,
    secrets: Box<dyn SecretStore>,
    cloud: Option<Box<dyn Cloud>>,
    session: Mutex<Option<String>>,
    /// The parent area is unlocked until this time.
    parent_until: Mutex<Option<i64>>,
    active_profile: Mutex<Option<String>>,
    /// Where the database is, so copies of deleted data can be removed.
    path: Option<std::path::PathBuf>,
    /// (child, time) of the last screen-time tick.
    last_tick: Mutex<Option<(String, i64)>>,
    connectivity: Mutex<HashMap<String, sync::Connectivity>>,
    /// (account id, email, password) waiting to resolve a sync conflict. Memory only.
    pending_link: Mutex<Option<(String, String, String)>>,
    /// Serialises sync so the background timer and "Sync now" cannot interleave.
    syncing: Mutex<()>,
    clock: Box<dyn Fn() -> i64 + Send + Sync>,
}

fn system_clock() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn normalise_email(email: &str) -> String {
    email.trim().to_lowercase()
}

fn hash_password(password: &str) -> Result<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| Error::Internal(e.to_string()))
}

fn verify_password(password: &str, hash: &str) -> bool {
    PasswordHash::new(hash)
        .and_then(|h| Argon2::default().verify_password(password.as_bytes(), &h))
        .is_ok()
}

fn sha256_hex(value: &str) -> String {
    Sha256::digest(value.as_bytes()).iter().map(|b| format!("{b:02x}")).collect()
}

fn healthy(db: &Connection) -> bool {
    db.query_row("PRAGMA quick_check", [], |r| r.get::<_, String>(0)).is_ok_and(|result| result == "ok")
}

/// Opens the database so that a crash or power cut cannot lose committed work. A damaged file
/// is set aside (never deleted) and the copy made at the last good start is used instead.
fn open_database(path: &Path) -> Result<Connection> {
    let backup = path.with_extension("backup");
    let mut db = Connection::open(path)?;
    if !healthy(&db) {
        drop(db);
        let io = |e: std::io::Error| Error::Internal(e.to_string());
        std::fs::rename(path, path.with_extension(format!("damaged-{}", system_clock()))).map_err(io)?;
        for suffix in ["db-wal", "db-shm"] {
            let _ = std::fs::remove_file(path.with_extension(suffix));
        }
        if backup.exists() {
            std::fs::copy(&backup, path).map_err(io)?;
        }
        db = Connection::open(path)?;
    }
    db.busy_timeout(std::time::Duration::from_secs(5))?;
    db.query_row("PRAGMA journal_mode = WAL", [], |_| Ok(()))?;
    // Deleted rows are overwritten, not just unlinked.
    db.execute_batch("PRAGMA synchronous = FULL; PRAGMA secure_delete = ON;")?;

    // Write the new copy fully before replacing the old one.
    let fresh = path.with_extension("backup-new");
    let _ = std::fs::remove_file(&fresh);
    if db.execute("VACUUM INTO ?1", [fresh.to_string_lossy()]).is_ok() {
        let _ = std::fs::rename(&fresh, &backup);
    }
    Ok(db)
}

fn lock_delay(failed: i64) -> i64 {
    if failed < FREE_ATTEMPTS {
        0
    } else {
        (30 << (failed - FREE_ATTEMPTS).min(10)).min(MAX_LOCK_SECONDS)
    }
}

/// The device token kept only long enough to remove a deleted account from the cloud.
fn deletion_key(account_id: &str) -> String {
    format!("cloud-delete:{account_id}")
}

fn token_key(account_id: &str) -> String {
    format!("sync-token:{account_id}")
}

impl Core {
    pub fn open(path: &Path, secrets: Box<dyn SecretStore>, cloud: Option<Box<dyn Cloud>>) -> Result<Self> {
        let mut core = Self::new(open_database(path)?, secrets, cloud, Box::new(system_clock))?;
        core.path = Some(path.to_path_buf());
        Ok(core)
    }

    pub fn new(
        db: Connection,
        secrets: Box<dyn SecretStore>,
        cloud: Option<Box<dyn Cloud>>,
        clock: Box<dyn Fn() -> i64 + Send + Sync>,
    ) -> Result<Self> {
        db.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrate(&db)?;
        questions::seed(&db)?;
        Ok(Self {
            db: Mutex::new(db),
            secrets,
            cloud,
            session: Mutex::new(None),
            parent_until: Mutex::default(),
            active_profile: Mutex::default(),
            connectivity: Mutex::default(),
            path: None,
            last_tick: Mutex::default(),
            pending_link: Mutex::default(),
            syncing: Mutex::new(()),
            clock,
        })
    }

    /// Called when the app starts: restores a trusted session if there is one.
    pub fn bootstrap(&self) -> Result<Bootstrap> {
        if lock(&self.session).is_none() {
            let restored = self.trusted_account()?;
            *lock(&self.session) = restored;
        }
        let has_accounts = lock(&self.db).query_row("SELECT EXISTS (SELECT 1 FROM accounts)", [], |r| r.get(0))?;
        let account = self.current_account()?;
        let has_pin = match &account {
            Some(a) => self.has_pin(&a.id)?,
            None => false,
        };
        Ok(Bootstrap { has_accounts, account, has_pin })
    }

    pub fn register(&self, name: &str, email: &str, password: &str, remember: bool) -> Result<Account> {
        let name = name.trim();
        let email = normalise_email(email);
        if name.is_empty() || name.chars().count() > 100 {
            return Err(Error::Invalid("Enter a name of up to 100 characters."));
        }
        let email_ok = email.len() <= 254
            && email.split_once('@').is_some_and(|(local, domain)| !local.is_empty() && domain.contains('.'));
        if !email_ok {
            return Err(Error::Invalid("Enter a valid email address."));
        }
        if !(8..=128).contains(&password.chars().count()) {
            return Err(Error::Invalid("Use a password of 8 to 128 characters."));
        }
        if self.find_by_email(&email)?.is_some() {
            return Err(Error::EmailTaken);
        }

        let account = Account { id: uuid::Uuid::new_v4().to_string(), name: name.to_string(), email };
        let hash = hash_password(password)?;
        lock(&self.db)
            .execute(
                "INSERT INTO accounts (id, name, email, password_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![account.id, account.name, account.email, hash, (self.clock)()],
            )
            .map_err(|e| match e.sqlite_error_code() {
                Some(rusqlite::ErrorCode::ConstraintViolation) => Error::EmailTaken,
                _ => e.into(),
            })?;
        self.start_session(&account.id, remember)?;
        Ok(account)
    }

    pub fn login(&self, email: &str, password: &str, remember: bool) -> Result<Account> {
        let email = normalise_email(email);
        let Some(mut stored) = self.find_by_email(&email)? else {
            return Err(Error::Credentials);
        };
        let now = (self.clock)();
        if stored.locked_until > now {
            return Err(Error::Locked(stored.locked_until - now));
        }

        let mut ok = verify_password(password, &stored.password_hash);
        if !ok && stored.sync_state == "synced" {
            // The password may have just been reset online.
            self.sync_account(&stored.account.id)?;
            if let Some(fresh) = self.find_by_email(&email)? {
                stored = fresh;
                ok = verify_password(password, &stored.password_hash);
            }
        }
        // A conflicting account can be joined to the cloud one by proving its cloud password.
        if stored.sync_state == "conflict" {
            if ok {
                *lock(&self.pending_link) = Some((stored.account.id.clone(), email.clone(), password.to_string()));
            } else if let Some(cloud) = &self.cloud {
                // Only when the local password is wrong does it make sense to ask the cloud now.
                let installation = self.installation_for_link()?;
                if let Ok(link) = cloud.link(&email, password, &installation) {
                    self.apply_link(&stored.account.id, &link)?;
                    ok = true;
                }
            }
        }

        if !ok {
            self.record_failed_password(&stored.account.id, stored.failed_attempts)?;
            return Err(Error::Credentials);
        }

        lock(&self.db).execute(
            "UPDATE accounts SET failed_attempts = 0, locked_until = 0 WHERE id = ?1",
            [&stored.account.id],
        )?;
        self.start_session(&stored.account.id, remember)?;
        Ok(stored.account)
    }

    fn record_failed_password(&self, account_id: &str, previous: i64) -> Result<()> {
        let failed = previous + 1;
        lock(&self.db).execute(
            "UPDATE accounts SET failed_attempts = ?1, locked_until = ?2 WHERE id = ?3",
            params![failed, (self.clock)() + lock_delay(failed), account_id],
        )?;
        Ok(())
    }

    /// Once a PIN exists, only the parent area can sign out.
    pub fn logout(&self) -> Result<()> {
        if let Ok(account_id) = self.account_id() {
            if self.has_pin(&account_id)? {
                self.require_parent()?;
            }
        }
        self.lock_parent();
        *lock(&self.active_profile) = None;
        *lock(&self.session) = None;
        self.forget_trusted_session()
    }

    pub fn request_password_reset(&self, email: &str) -> Result<()> {
        let cloud = self.cloud.as_ref().ok_or(Error::CloudDisabled)?;
        cloud.request_password_reset(&normalise_email(email)).map_err(|e| match e {
            CloudError::Unreachable => Error::Offline,
            _ => Error::Invalid("The reset request was not accepted. Try again later."),
        })
    }

    fn find_by_email(&self, email: &str) -> Result<Option<Stored>> {
        self.find("email", email)
    }

    fn find(&self, column: &'static str, value: &str) -> Result<Option<Stored>> {
        let sql = format!(
            "SELECT id, name, email, password_hash, failed_attempts, locked_until, sync_state
             FROM accounts WHERE {column} = ?1"
        );
        let stored = lock(&self.db)
            .query_row(&sql, [value], |r| {
                Ok(Stored {
                    account: Account { id: r.get(0)?, name: r.get(1)?, email: r.get(2)? },
                    password_hash: r.get(3)?,
                    failed_attempts: r.get(4)?,
                    locked_until: r.get(5)?,
                    sync_state: r.get(6)?,
                })
            })
            .optional()?;
        Ok(stored)
    }

    fn current_account(&self) -> Result<Option<Account>> {
        let id = lock(&self.session).clone();
        let Some(id) = id else { return Ok(None) };
        Ok(self.find("id", &id)?.map(|s| s.account))
    }

    fn start_session(&self, account_id: &str, remember: bool) -> Result<()> {
        self.forget_trusted_session()?;
        self.lock_parent();
        *lock(&self.active_profile) = None;
        if remember {
            let mut bytes = [0u8; 32];
            OsRng.fill_bytes(&mut bytes);
            let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
            self.secrets.set(SESSION_KEY, &token)?;
            lock(&self.db).execute(
                "INSERT INTO trusted_session (id, account_id, token_hash, expires_at) VALUES (1, ?1, ?2, ?3)",
                params![account_id, sha256_hex(&token), (self.clock)() + SESSION_SECONDS],
            )?;
        }
        *lock(&self.session) = Some(account_id.to_string());
        Ok(())
    }

    fn trusted_account(&self) -> Result<Option<String>> {
        let Some(token) = self.secrets.get(SESSION_KEY)? else { return Ok(None) };
        let id = lock(&self.db)
            .query_row(
                "SELECT account_id FROM trusted_session WHERE token_hash = ?1 AND expires_at > ?2",
                params![sha256_hex(&token), (self.clock)()],
                |r| r.get(0),
            )
            .optional()?;
        Ok(id)
    }

    fn forget_trusted_session(&self) -> Result<()> {
        lock(&self.db).execute("DELETE FROM trusted_session", [])?;
        self.secrets.delete(SESSION_KEY)
    }

    fn forget_trusted_session_for(&self, account_id: &str) -> Result<()> {
        lock(&self.db).execute("DELETE FROM trusted_session WHERE account_id = ?1", [account_id])?;
        Ok(())
    }
}

mod controls;
mod learning;
mod profiles;
mod questions;
mod rewards;
mod sync;
pub use rewards::Rewards;
pub use controls::{PlayStatus, Settings};
pub use sync::SyncStatus;
pub use learning::{Answer, Child, Finished, Report};
pub use profiles::{Profile, ProfileInput};
pub use questions::BankQuestion;

#[cfg(test)]
#[path = "accounts_tests.rs"]
mod tests;
