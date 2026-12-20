//! Points, badges, cosmetics and the rewards a parent sets up.
//!
//! Points live in an append-only ledger. Every entry has a (child, reason, reference) key that
//! is unique, so the same round, purchase or claim can never be counted twice.

use super::{sync, *};

/// (id, kind, price). The ids must match apps/desktop/src/components/Avatar.tsx.
pub(super) const SHOP: [(&str, &str, i64); 8] = [
    ("penguin", "avatar", 40),
    ("tiger", "avatar", 60),
    ("koala", "avatar", 80),
    ("unicorn", "avatar", 120),
    ("dragon", "avatar", 150),
    ("silver", "frame", 50),
    ("gold", "frame", 100),
    ("rainbow", "frame", 150),
];

const MAX_REWARDS: i64 = 10;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Badge {
    pub id: &'static str,
    pub earned: bool,
    pub current: i64,
    pub target: i64,
}

#[derive(Debug, Serialize)]
pub struct ShopItem {
    pub id: &'static str,
    pub kind: &'static str,
    pub price: i64,
    pub owned: bool,
}

#[derive(Debug, Serialize)]
pub struct Reward {
    pub id: String,
    pub title: String,
    pub cost: i64,
}

#[derive(Debug, Serialize)]
pub struct Claim {
    pub id: String,
    pub title: String,
    pub cost: i64,
    /// 'waiting', 'given' or 'returned'.
    pub status: String,
}

#[derive(Debug, Serialize)]
pub struct Rewards {
    /// Points still available to spend.
    pub balance: i64,
    pub badges: Vec<Badge>,
    pub shop: Vec<ShopItem>,
    pub rewards: Vec<Reward>,
    pub claims: Vec<Claim>,
}

pub(super) fn balance(db: &Connection, profile_id: &str) -> rusqlite::Result<i64> {
    db.query_row("SELECT COALESCE(SUM(amount), 0) FROM ledger WHERE profile_id = ?1", [profile_id], |r| r.get(0))
}

/// Everything ever earned; spending and refunds do not change it.
pub(super) fn earned(db: &Connection, profile_id: &str) -> rusqlite::Result<i64> {
    db.query_row(
        "SELECT COALESCE(SUM(amount), 0) FROM ledger WHERE profile_id = ?1 AND reason = 'round'",
        [profile_id],
        |r| r.get(0),
    )
}

/// The only way points change. Returns false if this entry already exists.
pub(super) fn post(
    db: &Connection,
    account_id: &str,
    profile_id: &str,
    amount: i64,
    reason: &str,
    reference: &str,
    now: i64,
) -> Result<bool> {
    let id = uuid::Uuid::new_v4().to_string();
    let added = db.execute(
        "INSERT OR IGNORE INTO ledger (id, profile_id, amount, reason, reference, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, profile_id, amount, reason, reference, now],
    )?;
    if added == 1 {
        let payload = serde_json::json!({ "profileId": profile_id, "amount": amount, "reason": reason });
        sync::enqueue(db, account_id, "points", &payload, now)?;
    }
    Ok(added == 1)
}

/// Badge definitions and how far a child is towards each.
pub(super) fn badges(db: &Connection, profile_id: &str) -> Result<Vec<Badge>> {
    let count = |sql: &str| db.query_row(sql, [profile_id], |r| r.get::<_, i64>(0));
    let rounds = count("SELECT COUNT(*) FROM rounds WHERE profile_id = ?1")?;
    let games = count("SELECT COUNT(DISTINCT game_id) FROM rounds WHERE profile_id = ?1")?;
    let perfect = count("SELECT COUNT(*) FROM rounds WHERE profile_id = ?1 AND stars = 3")?;
    let level = count("SELECT COALESCE(MAX(unlocked), 1) FROM game_progress WHERE profile_id = ?1")?;
    let points = earned(db, profile_id)?;
    let definitions = [
        ("first-game", rounds, 1),
        ("explorer", games, 3),
        ("all-rounder", games, 10),
        ("sharp-thinker", perfect, 5),
        ("climber", level, 3),
        ("star-collector", points, 100),
        ("treasure-hunter", points, 500),
    ];
    let mut statement = db.prepare("SELECT badge_id FROM badges WHERE profile_id = ?1")?;
    let held: Vec<String> = statement.query_map([profile_id], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
    Ok(definitions
        .into_iter()
        .map(|(id, current, target)| {
            // Once unlocked a badge is kept, even if the underlying numbers change.
            let earned = current >= target || held.iter().any(|h| h == id);
            Badge { id, earned, current: if earned { target } else { current.min(target) }, target }
        })
        .collect())
}

/// Stores newly met badges and returns their ids.
pub(super) fn award_badges(db: &Connection, profile_id: &str, now: i64) -> Result<Vec<&'static str>> {
    let mut new = Vec::new();
    for badge in badges(db, profile_id)?.into_iter().filter(|b| b.earned) {
        let added = db.execute(
            "INSERT OR IGNORE INTO badges (profile_id, badge_id, earned_at) VALUES (?1, ?2, ?3)",
            params![profile_id, badge.id, now],
        )?;
        if added == 1 {
            new.push(badge.id);
        }
    }
    Ok(new)
}

