//! Parental controls: per-child settings, screen time, allowed games, reports and privacy.
//! Everything here is local; changing anything needs the parent PIN.

use super::{sync, *};

const DAY: i64 = 86_400;
/// Time between two ticks that still counts as play; longer gaps mean the app was not in use.
const MAX_TICK: i64 = 30;
/// A pause this long starts a new session.
const SESSION_GAP: i64 = 300;

/// Every game and its category. A UI test checks this matches games/registry.ts.
const GAME_CATEGORIES: [(&str, &str); 18] = [
    ("number-quest", "Mathematics World"),
    ("math-master", "Mathematics World"),
    ("algebra-adventure", "Mathematics World"),
    ("word-builder", "Language and Vocabulary"),
    ("phonics-fun", "Language and Vocabulary"),
    ("story-detective", "Language and Vocabulary"),
    ("science-explorer", "Science and Discovery"),
    ("animal-kingdom", "Science and Discovery"),
    ("space-mission", "Science and Discovery"),
    ("memory-challenge", "Brain Training and Logic"),
    ("logic-master", "Brain Training and Logic"),
    ("maze-adventure", "Brain Training and Logic"),
    ("code-robot", "Coding and Technology"),
    ("debugging-detective", "Coding and Technology"),
    ("pattern-genius", "Coding and Technology"),
    ("world-explorer", "General Knowledge and Creativity"),
    ("quiz-champion", "General Knowledge and Creativity"),
    ("creative-studio", "General Knowledge and Creativity"),
];

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// None means no limit.
    pub daily_minutes: Option<i64>,
    pub max_level: i64,
    /// Volumes from 0 to 100.
    pub sound: i64,
    pub music: i64,
}

