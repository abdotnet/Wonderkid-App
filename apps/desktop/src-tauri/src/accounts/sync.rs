//! Background synchronisation. Changes are queued in SQLite in the same transaction that makes
//! them, and leave the queue only once the cloud has acknowledged them. Nothing here is ever
//! needed to sign in or play.

use super::{controls, *};
use crate::cloud::{Cloud, CloudError, DeviceLink, Event, Installation, Registration};

const BATCH: i64 = 50;
const HEARTBEAT_SECONDS: i64 = 30;
const FIRST_RETRY_SECONDS: i64 = 15;
const MAX_RETRY_SECONDS: i64 = 900;
const LOG_ENTRIES: i64 = 100;

/// What is known about the connection for one account.
#[derive(Default, Clone, Copy)]
pub(super) struct Connectivity {
    pub offline: bool,
    pub failures: u32,
    pub retry_at: i64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatus {
    pub state: &'static str,
    pub last_synced_at: Option<i64>,
    /// Changes waiting to be uploaded.
    pub pending: i64,
    /// Changes the cloud refused. They are kept on this computer.
    pub failed: i64,
}

pub(super) fn enqueue(
    db: &Connection,
    account_id: &str,
    kind: &str,
    payload: &serde_json::Value,
    now: i64,
) -> Result<()> {
    let about_children = matches!(kind, "profile" | "points" | "round" | "session");
    if about_children {
        let shared: bool =
            db.query_row("SELECT share_children FROM accounts WHERE id = ?1", [account_id], |r| r.get(0))?;
        if !shared {
            return Ok(());
        }
    }
    db.execute(
        "INSERT INTO sync_queue (id, account_id, kind, payload, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![uuid::Uuid::new_v4().to_string(), account_id, kind, payload.to_string(), now],
    )?;
    Ok(())
}

/// Queues the current state of a profile. Its revision lets the cloud ignore stale copies.
pub(super) fn enqueue_profile(db: &Connection, account_id: &str, profile_id: &str, now: i64) -> Result<()> {
    let payload = db.query_row(
        "SELECT nickname, age, avatar, frame, age_group, revision FROM child_profiles WHERE id = ?1",
        [profile_id],
        |r| {
            Ok(serde_json::json!({
                "profileId": profile_id,
                "nickname": r.get::<_, String>(0)?,
                "age": r.get::<_, i64>(1)?,
                "avatar": r.get::<_, String>(2)?,
                "frame": r.get::<_, Option<String>>(3)?,
                "ageGroup": r.get::<_, Option<String>>(4)?,
                "revision": r.get::<_, i64>(5)?,
            }))
        },
    )?;
    enqueue(db, account_id, "profile", &payload, now)
}

/// A random id for this installation; it says nothing about the computer or its owner.
pub(super) fn installation_id(db: &Connection) -> Result<String> {
    db.execute(
        "INSERT OR IGNORE INTO settings (key, value) VALUES ('installation-id', ?1)",
        [uuid::Uuid::new_v4().to_string()],
    )?;
    Ok(db.query_row("SELECT value FROM settings WHERE key = 'installation-id'", [], |r| r.get(0))?)
}

fn retry_delay(failures: u32) -> i64 {
    (FIRST_RETRY_SECONDS << failures.saturating_sub(1).min(10)).min(MAX_RETRY_SECONDS)
}

impl Core {
    /// The background worker: syncs every account whose next attempt is due.
    pub fn sync_due(&self) -> Result<()> {
        self.close_idle_sessions()?;
        self.remove_deleted_accounts()?;
        self.link_pending()?;
        let now = (self.clock)();
        for id in self.account_ids()? {
            if lock(&self.connectivity).get(&id).map_or(true, |c| c.retry_at <= now) {
                self.sync_account(&id)?;
            }
        }
        Ok(())
    }

    /// Every account at once, ignoring back-off. The app itself syncs one account on request.
    #[cfg(test)]
    pub fn sync_all(&self) -> Result<()> {
        self.link_pending()?;
        self.account_ids()?.iter().try_for_each(|id| self.sync_account(id))
    }

    pub fn sync_now(&self) -> Result<SyncStatus> {
        self.link_pending()?;
        let id = lock(&self.session).clone();
        if let Some(id) = id {
            self.sync_account(&id)?;
        }
        self.sync_status()
    }

    /// Finishes deletions the parent asked for while offline, or retries them.
    fn remove_deleted_accounts(&self) -> Result<()> {
        let Some(cloud) = &self.cloud else { return Ok(()) };
        let ids: Vec<String> = {
            let db = lock(&self.db);
            let mut statement = db.prepare("SELECT account_id FROM cloud_deletions")?;
            let ids = statement.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
            ids
        };
        let now = (self.clock)();
        for id in ids {
            if lock(&self.connectivity).get(&id).is_some_and(|c| c.retry_at > now) {
                continue;
            }
            let done = match self.secrets.get(&deletion_key(&id))? {
                None => true,
                // A token the cloud no longer accepts cannot be retried.
                Some(token) => matches!(cloud.delete_account(&token), Ok(()) | Err(CloudError::Unauthorized)),
            };
            if done {
                self.secrets.delete(&deletion_key(&id))?;
                lock(&self.db).execute("DELETE FROM cloud_deletions WHERE account_id = ?1", [&id])?;
                lock(&self.connectivity).remove(&id);
            } else {
                self.note_failure_quietly(&id);
            }
        }
        Ok(())
    }