fn owns(db: &Connection, profile_id: &str, item: &str) -> rusqlite::Result<bool> {
    db.query_row(
        "SELECT EXISTS (SELECT 1 FROM unlocks WHERE profile_id = ?1 AND item_id = ?2)",
        [profile_id, item],
        |r| r.get(0),
    )
}

pub(super) fn owns_avatar(db: &Connection, profile_id: &str, item: &str) -> rusqlite::Result<bool> {
    Ok(SHOP.iter().any(|(id, kind, _)| *id == item && *kind == "avatar") && owns(db, profile_id, item)?)
}

fn rewards_and_claims(db: &Connection, profile_id: &str) -> Result<(Vec<Reward>, Vec<Claim>)> {
    let mut statement = db.prepare("SELECT id, title, cost FROM rewards WHERE profile_id = ?1 ORDER BY cost, title")?;
    let rewards = statement
        .query_map([profile_id], |r| Ok(Reward { id: r.get(0)?, title: r.get(1)?, cost: r.get(2)? }))?
        .collect::<rusqlite::Result<_>>()?;
    let mut statement = db.prepare(
        "SELECT id, title, cost, status FROM claims WHERE profile_id = ?1
         ORDER BY status = 'waiting' DESC, created_at DESC LIMIT 20",
    )?;
    let claims = statement
        .query_map([profile_id], |r| {
            Ok(Claim { id: r.get(0)?, title: r.get(1)?, cost: r.get(2)?, status: r.get(3)? })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok((rewards, claims))
}

fn overview(db: &Connection, profile_id: &str) -> Result<Rewards> {
    let shop = SHOP
        .iter()
        .map(|&(id, kind, price)| Ok(ShopItem { id, kind, price, owned: owns(db, profile_id, id)? }))
        .collect::<rusqlite::Result<_>>()?;
    let (rewards, claims) = rewards_and_claims(db, profile_id)?;
    Ok(Rewards { balance: balance(db, profile_id)?, badges: badges(db, profile_id)?, shop, rewards, claims })
}

impl Core {
    /// The selected child's achievements, shop and family rewards.
    pub fn rewards(&self) -> Result<Rewards> {
        let profile = self.active_child()?;
        overview(&lock(&self.db), &profile.id)
    }

    /// The same view for a parent.
    pub fn child_rewards(&self, profile_id: &str) -> Result<Rewards> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        overview(&lock(&self.db), &profile.id)
    }

    pub fn buy_item(&self, item_id: &str) -> Result<Rewards> {
        let account_id = self.account_id()?;
        let profile = self.active_child()?;
        let &(id, _, price) =
            SHOP.iter().find(|(id, ..)| *id == item_id).ok_or(Error::Invalid("That item is not in the shop."))?;
        let now = (self.clock)();
        let mut db = lock(&self.db);
        let transaction = db.transaction()?;
        // Buying something already owned is a no-op, so a double click costs nothing.
        if !owns(&transaction, &profile.id, id)? {
            if balance(&transaction, &profile.id)? < price {
                return Err(Error::Invalid("You need a few more points for that."));
            }
            post(&transaction, &account_id, &profile.id, -price, "purchase", id, now)?;
            transaction.execute("INSERT INTO unlocks (profile_id, item_id) VALUES (?1, ?2)", [&profile.id, id])?;
        }
        transaction.commit()?;
        overview(&db, &profile.id)
    }

    /// Wears an owned avatar or frame, or one of the free avatars. "none" removes the frame.
    pub fn equip_item(&self, item_id: &str) -> Result<Child> {
        let account_id = self.account_id()?;
        let profile = self.active_child()?;
        let now = (self.clock)();
        {
            let mut db = lock(&self.db);
            let transaction = db.transaction()?;
            let owned_frame = SHOP.iter().any(|(id, kind, _)| *id == item_id && *kind == "frame")
                && owns(&transaction, &profile.id, item_id)?;
            let column = if item_id == "none" || owned_frame {
                "frame"
            } else if profiles::AVATARS.contains(&item_id) || owns_avatar(&transaction, &profile.id, item_id)? {
                "avatar"
            } else {
                return Err(Error::Invalid("Unlock that first."));
            };
            let value = (item_id != "none").then_some(item_id);
            transaction.execute(
                &format!("UPDATE child_profiles SET {column} = ?1, revision = revision + 1 WHERE id = ?2"),
                params![value, profile.id],
            )?;
            sync::enqueue_profile(&transaction, &account_id, &profile.id, now)?;
            transaction.commit()?;
        }
        let fresh = self.active_child()?;
        self.child(fresh)
    }

    pub fn add_reward(&self, profile_id: &str, title: &str, cost: i64) -> Result<Rewards> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let title = title.trim();
        if title.is_empty() || title.chars().count() > 60 {
            return Err(Error::Invalid("Describe the reward in up to 60 characters."));
        }
        if !(10..=10_000).contains(&cost) {
            return Err(Error::Invalid("Choose a cost from 10 to 10000 points."));
        }
        let db = lock(&self.db);
        let count: i64 =
            db.query_row("SELECT COUNT(*) FROM rewards WHERE profile_id = ?1", [&profile.id], |r| r.get(0))?;
        if count >= MAX_REWARDS {
            return Err(Error::Invalid("You can set up to 10 rewards for each child."));
        }
        db.execute(
            "INSERT INTO rewards (id, profile_id, title, cost) VALUES (?1, ?2, ?3, ?4)",
            params![uuid::Uuid::new_v4().to_string(), profile.id, title, cost],
        )?;
        overview(&db, &profile.id)
    }

    /// Past claims keep their own title and cost, so removing a reward does not erase history.
    pub fn remove_reward(&self, profile_id: &str, reward_id: &str) -> Result<Rewards> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let db = lock(&self.db);
        db.execute("DELETE FROM rewards WHERE id = ?1 AND profile_id = ?2", [reward_id, &profile.id])?;
        overview(&db, &profile.id)
    }

    /// `claim_id` is made by the UI, so a repeated request cannot spend twice.
    pub fn claim_reward(&self, reward_id: &str, claim_id: &str) -> Result<Rewards> {
        let account_id = self.account_id()?;
        let profile = self.active_child()?;
        uuid::Uuid::parse_str(claim_id).map_err(|_| Error::Invalid("That request was not valid."))?;
        let now = (self.clock)();
        let mut db = lock(&self.db);
        let transaction = db.transaction()?;
        let repeated: bool = transaction.query_row(
            "SELECT EXISTS (SELECT 1 FROM claims WHERE id = ?1)",
            [claim_id],
            |r| r.get(0),
        )?;
        if !repeated {
            let (title, cost): (String, i64) = transaction
                .query_row(
                    "SELECT title, cost FROM rewards WHERE id = ?1 AND profile_id = ?2",
                    [reward_id, &profile.id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()?
                .ok_or(Error::Invalid("That reward is no longer there."))?;
            if balance(&transaction, &profile.id)? < cost {
                return Err(Error::Invalid("You need a few more points for that."));
            }
            post(&transaction, &account_id, &profile.id, -cost, "claim", claim_id, now)?;
            transaction.execute(
                "INSERT INTO claims (id, profile_id, title, cost, status, created_at)
                 VALUES (?1, ?2, ?3, ?4, 'waiting', ?5)",
                params![claim_id, profile.id, title, cost, now],
            )?;
        }
        transaction.commit()?;
        overview(&db, &profile.id)
    }

    /// The parent hands the reward over, or declines and returns the points.
    pub fn resolve_claim(&self, profile_id: &str, claim_id: &str, given: bool) -> Result<Rewards> {
        let account_id = self.require_parent()?;
        let profile = self.profile(&account_id, profile_id)?;
        let now = (self.clock)();
        let mut db = lock(&self.db);
        let transaction = db.transaction()?;
        let cost: Option<i64> = transaction
            .query_row(
                "SELECT cost FROM claims WHERE id = ?1 AND profile_id = ?2 AND status = 'waiting'",
                [claim_id, &profile.id],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(cost) = cost {
            let status = if given { "given" } else { "returned" };
            transaction.execute("UPDATE claims SET status = ?1 WHERE id = ?2", [status, claim_id])?;
            if !given {
                post(&transaction, &account_id, &profile.id, cost, "refund", claim_id, now)?;
            }
        }
        transaction.commit()?;
        overview(&db, &profile.id)
    }
}