impl Default for Settings {
    fn default() -> Self {
        Self { daily_minutes: None, max_level: 5, sound: 70, music: 0 }
    }
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PlayStatus {
    pub used_seconds: i64,
    /// None means no limit today.
    pub remaining_seconds: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameTime {
    /// Empty for time spent choosing games.
    pub game_id: String,
    pub seconds: i64,
    pub rounds: i64,
}

#[derive(Debug, Serialize)]
pub struct DayTime {
    /// Days since 1970 in the computer's own time zone.
    pub day: i64,
    pub seconds: i64,
}

pub(super) fn settings(db: &Connection, profile_id: &str) -> rusqlite::Result<Settings> {
    let found = db
        .query_row(
            "SELECT daily_minutes, max_level, sound, music FROM child_settings WHERE profile_id = ?1",
            [profile_id],
            |r| Ok(Settings { daily_minutes: r.get(0)?, max_level: r.get(1)?, sound: r.get(2)?, music: r.get(3)? }),
        )
        .optional()?;
    Ok(found.unwrap_or_default())
}

pub(super) fn disabled_categories(db: &Connection, profile_id: &str) -> rusqlite::Result<Vec<String>> {
    let mut statement =
        db.prepare("SELECT category FROM disabled_categories WHERE profile_id = ?1 ORDER BY category")?;
    let values = statement.query_map([profile_id], |r| r.get(0))?.collect();
    values
}

/// Games switched off for every family by the service's administrators.
fn unavailable(db: &Connection) -> rusqlite::Result<Vec<String>> {
    let stored: Option<String> = db
        .query_row("SELECT value FROM settings WHERE key = 'unavailable-games'", [], |r| r.get(0))
        .optional()?;
    Ok(stored.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default())
}

/// Games the parent has turned off for this child, one by one or by category.
pub(super) fn blocked_by_parent(db: &Connection, profile_id: &str) -> rusqlite::Result<Vec<String>> {
    let mut statement = db.prepare("SELECT game_id FROM disabled_games WHERE profile_id = ?1")?;
    let mut blocked: Vec<String> =
        statement.query_map([profile_id], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
    let categories = disabled_categories(db, profile_id)?;
    blocked.extend(
        GAME_CATEGORIES.iter().filter(|(_, c)| categories.iter().any(|x| x == c)).map(|(g, _)| g.to_string()),
    );
    blocked.sort();
    blocked.dedup();
    Ok(blocked)
}

/// Everything the child should not be offered.
pub(super) fn hidden_games(db: &Connection, profile_id: &str) -> rusqlite::Result<Vec<String>> {
    let mut hidden = blocked_by_parent(db, profile_id)?;
    hidden.extend(unavailable(db)?);
    hidden.sort();
    hidden.dedup();
    Ok(hidden)
}

pub(super) fn is_unavailable(db: &Connection, game_id: &str) -> rusqlite::Result<bool> {
    Ok(unavailable(db)?.iter().any(|g| g == game_id))
}

pub(super) fn store_unavailable(db: &Connection, games: &[String]) -> Result<()> {
    let value = serde_json::to_string(games).map_err(|e| Error::Internal(e.to_string()))?;
    db.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('unavailable-games', ?1)", [value])?;
    Ok(())
}

/// The calendar day where the computer is. The offset comes from the UI, clamped to real zones.
fn local_day(now: i64, utc_offset_minutes: i64) -> i64 {
    (now + utc_offset_minutes.clamp(-14 * 60, 14 * 60) * 60).div_euclid(DAY)
}

fn play_status(db: &Connection, profile_id: &str, day: i64) -> Result<PlayStatus> {
    let used: i64 = db.query_row(
        "SELECT COALESCE(SUM(seconds), 0) FROM play_time WHERE profile_id = ?1 AND day = ?2",
        params![profile_id, day],
        |r| r.get(0),
    )?;
    let extra: i64 = db.query_row(
        "SELECT COALESCE(SUM(minutes), 0) FROM extra_time WHERE profile_id = ?1 AND day = ?2",
        params![profile_id, day],
        |r| r.get(0),
    )?;
    let remaining = settings(db, profile_id)?.daily_minutes.map(|m| ((m + extra) * 60 - used).max(0));
    Ok(PlayStatus { used_seconds: used, remaining_seconds: remaining })
}

/// Queues finished play sessions for the parent's account, if sharing is allowed.
fn queue_sessions(db: &Connection, ended_before: i64, now: i64) -> Result<()> {
    let mut statement = db.prepare(
        "SELECT s.id, s.profile_id, s.seconds, p.account_id FROM play_sessions s
         JOIN child_profiles p ON p.id = s.profile_id WHERE s.sent = 0 AND s.last_at < ?1",
    )?;
    let ended: Vec<(String, String, i64, String)> = statement
        .query_map([ended_before], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
        .collect::<rusqlite::Result<_>>()?;
    for (id, profile_id, seconds, account_id) in ended {
        if seconds > 0 {
            let payload = serde_json::json!({ "profileId": profile_id, "seconds": seconds });
            sync::enqueue(db, &account_id, "session", &payload, now)?;
        }
        db.execute("UPDATE play_sessions SET sent = 1 WHERE id = ?1", [&id])?;
    }
    Ok(())
}

/// Stops a spreadsheet treating a value as a formula, and quotes it.
fn csv_cell(value: &str) -> String {
    let safe = if value.starts_with(['=', '+', '-', '@', '\t', '\r']) { format!("'{value}") } else { value.into() };
    format!("\"{}\"", safe.replace('"', "\"\""))
}

/// A plain text PDF, enough for a printable report and free of extra dependencies.
/// Characters outside Latin-1 are shown as '?'.
fn text_pdf(lines: &[String]) -> Vec<u8> {
    let pages: Vec<&[String]> = lines.chunks(48).collect();
    let mut objects: Vec<Vec<u8>> = vec![
        b"<< /Type /Catalog /Pages 2 0 R >>".to_vec(),
        Vec::new(), // The page list, filled in below.
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>".to_vec(),
    ];
    let mut kids = Vec::new();
    for page in pages {
        let mut content = b"BT /F1 11 Tf 15 TL 50 790 Td\n".to_vec();
        for line in page {
            content.push(b'(');
            for c in line.chars() {
                match c {
                    '(' | ')' | '\\' => content.extend([b'\\', c as u8]),
                    ' '..='~' | '\u{a0}'..='\u{ff}' => content.push(c as u32 as u8),
                    _ => content.push(b'?'),
                }
            }
            content.extend(b") Tj T*\n");
        }
        content.extend(b"ET");
        let id = objects.len() + 1;
        kids.push(format!("{id} 0 R"));
        objects.push(
            format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {} 0 R \
                 /Resources << /Font << /F1 3 0 R >> >> >>",
                id + 1
            )
            .into_bytes(),
        );
        let mut stream = format!("<< /Length {} >>\nstream\n", content.len()).into_bytes();
        stream.extend(content);
        stream.extend(b"\nendstream");
        objects.push(stream);
    }
    objects[1] = format!("<< /Type /Pages /Kids [{}] /Count {} >>", kids.join(" "), kids.len()).into_bytes();

    let mut pdf = b"%PDF-1.4\n".to_vec();
    let mut offsets = Vec::new();
    for (index, object) in objects.iter().enumerate() {
        offsets.push(pdf.len());
        pdf.extend(format!("{} 0 obj\n", index + 1).into_bytes());
        pdf.extend(object);
        pdf.extend(b"\nendobj\n");
    }
    let xref = pdf.len();
    pdf.extend(format!("xref\n0 {}\n0000000000 65535 f \n", objects.len() + 1).into_bytes());
    for offset in offsets {
        pdf.extend(format!("{offset:010} 00000 n \n").into_bytes());
    }
    pdf.extend(
        format!("trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n", objects.len() + 1).into_bytes(),
    );
    pdf
}

impl Core {
    /// Counts time on a child's screens. The UI calls this every few seconds while in use.
    pub fn play_tick(&self, game_id: Option<&str>, utc_offset_minutes: i64) -> Result<PlayStatus> {
        let profile = self.active_child()?;
        let game_id = game_id.filter(|g| GAME_CATEGORIES.iter().any(|(id, _)| id == g)).unwrap_or("");
        let now = (self.clock)();
        let day = local_day(now, utc_offset_minutes);
        let elapsed = {
            let mut last = lock(&self.last_tick);
            let elapsed = match &*last {
                Some((id, at)) if *id == profile.id && (1..=MAX_TICK).contains(&(now - at)) => now - at,
                _ => 0,
            };
            *last = Some((profile.id.clone(), now));
            elapsed
        };
        let mut db = lock(&self.db);
        let transaction = db.transaction()?;
        if elapsed > 0 {
            transaction.execute(
                "INSERT INTO play_time (profile_id, day, game_id, seconds) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT (profile_id, day, game_id) DO UPDATE SET seconds = seconds + ?4",
                params![profile.id, day, game_id, elapsed],
            )?;
        }
        let continued = transaction.execute(
            "UPDATE play_sessions SET seconds = seconds + ?1, last_at = ?2
             WHERE profile_id = ?3 AND sent = 0 AND last_at >= ?4",
            params![elapsed, now, profile.id, now - SESSION_GAP],
        )?;
        if continued == 0 {
            queue_sessions(&transaction, now - SESSION_GAP, now)?;
            transaction.execute(
                "INSERT INTO play_sessions (id, profile_id, started_at, last_at, seconds) VALUES (?1, ?2, ?3, ?3, ?4)",
                params![uuid::Uuid::new_v4().to_string(), profile.id, now, elapsed],
            )?;
        }
        let status = play_status(&transaction, &profile.id, day)?;
        transaction.commit()?;
        Ok(status)
    }

    pub(super) fn close_idle_sessions(&self) -> Result<()> {
        let now = (self.clock)();
        let mut db = lock(&self.db);
        let transaction = db.transaction()?;
        queue_sessions(&transaction, now - SESSION_GAP, now)?;
        transaction.commit()?;
        Ok(())
    }

    pub fn save_settings(&self, profile_id: &str, new: &Settings) -> Result<()> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let valid = new.daily_minutes.map_or(true, |m| (5..=600).contains(&m))
            && (1..=5).contains(&new.max_level)
            && (0..=100).contains(&new.sound)
            && (0..=100).contains(&new.music);
        if !valid {
            return Err(Error::Invalid("Choose a daily limit from 5 to 600 minutes."));
        }
        lock(&self.db).execute(
            "INSERT OR REPLACE INTO child_settings (profile_id, daily_minutes, max_level, sound, music)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![profile.id, new.daily_minutes, new.max_level, new.sound, new.music],
        )?;
        Ok(())
    }

    pub fn set_category_enabled(&self, profile_id: &str, category: &str, enabled: bool) -> Result<()> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        if !GAME_CATEGORIES.iter().any(|(_, c)| *c == category) {
            return Err(Error::Invalid("Unknown category."));
        }
        let sql = if enabled {
            "DELETE FROM disabled_categories WHERE profile_id = ?1 AND category = ?2"
        } else {
            "INSERT OR IGNORE INTO disabled_categories (profile_id, category) VALUES (?1, ?2)"
        };
        lock(&self.db).execute(sql, [&profile.id, category])?;
        Ok(())
    }

    /// Lets a child carry on for a while today.
    pub fn grant_extra_time(&self, profile_id: &str, utc_offset_minutes: i64) -> Result<()> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let day = local_day((self.clock)(), utc_offset_minutes);
        let db = lock(&self.db);
        // If play ran past the limit, the extra time starts from now rather than from the limit.
        let over = match settings(&db, &profile.id)?.daily_minutes {
            Some(limit) => {
                let used = play_status(&db, &profile.id, day)?.used_seconds;
                let extra: i64 = db.query_row(
                    "SELECT COALESCE(SUM(minutes), 0) FROM extra_time WHERE profile_id = ?1 AND day = ?2",
                    params![profile.id, day],
                    |r| r.get(0),
                )?;
                (used / 60 - limit - extra).max(0)
            }
            None => 0,
        };
        db.execute(
            "INSERT INTO extra_time (profile_id, day, minutes) VALUES (?1, ?2, ?3)
             ON CONFLICT (profile_id, day) DO UPDATE SET minutes = minutes + ?3",
            params![profile.id, day, 15 + over],
        )?;
        Ok(())
    }

