//! Progress, rewards and the learning engine's persistent half: levels, topic mastery,
//! parent reports and which games each child may play.

use std::collections::BTreeMap;

use super::{controls, profiles::Profile, rewards, sync, *};

const MAX_LEVEL: i64 = 5;
const MAX_STATE_BYTES: usize = 32 * 1024;
const MAX_ANSWERS: usize = 20;
/// Recent answers considered when choosing topics to practise.
const RECENT: i64 = 200;
const WEEK: i64 = 7 * 24 * 60 * 60;

/// One challenge, as judged by the game.
#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Answer {
    pub topic: String,
    /// Solved without a wrong attempt.
    pub correct: bool,
    pub hint_used: bool,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Level {
    /// Where the adaptive engine suggests playing next.
    pub level: i64,
    /// The highest level reached; any level up to this can be replayed.
    pub unlocked: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Child {
    pub profile: Profile,
    /// Everything ever earned.
    pub points: i64,
    /// Points left to spend.
    pub balance: i64,
    pub badges: Vec<&'static str>,
    pub resumable: Vec<String>,
    pub levels: BTreeMap<String, Level>,
    pub weak_topics: Vec<String>,
    pub disabled: Vec<String>,
    pub settings: controls::Settings,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Finished {
    pub child: Child,
    pub stars: i64,
    pub next_level: i64,
    pub new_badges: Vec<&'static str>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct TopicScore {
    pub topic: String,
    pub correct: i64,
    pub total: i64,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct WeekScore {
    /// Unix seconds at the Monday the week began (UTC).
    pub start: i64,
    pub correct: i64,
    pub total: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub topics: Vec<TopicScore>,
    pub weeks: Vec<WeekScore>,
    pub disabled: Vec<String>,
    pub disabled_categories: Vec<String>,
    pub games: Vec<controls::GameTime>,
    pub days: Vec<controls::DayTime>,
    pub settings: controls::Settings,
}

/// Game ids and topics are short slugs.
fn check_slug(value: &str) -> Result<()> {
    let ok = (1..=40).contains(&value.len())
        && value.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if ok {
        Ok(())
    } else {
        Err(Error::Invalid("Unknown game."))
    }
}

/// "Independent" answers (right first time, no hint) drive difficulty and mastery.
const INDEPENDENT: &str = "SUM(correct = 1 AND hint_used = 0)";

fn strings(db: &Connection, sql: &str, profile_id: &str) -> Result<Vec<String>> {
    let mut statement = db.prepare(sql)?;
    let values = statement.query_map([profile_id], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
    Ok(values)
}

impl Core {
    fn playable(&self, game_id: &str) -> Result<Profile> {
        check_slug(game_id)?;
        let profile = self.active_child()?;
        if controls::blocked_by_parent(&lock(&self.db), &profile.id)?.iter().any(|g| g == game_id) {
            return Err(Error::Invalid("A grown-up has turned this game off."));
        }
        Ok(profile)
    }

    pub(super) fn child(&self, profile: Profile) -> Result<Child> {
        let db = lock(&self.db);
        let points = rewards::earned(&db, &profile.id)?;
        let balance = rewards::balance(&db, &profile.id)?;
        let resumable = strings(
            &db,
            "SELECT game_id FROM game_progress WHERE profile_id = ?1 AND saved_state IS NOT NULL ORDER BY game_id",
            &profile.id,
        )?;
        let mut statement =
            db.prepare("SELECT game_id, level, unlocked FROM game_progress WHERE profile_id = ?1")?;
        let settings = controls::settings(&db, &profile.id)?;
        let cap = settings.max_level;
        let levels = statement
            .query_map([&profile.id], |r| {
                let (level, unlocked): (i64, i64) = (r.get(1)?, r.get(2)?);
                Ok((r.get(0)?, Level { level: level.min(cap), unlocked: unlocked.min(cap) }))
            })?
            .collect::<rusqlite::Result<_>>()?;
        let weak_topics = strings(
            &db,
            &format!(
                "SELECT topic FROM (SELECT topic, correct, hint_used FROM answers
                   WHERE profile_id = ?1 ORDER BY id DESC LIMIT {RECENT})
                 GROUP BY topic HAVING COUNT(*) >= 3 AND {INDEPENDENT} * 5 < COUNT(*) * 3 ORDER BY topic"
            ),
            &profile.id,
        )?;
        let disabled = controls::hidden_games(&db, &profile.id)?;
        let badges = rewards::badges(&db, &profile.id)?.into_iter().filter(|b| b.earned).map(|b| b.id).collect();
        Ok(Child { profile, points, balance, badges, resumable, levels, weak_topics, disabled, settings })
    }

    /// Starting a game also respects the administrators' switch. Saving and finishing do not, so
    /// a change arriving mid-round never costs a child their work.
    pub fn game_state(&self, game_id: &str) -> Result<Option<String>> {
        let profile = self.playable(game_id)?;
        if controls::is_unavailable(&lock(&self.db), game_id)? {
            return Err(Error::Invalid("This game is taking a break."));
        }
        let state = lock(&self.db)
            .query_row(
                "SELECT saved_state FROM game_progress WHERE profile_id = ?1 AND game_id = ?2",
                [&profile.id, game_id],
                |r| r.get::<_, Option<String>>(0),
            )
            .optional()?;
        Ok(state.flatten())
    }

    pub fn save_game_state(&self, game_id: &str, state: &str) -> Result<()> {
        if state.len() > MAX_STATE_BYTES {
            return Err(Error::Invalid("This game is too big to save."));
        }
        let profile = self.playable(game_id)?;
        lock(&self.db).execute(
            "INSERT INTO game_progress (profile_id, game_id, saved_state) VALUES (?1, ?2, ?3)
             ON CONFLICT (profile_id, game_id) DO UPDATE SET saved_state = ?3",
            [&profile.id, game_id, state],
        )?;
        Ok(())
    }

    /// Records a completed level: rewards it, updates mastery and picks the next level.
    /// `round_id` is made by the UI when the round starts, so a result sent again (after a crash
    /// or a double click) is rewarded only once.
    pub fn finish_game(&self, game_id: &str, round_id: &str, level: i64, answers: &[Answer]) -> Result<Finished> {
        let account_id = self.account_id()?;
        let profile = self.playable(game_id)?;
        uuid::Uuid::parse_str(round_id).map_err(|_| Error::Invalid("That result could not be saved."))?;
        if answers.is_empty() || answers.len() > MAX_ANSWERS {
            return Err(Error::Invalid("That result could not be saved."));
        }
        for answer in answers {
            check_slug(&answer.topic)?;
        }

        let independent = answers.iter().filter(|a| a.correct && !a.hint_used).count();
        let percent = independent * 100 / answers.len();
        let stars = match percent {
            80.. => 3,
            50.. => 2,
            _ => 1,
        };
        let now = (self.clock)();
        let next_level;
        let new_badges;
        {
            let mut db = lock(&self.db);
            let transaction = db.transaction()?;
            let repeated: Option<(String, i64, i64)> = transaction
                .query_row("SELECT profile_id, stars, next_level FROM rounds WHERE id = ?1", [round_id], |r| {
                    Ok((r.get(0)?, r.get(1)?, r.get(2)?))
                })
                .optional()?;
            if let Some((owner, stars, next_level)) = repeated {
                if owner != profile.id {
                    return Err(Error::Invalid("That result could not be saved."));
                }
                drop(transaction);
                drop(db);
                return Ok(Finished { child: self.child(profile)?, stars, next_level, new_badges: Vec::new() });
            }
            let unlocked: i64 = transaction
                .query_row(
                    "SELECT unlocked FROM game_progress WHERE profile_id = ?1 AND game_id = ?2",
                    [&profile.id, game_id],
                    |r| r.get(0),
                )
                .optional()?
                .unwrap_or(1);
            if !(1..=unlocked).contains(&level) {
                return Err(Error::Invalid("That level is not unlocked yet."));
            }
            next_level = match percent {
                80.. => (level + 1).min(MAX_LEVEL),
                50.. => level,
                _ => (level - 1).max(1),
            }
            .min(controls::settings(&transaction, &profile.id)?.max_level);
            transaction.execute(
                "INSERT INTO game_progress (profile_id, game_id, points, plays, level, unlocked)
                 VALUES (?1, ?2, ?3, 1, ?4, ?5)
                 ON CONFLICT (profile_id, game_id) DO UPDATE
                 SET plays = plays + 1, level = ?4, unlocked = ?5, saved_state = NULL",
                params![profile.id, game_id, stars * 10, next_level, unlocked.max(next_level)],
            )?;
            for answer in answers {
                transaction.execute(
                    "INSERT INTO answers (profile_id, game_id, topic, correct, hint_used, answered_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![profile.id, game_id, answer.topic, answer.correct, answer.hint_used, now],
                )?;
            }
            transaction.execute(
                "INSERT INTO rounds (id, profile_id, game_id, stars, next_level, finished_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![round_id, profile.id, game_id, stars, next_level, now],
            )?;
            let payload = serde_json::json!({
                "profileId": profile.id, "gameId": game_id, "level": level, "stars": stars,
                "answers": answers.len(), "independent": independent,
            });
            sync::enqueue(&transaction, &account_id, "round", &payload, now)?;
            rewards::post(&transaction, &account_id, &profile.id, stars * 10, "round", round_id, now)?;
            new_badges = rewards::award_badges(&transaction, &profile.id, now)?;
            transaction.commit()?;
        }
        Ok(Finished { child: self.child(profile)?, stars, next_level, new_badges })
    }

    pub fn set_game_enabled(&self, profile_id: &str, game_id: &str, enabled: bool) -> Result<()> {
        let account_id = self.require_parent()?;
        check_slug(game_id)?;
        let profile = self.profile(&account_id, profile_id)?;
        let sql = if enabled {
            "DELETE FROM disabled_games WHERE profile_id = ?1 AND game_id = ?2"
        } else {
            "INSERT OR IGNORE INTO disabled_games (profile_id, game_id) VALUES (?1, ?2)"
        };
        lock(&self.db).execute(sql, [&profile.id, game_id])?;
        Ok(())
    }

    /// Strengths, gaps and the trend over the last eight weeks.
    pub fn learning_report(&self, profile_id: &str) -> Result<Report> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let (games, days) = self.time_spent(&profile.id)?;
        let since = (self.clock)() - 8 * WEEK;
        let db = lock(&self.db);

        let mut statement = db.prepare(&format!(
            "SELECT topic, {INDEPENDENT}, COUNT(*) FROM answers WHERE profile_id = ?1 GROUP BY topic ORDER BY topic"
        ))?;
        let topics = statement
            .query_map([&profile.id], |r| Ok(TopicScore { topic: r.get(0)?, correct: r.get(1)?, total: r.get(2)? }))?
            .collect::<rusqlite::Result<_>>()?;

        // 1 January 1970 was a Thursday, so shift by three days to start weeks on Monday.
        let mut statement = db.prepare(&format!(
            "SELECT (answered_at + 259200) / {WEEK} * {WEEK} - 259200 AS start, {INDEPENDENT}, COUNT(*)
             FROM answers WHERE profile_id = ?1 AND answered_at >= ?2 GROUP BY start ORDER BY start"
        ))?;
        let weeks = statement
            .query_map(params![profile.id, since], |r| {
                Ok(WeekScore { start: r.get(0)?, correct: r.get(1)?, total: r.get(2)? })
            })?
            .collect::<rusqlite::Result<_>>()?;

        let disabled = strings(
            &db,
            "SELECT game_id FROM disabled_games WHERE profile_id = ?1 ORDER BY game_id",
            &profile.id,
        )?;
        let disabled_categories = controls::disabled_categories(&db, &profile.id)?;
        let settings = controls::settings(&db, &profile.id)?;
        Ok(Report { topics, weeks, disabled, disabled_categories, games, days, settings })
    }
}
