//! Parent PIN, child profiles and per-child progress. All access rules are enforced here,
//! not in the UI: profile changes need an unlocked parent area, and progress is only ever read
//! or written for the child currently selected.

use serde::Deserialize;

use super::{rewards, sync, *};

/// The ids must match apps/desktop/src/components/Avatar.tsx.
pub(super) const AVATARS: [&str; 8] = ["fox", "cat", "bear", "panda", "frog", "bunny", "owl", "lion"];
const MAX_PROFILES: i64 = 10;
/// The parent area locks itself after this long without a parent action.
const UNLOCK_SECONDS: i64 = 600;

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProfileInput {
    pub nickname: String,
    pub age: i64,
    pub avatar: String,
    /// None means: work it out from the age.
    pub age_group: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub nickname: String,
    pub age: i64,
    pub avatar: String,
    pub age_group: String,
    pub age_group_overridden: bool,
    pub frame: Option<String>,
}

fn classify(age: i64) -> &'static str {
    match age {
        ..=6 => "explorer",
        7..=9 => "builder",
        _ => "innovator",
    }
}

/// `unlocked` says whether the chosen avatar is one this child has earned.
fn validate(input: &ProfileInput, unlocked: bool) -> Result<&str> {
    let nickname = input.nickname.trim();
    if nickname.is_empty() || nickname.chars().count() > 20 {
        return Err(Error::Invalid("Enter a nickname of up to 20 characters."));
    }
    if !(4..=12).contains(&input.age) {
        return Err(Error::Invalid("Profiles are for ages 4 to 12."));
    }
    if !unlocked && !AVATARS.contains(&input.avatar.as_str()) {
        return Err(Error::Invalid("Choose a picture."));
    }
    if !matches!(input.age_group.as_deref(), None | Some("explorer" | "builder" | "innovator")) {
        return Err(Error::Invalid("Choose an age group."));
    }
    Ok(nickname)
}

fn check_pin_format(pin: &str) -> Result<()> {
    if (4..=6).contains(&pin.len()) && pin.bytes().all(|b| b.is_ascii_digit()) {
        Ok(())
    } else {
        Err(Error::Invalid("Use a PIN of 4 to 6 numbers."))
    }
}

fn duplicate_nickname(e: rusqlite::Error) -> Error {
    match e.sqlite_error_code() {
        Some(rusqlite::ErrorCode::ConstraintViolation) => Error::Invalid("That nickname is already used."),
        _ => e.into(),
    }
}

fn read_profile(row: &rusqlite::Row) -> rusqlite::Result<Profile> {
    let age: i64 = row.get(2)?;
    let chosen: Option<String> = row.get(4)?;
    Ok(Profile {
        id: row.get(0)?,
        nickname: row.get(1)?,
        age,
        avatar: row.get(3)?,
        age_group_overridden: chosen.is_some(),
        age_group: chosen.unwrap_or_else(|| classify(age).to_string()),
        frame: row.get(5)?,
    })
}

const PROFILE_COLUMNS: &str = "id, nickname, age, avatar, age_group, frame";

impl Core {
    pub(super) fn account_id(&self) -> Result<String> {
        lock(&self.session).clone().ok_or(Error::SignedOut)
    }

    pub(super) fn has_pin(&self, account_id: &str) -> Result<bool> {
        let has = lock(&self.db).query_row(
            "SELECT pin_hash IS NOT NULL FROM accounts WHERE id = ?1",
            [account_id],
            |r| r.get(0),
        )?;
        Ok(has)
    }

    /// Returns the account id if the parent area is unlocked, and keeps it open a while longer.
    pub(super) fn require_parent(&self) -> Result<String> {
        let account_id = self.account_id()?;
        let now = (self.clock)();
        let mut until = lock(&self.parent_until);
        if !until.is_some_and(|t| t > now) {
            return Err(Error::ParentLocked);
        }
        *until = Some(now + UNLOCK_SECONDS);
        Ok(account_id)
    }

    fn open_parent_area(&self) {
        *lock(&self.parent_until) = Some((self.clock)() + UNLOCK_SECONDS);
    }

    pub fn lock_parent(&self) {
        *lock(&self.parent_until) = None;
    }

    fn store_pin(&self, account_id: &str, pin: &str) -> Result<()> {
        let hash = hash_password(pin)?;
        lock(&self.db).execute(
            "UPDATE accounts SET pin_hash = ?1, pin_failed = 0, pin_locked_until = 0 WHERE id = ?2",
            params![hash, account_id],
        )?;
        self.open_parent_area();
        Ok(())
    }

    /// The first PIN only needs a signed-in parent; changing it needs the parent area.
    pub fn set_pin(&self, pin: &str) -> Result<()> {
        let account_id = self.account_id()?;
        if self.has_pin(&account_id)? {
            self.require_parent()?;
        }
        check_pin_format(pin)?;
        self.store_pin(&account_id, pin)
    }