    /// Time spent by game over the last 30 days, and by day over the last seven.
    pub(super) fn time_spent(&self, profile_id: &str) -> Result<(Vec<GameTime>, Vec<DayTime>)> {
        let today = (self.clock)() / DAY;
        let db = lock(&self.db);
        let mut statement = db.prepare(
            "SELECT game_id, SUM(seconds),
                    (SELECT COUNT(*) FROM rounds r WHERE r.profile_id = ?1 AND r.game_id = t.game_id
                       AND r.finished_at >= ?3)
             FROM play_time t WHERE profile_id = ?1 AND day >= ?2 GROUP BY game_id ORDER BY SUM(seconds) DESC",
        )?;
        let games = statement
            .query_map(params![profile_id, today - 30, (today - 30) * DAY], |r| {
                Ok(GameTime { game_id: r.get(0)?, seconds: r.get(1)?, rounds: r.get(2)? })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let mut statement = db.prepare(
            "SELECT day, SUM(seconds) FROM play_time WHERE profile_id = ?1 AND day >= ?2 GROUP BY day ORDER BY day",
        )?;
        let days = statement
            .query_map(params![profile_id, today - 6], |r| Ok(DayTime { day: r.get(0)?, seconds: r.get(1)? }))?
            .collect::<rusqlite::Result<_>>()?;
        Ok((games, days))
    }

    /// Writes the learning report into `folder` as 'csv' or 'pdf' and returns the file's path.
    pub fn export_report(&self, profile_id: &str, format: &str, folder: &Path) -> Result<String> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let report = self.learning_report(profile_id)?;
        let percent = |correct: i64, total: i64| correct * 100 / total.max(1);
        let title = |id: &str| if id.is_empty() { "Choosing games".to_string() } else { id.replace('-', " ") };

        let mut rows: Vec<[String; 3]> = Vec::new();
        for t in &report.topics {
            rows.push(["Topic".into(), title(&t.topic), format!("{}% of {}", percent(t.correct, t.total), t.total)]);
        }
        for g in &report.games {
            rows.push([
                "Game (30 days)".into(),
                title(&g.game_id),
                format!("{} minutes, {} rounds", (g.seconds + 59) / 60, g.rounds),
            ]);
        }
        for d in &report.days {
            rows.push(["Day".into(), date(d.day), format!("{} minutes", (d.seconds + 59) / 60)]);
        }

        let bytes = match format {
            "csv" => {
                let mut text = String::from("\u{feff}Section,Name,Result\r\n");
                text.push_str(&format!("\"Child\",{},\"\"\r\n", csv_cell(&profile.nickname)));
                for row in &rows {
                    text.push_str(&row.iter().map(|c| csv_cell(c)).collect::<Vec<_>>().join(","));
                    text.push_str("\r\n");
                }
                text.into_bytes()
            }
            "pdf" => {
                let mut lines = vec![
                    format!("Learning report for {}", profile.nickname),
                    format!("Created {} (UTC)", date((self.clock)() / DAY)),
                    "Percentages are answers right first time without a hint.".into(),
                    String::new(),
                ];
                lines.extend(rows.iter().map(|[section, name, result]| format!("{section}: {name} - {result}")));
                text_pdf(&lines)
            }
            _ => return Err(Error::Invalid("Choose CSV or PDF.")),
        };

        // The nickname is not used in the file name: it could contain characters a path cannot.
        let path = folder.join(format!("learning-report-{}.{format}", (self.clock)()));
        std::fs::write(&path, bytes).map_err(|e| Error::Internal(e.to_string()))?;
        Ok(path.to_string_lossy().into_owned())
    }

    /// Whether children's details and results are uploaded. Off until a parent turns it on.
    pub fn sharing(&self) -> Result<bool> {
        let account_id = self.require_parent()?;
        Ok(lock(&self.db).query_row("SELECT share_children FROM accounts WHERE id = ?1", [account_id], |r| r.get(0))?)
    }

    /// Turning sharing off also asks the cloud to erase what it holds about the children.
    pub fn set_sharing(&self, share: bool) -> Result<()> {
        let account_id = self.require_parent()?;
        if self.sharing()? == share {
            return Ok(());
        }
        let now = (self.clock)();
        let mut db = lock(&self.db);
        let transaction = db.transaction()?;
        transaction.execute("UPDATE accounts SET share_children = ?1 WHERE id = ?2", params![share, account_id])?;
        if share {
            let ids: Vec<String> = transaction
                .prepare("SELECT id FROM child_profiles WHERE account_id = ?1")?
                .query_map([&account_id], |r| r.get(0))?
                .collect::<rusqlite::Result<_>>()?;
            for id in ids {
                transaction.execute("UPDATE child_profiles SET revision = revision + 1 WHERE id = ?1", [&id])?;
                sync::enqueue_profile(&transaction, &account_id, &id, now)?;
            }
        } else {
            transaction.execute(
                "DELETE FROM sync_queue WHERE account_id = ?1 AND kind != 'profile-deleted'",
                [&account_id],
            )?;
            sync::enqueue(&transaction, &account_id, "forget-children", &serde_json::json!({}), now)?;
        }
        transaction.commit()?;
        Ok(())
    }

    /// Erases the parent account and everything about its children from this computer, and
    /// queues the removal of the cloud copy for when there is a connection.
    pub fn delete_account(&self, password: &str) -> Result<()> {
        let account_id = self.require_parent()?;
        let stored = self.find("id", &account_id)?.ok_or(Error::SignedOut)?;
        if stored.locked_until > (self.clock)() {
            return Err(Error::Locked(stored.locked_until - (self.clock)()));
        }
        if !verify_password(password, &stored.password_hash) {
            self.record_failed_password(&account_id, stored.failed_attempts)?;
            return Err(Error::Invalid("That password is not right."));
        }
        let _guard = lock(&self.syncing);
        let token = self.secrets.get(&token_key(&account_id))?;
        if let Some(token) = &token {
            self.secrets.set(&deletion_key(&account_id), token)?;
        }
        {
            let mut db = lock(&self.db);
            let transaction = db.transaction()?;
            if token.is_some() {
                transaction.execute("INSERT OR IGNORE INTO cloud_deletions (account_id) VALUES (?1)", [&account_id])?;
            }
            transaction.execute("DELETE FROM accounts WHERE id = ?1", [&account_id])?;
            transaction.commit()?;
        }
        self.secrets.delete(&token_key(&account_id))?;
        self.forget_trusted_session()?;
        *lock(&self.session) = None;
        *lock(&self.active_profile) = None;
        *lock(&self.pending_link) = None;
        // So the cloud copy is removed at the worker's next tick.
        lock(&self.connectivity).remove(&account_id);
        self.lock_parent();
        self.purge_copies();
        Ok(())
    }

    /// Deleted data must not survive in the backup or in a set-aside damaged file.
    fn purge_copies(&self) {
        let Some(path) = &self.path else { return };
        let db = lock(&self.db);
        // Failures here leave older copies behind, so remove them before writing a new one.
        let _ = std::fs::remove_file(path.with_extension("backup"));
        if let (Some(folder), Some(stem)) = (path.parent(), path.file_stem()) {
            let damaged = format!("{}.damaged-", stem.to_string_lossy());
            for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
                if entry.file_name().to_string_lossy().starts_with(&damaged) {
                    let _ = std::fs::remove_file(entry.path());
                }
            }
        }
        let _ = db.execute_batch("VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
        let _ = db.execute("VACUUM INTO ?1", [path.with_extension("backup").to_string_lossy()]);
    }
}

/// yyyy-mm-dd for a day number (Howard Hinnant's civil-from-days algorithm).
fn date(day: i64) -> String {
    let z = day + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    format!("{:04}-{m:02}-{d:02}", yoe + era * 400 + i64::from(m <= 2))
}
