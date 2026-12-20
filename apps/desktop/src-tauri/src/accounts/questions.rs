//! The question bank. It ships inside the app and is copied into SQLite, so it can be
//! filtered by curriculum and age group without a network connection.

use super::*;

/// Written by scripts/make-questions.mjs.
const BANK: &str = include_str!("../../seed/questions.json");
/// Nigeria (NERDC), England, United States (Common Core and NGSS) and Cambridge Primary.
const CURRICULA: [&str; 4] = ["ng", "uk", "us", "cam"];

/// curriculum, subject, standard, age group, tier, question, answer, wrong answers, hint, why
#[derive(Deserialize)]
struct Row(String, String, String, String, i64, String, String, Vec<String>, String, String);

#[derive(Debug, Serialize)]
pub struct BankQuestion {
    pub tier: i64,
    /// The subject, which is also what progress is tracked by.
    pub topic: String,
    pub question: String,
    pub answer: String,
    pub wrong: Vec<String>,
    pub hint: String,
    pub why: String,
}

/// Loads the bank, or reloads it when a new version of the app brings a different one.
pub(super) fn seed(db: &Connection) -> Result<()> {
    let version = format!("{:x}", Sha256::digest(BANK.as_bytes()));
    let current: Option<String> = db
        .query_row("SELECT value FROM settings WHERE key = 'question_bank'", [], |r| r.get(0))
        .optional()?;
    if current.as_deref() == Some(version.as_str()) {
        return Ok(());
    }
    let rows: Vec<Row> = serde_json::from_str(BANK).map_err(|e| Error::Internal(e.to_string()))?;
    let tx = db.unchecked_transaction()?;
    tx.execute("DELETE FROM questions", [])?;
    {
        let mut insert = tx.prepare(
            "INSERT INTO questions (curriculum, subject, standard, band, tier, question, answer, wrong, hint, why)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        )?;
        for Row(curriculum, subject, standard, band, tier, question, answer, wrong, hint, why) in rows {
            let wrong = serde_json::to_string(&wrong).map_err(|e| Error::Internal(e.to_string()))?;
            insert.execute(params![curriculum, subject, standard, band, tier, question, answer, wrong, hint, why])?;
        }
    }
    tx.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('question_bank', ?1)", [version])?;
    tx.commit()?;
    Ok(())
}

fn chosen(db: &Connection, profile_id: &str) -> rusqlite::Result<Option<String>> {
    db.query_row("SELECT curriculum FROM child_curriculum WHERE profile_id = ?1", [profile_id], |r| r.get(0))
        .optional()
}

impl Core {
    /// Questions for the child who is playing. Without a chosen curriculum all of them are
    /// offered, each wording once.
    pub fn question_bank(&self, subjects: &[String]) -> Result<Vec<BankQuestion>> {
        let profile = self.active_child()?;
        let db = lock(&self.db);
        let curriculum = chosen(&db, &profile.id)?;
        // The order must not change between calls: a saved round is rebuilt from it.
        let mut statement = db.prepare(
            "SELECT tier, subject, question, answer, wrong, hint, why, MIN(id) AS first FROM questions
             WHERE band = ?1 AND (?2 IS NULL OR curriculum = ?2)
             GROUP BY question ORDER BY first",
        )?;
        let rows = statement.query_map(params![profile.age_group, curriculum], |r| {
            let wrong: String = r.get(4)?;
            Ok(BankQuestion {
                tier: r.get(0)?,
                topic: r.get(1)?,
                question: r.get(2)?,
                answer: r.get(3)?,
                wrong: serde_json::from_str(&wrong).unwrap_or_default(),
                hint: r.get(5)?,
                why: r.get(6)?,
            })
        })?;
        let mut found = rows.collect::<rusqlite::Result<Vec<_>>>()?;
        found.retain(|q| subjects.contains(&q.topic));
        Ok(found)
    }

    pub fn curriculum(&self, profile_id: &str) -> Result<Option<String>> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let db = lock(&self.db);
        Ok(chosen(&db, &profile.id)?)
    }

    /// None goes back to a mix of every curriculum.
    pub fn set_curriculum(&self, profile_id: &str, curriculum: Option<&str>) -> Result<()> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let db = lock(&self.db);
        match curriculum {
            None => db.execute("DELETE FROM child_curriculum WHERE profile_id = ?1", [&profile.id])?,
            Some(c) if CURRICULA.contains(&c) => db.execute(
                "INSERT OR REPLACE INTO child_curriculum (profile_id, curriculum) VALUES (?1, ?2)",
                [profile.id.as_str(), c],
            )?,
            Some(_) => return Err(Error::Invalid("Choose a curriculum from the list.")),
        };
        Ok(())
    }
}