    pub fn unlock_parent(&self, pin: &str) -> Result<()> {
        let account_id = self.account_id()?;
        let (hash, failed, locked_until): (Option<String>, i64, i64) = lock(&self.db).query_row(
            "SELECT pin_hash, pin_failed, pin_locked_until FROM accounts WHERE id = ?1",
            [&account_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;
        let now = (self.clock)();
        if locked_until > now {
            return Err(Error::Locked(locked_until - now));
        }
        if !hash.is_some_and(|h| verify_password(pin, &h)) {
            let failed = failed + 1;
            lock(&self.db).execute(
                "UPDATE accounts SET pin_failed = ?1, pin_locked_until = ?2 WHERE id = ?3",
                params![failed, now + lock_delay(failed), account_id],
            )?;
            return Err(Error::Invalid("Wrong PIN."));
        }
        lock(&self.db).execute("UPDATE accounts SET pin_failed = 0 WHERE id = ?1", [&account_id])?;
        self.open_parent_area();
        Ok(())
    }

    /// A forgotten PIN is replaced by proving the account password, which works offline.
    pub fn reset_pin(&self, password: &str, pin: &str) -> Result<()> {
        let account_id = self.account_id()?;
        check_pin_format(pin)?;
        let stored = self.find("id", &account_id)?.ok_or(Error::SignedOut)?;
        let now = (self.clock)();
        if stored.locked_until > now {
            return Err(Error::Locked(stored.locked_until - now));
        }
        if !verify_password(password, &stored.password_hash) {
            self.record_failed_password(&account_id, stored.failed_attempts)?;
            return Err(Error::Invalid("Wrong password."));
        }
        self.store_pin(&account_id, pin)
    }

    pub fn list_profiles(&self) -> Result<Vec<Profile>> {
        let account_id = self.account_id()?;
        let db = lock(&self.db);
        let mut statement = db.prepare(&format!(
            "SELECT {PROFILE_COLUMNS} FROM child_profiles WHERE account_id = ?1 ORDER BY created_at, rowid"
        ))?;
        let profiles = statement.query_map([&account_id], read_profile)?.collect::<rusqlite::Result<_>>()?;
        Ok(profiles)
    }

    pub(super) fn profile(&self, account_id: &str, id: &str) -> Result<Profile> {
        lock(&self.db)
            .query_row(
                &format!("SELECT {PROFILE_COLUMNS} FROM child_profiles WHERE id = ?1 AND account_id = ?2"),
                [id, account_id],
                read_profile,
            )
            .optional()?
            .ok_or(Error::Invalid("That profile no longer exists."))
    }

    pub fn create_profile(&self, input: &ProfileInput) -> Result<Profile> {
        let account_id = self.require_parent()?;
        let nickname = validate(input, false)?;
        let id = uuid::Uuid::new_v4().to_string();
        let now = (self.clock)();
        {
            let mut guard = lock(&self.db);
            let db = guard.transaction()?;
            let count: i64 = db.query_row(
                "SELECT COUNT(*) FROM child_profiles WHERE account_id = ?1",
                [&account_id],
                |r| r.get(0),
            )?;
            if count >= MAX_PROFILES {
                return Err(Error::Invalid("You can have up to 10 profiles."));
            }
            db.execute(
                "INSERT INTO child_profiles (id, account_id, nickname, age, avatar, age_group, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![id, account_id, nickname, input.age, input.avatar, input.age_group, now],
            )
            .map_err(duplicate_nickname)?;
            sync::enqueue_profile(&db, &account_id, &id, now)?;
            db.commit()?;
        }
        self.profile(&account_id, &id)
    }

    pub fn update_profile(&self, id: &str, input: &ProfileInput) -> Result<Profile> {
        let account_id = self.require_parent()?;
        self.profile(&account_id, id)?;
        let now = (self.clock)();
        {
            let mut guard = lock(&self.db);
            let db = guard.transaction()?;
            let nickname = validate(input, rewards::owns_avatar(&db, id, &input.avatar)?)?;
            db.execute(
                "UPDATE child_profiles SET nickname = ?1, age = ?2, avatar = ?3, age_group = ?4,
                 revision = revision + 1 WHERE id = ?5 AND account_id = ?6",
                params![nickname, input.age, input.avatar, input.age_group, id, account_id],
            )
            .map_err(duplicate_nickname)?;
            sync::enqueue_profile(&db, &account_id, id, now)?;
            db.commit()?;
        }
        self.profile(&account_id, id)
    }

    /// Progress is removed with the profile (ON DELETE CASCADE).
    pub fn delete_profile(&self, id: &str) -> Result<()> {
        let account_id = self.require_parent()?;
        let now = (self.clock)();
        let mut guard = lock(&self.db);
        let db = guard.transaction()?;
        if db.execute("DELETE FROM child_profiles WHERE id = ?1 AND account_id = ?2", [id, &account_id])? == 1 {
            sync::enqueue(&db, &account_id, "profile-deleted", &serde_json::json!({ "profileId": id }), now)?;
        }
        db.commit()?;
        Ok(())
    }

    /// Hands the app to a child, which also locks the parent area.
    pub fn select_profile(&self, id: &str) -> Result<Child> {
        let account_id = self.account_id()?;
        if !self.has_pin(&account_id)? {
            return Err(Error::Invalid("A grown-up needs to create a PIN first."));
        }
        let profile = self.profile(&account_id, id)?;
        self.lock_parent();
        *lock(&self.active_profile) = Some(profile.id.clone());
        self.child(profile)
    }

    pub(super) fn active_child(&self) -> Result<Profile> {
        let account_id = self.account_id()?;
        let id = lock(&self.active_profile).clone().ok_or(Error::Invalid("Choose who is playing."))?;
        self.profile(&account_id, &id)
    }
}