    fn note_failure_quietly(&self, id: &str) {
        let now = (self.clock)();
        let mut all = lock(&self.connectivity);
        let entry = all.entry(id.to_string()).or_default();
        entry.failures += 1;
        entry.retry_at = now + retry_delay(entry.failures);
    }

    fn account_ids(&self) -> Result<Vec<String>> {
        let db = lock(&self.db);
        let mut statement = db.prepare("SELECT id FROM accounts")?;
        let ids = statement.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        Ok(ids)
    }

    pub fn sync_status(&self) -> Result<SyncStatus> {
        let id = self.account_id()?;
        let offline = lock(&self.connectivity).get(&id).is_some_and(|c| c.offline);
        let db = lock(&self.db);
        let (state, last_synced_at): (String, Option<i64>) = db.query_row(
            "SELECT sync_state, last_synced_at FROM accounts WHERE id = ?1",
            [&id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let (pending, failed): (i64, i64) = db.query_row(
            "SELECT COUNT(CASE WHEN failed = 0 THEN 1 END), COUNT(CASE WHEN failed = 1 THEN 1 END)
             FROM sync_queue WHERE account_id = ?1",
            [&id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let state = match state.as_str() {
            _ if self.cloud.is_none() => "disabled",
            "conflict" => "conflict",
            _ if offline => "offline",
            "error" => "error",
            "synced" if pending == 0 => "synced",
            _ => "pending",
        };
        Ok(SyncStatus { state, last_synced_at, pending, failed })
    }

    /// Joins a conflicting account to its cloud account, using a password the parent has just
    /// typed. This runs in the background so that signing in never waits for the network.
    fn link_pending(&self) -> Result<()> {
        let Some(cloud) = &self.cloud else { return Ok(()) };
        let Some((id, email, password)) = lock(&self.pending_link).take() else { return Ok(()) };
        match cloud.link(&email, &password, &self.installation()?) {
            Ok(link) => self.apply_link(&id, &link),
            Err(CloudError::Unreachable) => {
                self.note_failure(&id, true)?;
                // Try again later, unless the parent has typed a newer password meanwhile.
                lock(&self.pending_link).get_or_insert((id, email, password));
                Ok(())
            }
            Err(_) => Ok(()),
        }
    }

    pub(super) fn installation_for_link(&self) -> Result<Installation> {
        self.installation()
    }

    fn installation(&self) -> Result<Installation> {
        Ok(Installation {
            installation_id: installation_id(&lock(&self.db))?,
            platform: std::env::consts::OS,
            app_version: env!("CARGO_PKG_VERSION"),
        })
    }

    pub(super) fn sync_account(&self, id: &str) -> Result<()> {
        let Some(cloud) = &self.cloud else { return Ok(()) };
        let _guard = lock(&self.syncing);
        let Some(stored) = self.find("id", id)? else { return Ok(()) };
        // Only the parent can resolve a conflict, by signing in.
        if stored.sync_state == "conflict" {
            return Ok(());
        }

        let token = match self.secrets.get(&token_key(id))? {
            None => {
                let installation = self.installation()?;
                let registered = cloud.register(&Registration {
                    account_id: id,
                    name: &stored.account.name,
                    email: &stored.account.email,
                    password_hash: &stored.password_hash,
                    installation: &installation,
                });
                match registered {
                    Ok(link) => {
                        self.accept_link(&stored, &link)?;
                        link.device_token
                    }
                    Err(e) => return self.handle(id, e),
                }
            }
            Some(token) => match cloud.heartbeat(&token) {
                Ok(beat) => {
                    if let Some(games) = &beat.unavailable_games {
                        controls::store_unavailable(&lock(&self.db), games)?;
                    }
                    let token = beat.new_token.unwrap_or(token);
                    self.accept_link(&stored, &DeviceLink { device_token: token.clone(), password_hash: beat.password_hash })?;
                    token
                }
                Err(e) => return self.handle(id, e),
            },
        };
        self.push_queue(cloud.as_ref(), id, &token)
    }

    fn accept_link(&self, stored: &Stored, link: &DeviceLink) -> Result<()> {
        if link.password_hash != stored.password_hash {
            // Password changed online: the trusted computer must sign in again next time.
            self.forget_trusted_session_for(&stored.account.id)?;
        }
        self.apply_link(&stored.account.id, link)
    }

    pub(super) fn apply_link(&self, id: &str, link: &DeviceLink) -> Result<()> {
        // Never store something that would stop the parent signing in.
        if PasswordHash::new(&link.password_hash).is_err() {
            return self.set_sync_state(id, "error");
        }
        self.secrets.set(&token_key(id), &link.device_token)?;
        let now = (self.clock)();
        lock(&self.db).execute(
            "UPDATE accounts SET password_hash = ?1, sync_state = 'synced', last_synced_at = ?2 WHERE id = ?3",
            params![link.password_hash, now, id],
        )?;
        // The failure count stays until an upload succeeds too, so back-off keeps growing.
        let mut all = lock(&self.connectivity);
        let entry = all.entry(id.to_string()).or_default();
        entry.offline = false;
        entry.retry_at = now + HEARTBEAT_SECONDS;
        Ok(())
    }

    fn push_queue(&self, cloud: &dyn Cloud, id: &str, token: &str) -> Result<()> {
        loop {
            let events = self.queued(id)?;
            if events.is_empty() {
                lock(&self.connectivity).entry(id.to_string()).or_default().failures = 0;
                return Ok(());
            }
            let result = match cloud.push(token, &events) {
                Ok(result) => result,
                Err(e) => {
                    lock(&self.db).execute(
                        "UPDATE sync_queue SET attempts = attempts + 1 WHERE account_id = ?1 AND failed = 0",
                        [id],
                    )?;
                    return self.handle(id, e);
                }
            };
            let progressed = {
                let mut db = lock(&self.db);
                let transaction = db.transaction()?;
                let mut changed = 0;
                for event_id in &result.accepted {
                    changed += transaction
                        .execute("DELETE FROM sync_queue WHERE id = ?1 AND account_id = ?2", [event_id, id])?;
                }
                for event_id in &result.rejected {
                    changed += transaction.execute(
                        "UPDATE sync_queue SET failed = 1 WHERE id = ?1 AND account_id = ?2",
                        [event_id, id],
                    )?;
                }
                transaction.commit()?;
                changed
            };
            if !result.rejected.is_empty() {
                self.log(id, "The cloud refused some changes. They are kept on this computer.")?;
            }
            // A server that acknowledges nothing must not cause a busy loop.
            if progressed == 0 {
                return self.handle(id, CloudError::Failed);
            }
        }
    }

    fn queued(&self, account_id: &str) -> Result<Vec<Event>> {
        let db = lock(&self.db);
        let mut statement = db.prepare(
            "SELECT id, seq, kind, payload, created_at FROM sync_queue
             WHERE account_id = ?1 AND failed = 0 ORDER BY seq LIMIT ?2",
        )?;
        let events = statement
            .query_map(params![account_id, BATCH], |r| {
                let payload: String = r.get(3)?;
                Ok(Event {
                    id: r.get(0)?,
                    seq: r.get(1)?,
                    kind: r.get(2)?,
                    payload: serde_json::from_str(&payload).unwrap_or_default(),
                    occurred_at: r.get(4)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(events)
    }

    fn handle(&self, id: &str, error: CloudError) -> Result<()> {
        match error {
            CloudError::Unreachable => self.note_failure(id, true),
            CloudError::Failed => {
                self.note_failure(id, false)?;
                self.log(id, "The cloud could not complete a sync.")?;
                self.set_sync_state(id, "error")
            }
            CloudError::Conflict => {
                self.log(id, "This email already has a cloud account.")?;
                self.set_sync_state(id, "conflict")
            }
            CloudError::Unauthorized => {
                self.secrets.delete(&token_key(id))?;
                self.log(id, "The cloud no longer recognises this computer.")?;
                self.set_sync_state(id, "conflict")
            }
        }
    }

    /// Exponential back-off.
    fn note_failure(&self, id: &str, offline: bool) -> Result<()> {
        let now = (self.clock)();
        let first = {
            let mut all = lock(&self.connectivity);
            let entry = all.entry(id.to_string()).or_default();
            entry.failures += 1;
            entry.offline = offline;
            entry.retry_at = now + retry_delay(entry.failures);
            entry.failures == 1
        };
        if first && offline {
            self.log(id, "Lost the connection to the cloud.")?;
        }
        Ok(())
    }

    fn log(&self, account_id: &str, message: &str) -> Result<()> {
        let db = lock(&self.db);
        db.execute(
            "INSERT INTO sync_log (account_id, at, message) VALUES (?1, ?2, ?3)",
            params![account_id, (self.clock)(), message],
        )?;
        db.execute(
            "DELETE FROM sync_log WHERE id NOT IN (SELECT id FROM sync_log ORDER BY id DESC LIMIT ?1)",
            [LOG_ENTRIES],
        )?;
        Ok(())
    }

    fn set_sync_state(&self, id: &str, state: &str) -> Result<()> {
        lock(&self.db).execute("UPDATE accounts SET sync_state = ?1 WHERE id = ?2", params![state, id])?;
        Ok(())
    }
}
