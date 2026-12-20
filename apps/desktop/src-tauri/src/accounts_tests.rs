use std::sync::{
    atomic::{AtomicI64, Ordering},
    Arc,
};

use super::*;
use crate::cloud::{DeviceLink, Event, Heartbeat, Installation, PushResult, Registration};

#[derive(Default, Clone)]
struct MemorySecrets(Arc<Mutex<HashMap<String, String>>>);

impl SecretStore for MemorySecrets {
    fn get(&self, key: &str) -> Result<Option<String>> {
        Ok(lock(&self.0).get(key).cloned())
    }
    fn set(&self, key: &str, value: &str) -> Result<()> {
        lock(&self.0).insert(key.into(), value.into());
        Ok(())
    }
    fn delete(&self, key: &str) -> Result<()> {
        lock(&self.0).remove(key);
        Ok(())
    }
}

#[derive(Default)]
struct Server {
    online: bool,
    calls: usize,
    /// Event id -> event: the cloud keeps one copy however often it is sent.
    events: HashMap<String, Event>,
    /// Accept the upload but lose the reply.
    drop_replies: bool,
    reject_kind: Option<&'static str>,
    renew_token: bool,
    unavailable: Vec<String>,
    /// email -> (password hash, device token)
    accounts: HashMap<String, (String, String)>,
}

#[derive(Default, Clone)]
struct FakeCloud(Arc<Mutex<Server>>);

impl FakeCloud {
    fn set_online(&self, online: bool) {
        lock(&self.0).online = online;
    }
    fn reset_password(&self, email: &str, password: &str) {
        lock(&self.0).accounts.get_mut(email).unwrap().0 = hash_password(password).unwrap();
    }
    fn calls(&self) -> usize {
        lock(&self.0).calls
    }
    fn server(&self) -> std::result::Result<MutexGuard<'_, Server>, CloudError> {
        let mut server = lock(&self.0);
        server.calls += 1;
        if server.online {
            Ok(server)
        } else {
            Err(CloudError::Unreachable)
        }
    }
}

impl Cloud for FakeCloud {
    fn register(&self, r: &Registration) -> std::result::Result<DeviceLink, CloudError> {
        let mut server = self.server()?;
        if server.accounts.contains_key(r.email) {
            return Err(CloudError::Conflict);
        }
        let token = format!("token-{}", r.account_id);
        server.accounts.insert(r.email.into(), (r.password_hash.into(), token.clone()));
        Ok(DeviceLink { device_token: token, password_hash: r.password_hash.into() })
    }
    fn link(&self, email: &str, password: &str, _: &Installation) -> std::result::Result<DeviceLink, CloudError> {
        let server = self.server()?;
        let (hash, token) = server.accounts.get(email).ok_or(CloudError::Unauthorized)?;
        if !verify_password(password, hash) {
            return Err(CloudError::Unauthorized);
        }
        Ok(DeviceLink { device_token: token.clone(), password_hash: hash.clone() })
    }
    fn heartbeat(&self, device_token: &str) -> std::result::Result<Heartbeat, CloudError> {
        let mut server = self.server()?;
        let renew = std::mem::take(&mut server.renew_token);
        let server = &mut *server;
        let found = server.accounts.values_mut().find(|(_, t)| t == device_token);
        let (hash, token) = found.ok_or(CloudError::Unauthorized)?;
        let new_token = renew.then(|| {
            *token = format!("{token}-renewed");
            token.clone()
        });
        let unavailable_games = Some(server.unavailable.clone());
        Ok(Heartbeat { password_hash: hash.clone(), new_token, unavailable_games })
    }
    fn delete_account(&self, device_token: &str) -> std::result::Result<(), CloudError> {
        let mut server = self.server()?;
        let before = server.accounts.len();
        server.accounts.retain(|_, (_, token)| token != device_token);
        if server.accounts.len() == before {
            return Err(CloudError::Unauthorized);
        }
        Ok(())
    }
    fn push(&self, _: &str, events: &[Event]) -> std::result::Result<PushResult, CloudError> {
        let mut server = self.server()?;
        let mut result = PushResult::default();
        for event in events {
            if server.reject_kind == Some(event.kind.as_str()) {
                result.rejected.push(event.id.clone());
                continue;
            }
            server.events.insert(event.id.clone(), event.clone());
            result.accepted.push(event.id.clone());
        }
        if server.drop_replies {
            return Err(CloudError::Unreachable);
        }
        Ok(result)
    }
    fn request_password_reset(&self, _email: &str) -> std::result::Result<(), CloudError> {
        self.server().map(|_| ())
    }
}

struct Rig {
    core: Core,
    cloud: FakeCloud,
    secrets: MemorySecrets,
    now: Arc<AtomicI64>,
}

fn rig() -> Rig {
    let cloud = FakeCloud::default();
    let secrets = MemorySecrets::default();
    let now = Arc::new(AtomicI64::new(1_000));
    let clock = now.clone();
    let core = Core::new(
        Connection::open_in_memory().unwrap(),
        Box::new(secrets.clone()),
        Some(Box::new(cloud.clone())),
        Box::new(move || clock.load(Ordering::SeqCst)),
    )
    .unwrap();
    Rig { core, cloud, secrets, now }
}

const EMAIL: &str = "ada@example.com";
const PASSWORD: &str = "correct horse";

fn register(rig: &Rig, remember: bool) -> Account {
    rig.core.register("Ada", " Ada@Example.com ", PASSWORD, remember).unwrap()
}

/// Simulates closing and reopening the app.
fn restart(rig: &Rig) -> Bootstrap {
    *lock(&rig.core.session) = None;
    rig.core.bootstrap().unwrap()
}

#[test]
fn registers_and_signs_in_without_internet() {
    let rig = rig();
    let account = register(&rig, false);
    assert_eq!(account.email, EMAIL);
    assert!(uuid::Uuid::parse_str(&account.id).is_ok());
    rig.core.logout().unwrap();

    assert_eq!(rig.core.login(EMAIL, PASSWORD, false).unwrap(), account);
    rig.core.sync_all().unwrap();
    assert_eq!(rig.core.sync_status().unwrap().state, "offline");
}

#[test]
fn stores_only_a_password_hash() {
    let rig = rig();
    register(&rig, true);
    let hash = rig.core.find_by_email(EMAIL).unwrap().unwrap().password_hash;
    assert!(hash.starts_with("$argon2id$"));
    assert!(!hash.contains(PASSWORD));
}

#[test]
fn rejects_bad_details_and_duplicate_email() {
    let rig = rig();
    assert_eq!(rig.core.register(" ", EMAIL, PASSWORD, false).unwrap_err().code(), "invalid");
    assert_eq!(rig.core.register("Ada", "ada", PASSWORD, false).unwrap_err().code(), "invalid");
    assert_eq!(rig.core.register("Ada", EMAIL, "short", false).unwrap_err().code(), "invalid");
    register(&rig, false);
    assert_eq!(rig.core.register("Eve", "ADA@example.com", PASSWORD, false).unwrap_err().code(), "email_taken");
}

#[test]
fn locks_after_repeated_failures_then_recovers() {
    let rig = rig();
    register(&rig, false);
    for _ in 0..5 {
        assert_eq!(rig.core.login(EMAIL, "wrong", false).unwrap_err().code(), "credentials");
    }
    assert_eq!(rig.core.login(EMAIL, PASSWORD, false).unwrap_err().code(), "locked");
    rig.now.fetch_add(31, Ordering::SeqCst);
    rig.core.login(EMAIL, PASSWORD, false).unwrap();
}

#[test]
fn trusted_computer_stays_signed_in_until_sign_out() {
    let rig = rig();
    let account = register(&rig, true);
    assert_eq!(restart(&rig).account, Some(account));

    rig.core.logout().unwrap();
    let after = restart(&rig);
    assert!(after.has_accounts);
    assert_eq!(after.account, None);
    assert!(lock(&rig.secrets.0).get(SESSION_KEY).is_none());
}

#[test]
fn untrusted_computer_and_tampered_token_require_sign_in() {
    let rig = rig();
    register(&rig, false);
    assert_eq!(restart(&rig).account, None);

    rig.core.login(EMAIL, PASSWORD, true).unwrap();
    rig.secrets.set(SESSION_KEY, "forged").unwrap();
    assert_eq!(restart(&rig).account, None);
}

#[test]
fn syncs_when_connectivity_returns() {
    let rig = rig();
    register(&rig, false);
    rig.core.sync_all().unwrap();
    rig.cloud.set_online(true);
    assert_eq!(
        rig.core.sync_now().unwrap(),
        SyncStatus { state: "synced", last_synced_at: Some(1_000), pending: 0, failed: 0 }
    );
}

#[test]
fn online_password_reset_reaches_this_computer() {
    let rig = rig();
    rig.cloud.set_online(true);
    register(&rig, true);
    rig.core.sync_all().unwrap();
    rig.cloud.reset_password(EMAIL, "brand new password");
    rig.core.sync_all().unwrap();

    assert_eq!(restart(&rig).account, None);
    rig.cloud.set_online(false);
    assert!(rig.core.login(EMAIL, PASSWORD, false).is_err());
    rig.core.login(EMAIL, "brand new password", false).unwrap();
}

#[test]
fn new_password_works_before_the_next_background_sync() {
    let rig = rig();
    rig.cloud.set_online(true);
    register(&rig, false);
    rig.core.sync_all().unwrap();
    rig.cloud.reset_password(EMAIL, "brand new password");
    rig.core.login(EMAIL, "brand new password", false).unwrap();
}

#[test]
fn email_already_in_cloud_is_resolved_by_the_cloud_password() {
    let rig = rig();
    rig.cloud.set_online(true);
    lock(&rig.cloud.0)
        .accounts
        .insert(EMAIL.into(), (hash_password("cloud password").unwrap(), "t".into()));
    register(&rig, false);
    rig.core.sync_all().unwrap();
    assert_eq!(rig.core.sync_status().unwrap().state, "conflict");

    // The local password still signs in; it just does not resolve the conflict.
    rig.core.login(EMAIL, PASSWORD, false).unwrap();
    assert_eq!(rig.core.sync_status().unwrap().state, "conflict");
    rig.core.login(EMAIL, "cloud password", false).unwrap();
    assert_eq!(rig.core.sync_status().unwrap().state, "synced");
}

#[test]
fn a_conflict_with_the_same_password_is_resolved_in_the_background() {
    let rig = rig();
    rig.cloud.set_online(true);
    lock(&rig.cloud.0).accounts.insert(EMAIL.into(), (hash_password(PASSWORD).unwrap(), "t".into()));
    register(&rig, false);
    rig.core.sync_all().unwrap();

    let before = rig.cloud.calls();
    rig.core.login(EMAIL, PASSWORD, false).unwrap();
    assert_eq!(rig.cloud.calls(), before, "signing in must not wait for the cloud");
    rig.core.sync_due().unwrap();
    assert_eq!(rig.core.sync_status().unwrap().state, "synced");
}

#[test]
fn password_reset_needs_a_connection() {
    let rig = rig();
    assert_eq!(rig.core.request_password_reset(EMAIL).unwrap_err().code(), "offline");
    rig.cloud.set_online(true);
    rig.core.request_password_reset(EMAIL).unwrap();
}

#[test]
fn sync_status_is_only_for_a_signed_in_parent() {
    let rig = rig();
    assert!(rig.core.sync_status().is_err());
}

/// The cloud API verifies hashes made here; services/api tests use this same vector.
#[test]
fn verifies_the_hash_vector_shared_with_the_api() {
    let hash = "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$k9ohroejZy1PN5E1SbHNPug6vB8eQAahb5SOAp6iGF4";
    if !verify_password(PASSWORD, hash) {
        let salt = SaltString::from_b64("c29tZXNhbHRzb21lc2FsdA").unwrap();
        let actual = Argon2::default().hash_password(PASSWORD.as_bytes(), &salt).unwrap();
        panic!("shared vector is wrong, expected {actual}");
    }
}

const PIN: &str = "2468";

fn input(nickname: &str, age: i64) -> ProfileInput {
    ProfileInput { nickname: nickname.into(), age, avatar: "cat".into(), age_group: None }
}

/// A signed-in parent with a PIN, the parent area unlocked, and two children.
fn family() -> (Rig, Profile, Profile) {
    let rig = rig();
    register(&rig, true);
    rig.core.set_pin(PIN).unwrap();
    rig.core.set_sharing(true).unwrap();
    let mia = rig.core.create_profile(&input("Mia", 5)).unwrap();
    let leo = rig.core.create_profile(&input("Leo", 11)).unwrap();
    (rig, mia, leo)
}

#[test]
fn creates_edits_and_classifies_profiles() {
    let (rig, mia, leo) = family();
    assert_eq!((mia.age_group.as_str(), leo.age_group.as_str()), ("explorer", "innovator"));

    let edited = ProfileInput { age_group: Some("builder".into()), ..input("Mimi", 5) };
    let mimi = rig.core.update_profile(&mia.id, &edited).unwrap();
    assert_eq!((mimi.nickname.as_str(), mimi.age_group.as_str(), mimi.age_group_overridden), ("Mimi", "builder", true));
    assert_eq!(rig.core.list_profiles().unwrap().len(), 2);
}

#[test]
fn rejects_invalid_and_duplicate_profiles() {
    let (rig, _, leo) = family();
    for bad in [input(" ", 5), input("Too Old", 13), ProfileInput { avatar: "http://x".into(), ..input("Sam", 5) }] {
        assert_eq!(rig.core.create_profile(&bad).unwrap_err().code(), "invalid");
    }
    assert_eq!(rig.core.create_profile(&input("MIA", 5)).unwrap_err().code(), "invalid");
    assert_eq!(rig.core.update_profile(&leo.id, &input("mia", 11)).unwrap_err().code(), "invalid");
}

#[test]
fn parent_controls_need_the_pin() {
    let (rig, mia, _) = family();
    rig.core.lock_parent();
    assert_eq!(rig.core.create_profile(&input("Sam", 5)).unwrap_err().code(), "parent_locked");
    assert_eq!(rig.core.update_profile(&mia.id, &input("Sam", 5)).unwrap_err().code(), "parent_locked");
    assert_eq!(rig.core.delete_profile(&mia.id).unwrap_err().code(), "parent_locked");
    assert_eq!(rig.core.set_pin("1111").unwrap_err().code(), "parent_locked");
    assert_eq!(rig.core.logout().unwrap_err().code(), "parent_locked");

    assert!(rig.core.unlock_parent("0000").is_err());
    rig.core.unlock_parent(PIN).unwrap();
    rig.core.delete_profile(&mia.id).unwrap();
}

#[test]
fn selecting_a_child_locks_the_parent_area_and_so_does_time() {
    let (rig, mia, _) = family();
    rig.core.select_profile(&mia.id).unwrap();
    assert_eq!(rig.core.delete_profile(&mia.id).unwrap_err().code(), "parent_locked");

    rig.core.unlock_parent(PIN).unwrap();
    rig.now.fetch_add(601, Ordering::SeqCst);
    assert_eq!(rig.core.delete_profile(&mia.id).unwrap_err().code(), "parent_locked");
}

#[test]
fn pin_guessing_is_throttled_and_a_forgotten_pin_needs_the_password() {
    let (rig, ..) = family();
    rig.core.lock_parent();
    for _ in 0..5 {
        assert_eq!(rig.core.unlock_parent("0000").unwrap_err().code(), "invalid");
    }
    assert_eq!(rig.core.unlock_parent(PIN).unwrap_err().code(), "locked");

    assert!(rig.core.reset_pin("wrong password", "1357").is_err());
    rig.core.reset_pin(PASSWORD, "1357").unwrap();
    rig.core.lock_parent();
    rig.core.unlock_parent("1357").unwrap();
}

fn play(rig: &Rig, game: &str, level: i64, answers: &[Answer]) -> Result<learning::Finished> {
    rig.core.finish_game(game, &uuid::Uuid::new_v4().to_string(), level, answers)
}

/// A round of five answers, `right` of them correct without help.
fn round(topic: &str, right: usize) -> Vec<Answer> {
    (0..5).map(|i| Answer { topic: topic.into(), correct: i < right, hint_used: false }).collect()
}

#[test]
fn progress_and_rewards_are_separate_for_each_child() {
    let (rig, mia, leo) = family();
    rig.core.select_profile(&mia.id).unwrap();
    rig.core.save_game_state("memory-challenge", "mia's game").unwrap();
    let after = play(&rig, "number-quest", 1, &round("counting", 5)).unwrap();
    assert_eq!((after.stars, after.child.points, after.child.badges.clone()), (3, 30, vec!["first-game"]));
    assert_eq!(after.child.resumable, vec!["memory-challenge"]);

    let other = rig.core.select_profile(&leo.id).unwrap();
    assert_eq!((other.points, other.badges.len(), other.resumable.len()), (0, 0, 0));
    assert_eq!(rig.core.game_state("memory-challenge").unwrap(), None);

    rig.core.select_profile(&mia.id).unwrap();
    assert_eq!(rig.core.game_state("memory-challenge").unwrap().as_deref(), Some("mia's game"));
    let finished = play(&rig, "memory-challenge", 1, &round("memory", 0)).unwrap();
    assert_eq!((finished.stars, finished.child.points, finished.child.resumable.len()), (1, 40, 0));
}

#[test]
fn difficulty_follows_performance_and_reached_levels_can_be_replayed() {
    let (rig, mia, _) = family();
    rig.core.select_profile(&mia.id).unwrap();
    let play = |level, right| play(&rig, "number-quest", level, &round("counting", right));

    assert!(play(2, 5).is_err());
    assert_eq!(play(1, 5).unwrap().next_level, 2);
    assert_eq!(play(2, 3).unwrap().next_level, 2);
    let struggled = play(2, 1).unwrap();
    assert_eq!(struggled.next_level, 1);
    assert_eq!(struggled.child.levels["number-quest"], learning::Level { level: 1, unlocked: 2 });
    play(2, 5).unwrap();
    for level in 3..=5 {
        play(level, 5).unwrap();
    }
    assert_eq!(play(5, 5).unwrap().next_level, 5);
}

#[test]
fn a_hint_counts_as_help_not_mastery() {
    let (rig, mia, _) = family();
    rig.core.select_profile(&mia.id).unwrap();
    let hinted: Vec<Answer> = round("shapes", 5).into_iter().map(|a| Answer { hint_used: true, ..a }).collect();
    let result = play(&rig, "pattern-genius", 1, &hinted).unwrap();
    assert_eq!((result.stars, result.child.weak_topics), (1, vec!["shapes".to_string()]));
}

#[test]
fn parents_see_strengths_gaps_and_progress_over_time() {
    let (rig, mia, _) = family();
    rig.core.select_profile(&mia.id).unwrap();
    play(&rig, "number-quest", 1, &round("counting", 5)).unwrap();
    assert_eq!(rig.core.learning_report(&mia.id).unwrap_err().code(), "parent_locked");

    rig.now.fetch_add(8 * 24 * 60 * 60, Ordering::SeqCst);
    let after = play(&rig, "phonics-fun", 1, &round("sounds", 1)).unwrap();
    assert_eq!(after.child.weak_topics, vec!["sounds"]);

    rig.core.unlock_parent(PIN).unwrap();
    let report = rig.core.learning_report(&mia.id).unwrap();
    let scores: Vec<_> = report.topics.iter().map(|t| (t.topic.as_str(), t.correct, t.total)).collect();
    assert_eq!(scores, [("counting", 5, 5), ("sounds", 1, 5)]);
    assert_eq!(report.weeks.len(), 2);
}

#[test]
fn a_parent_can_turn_games_off_for_one_child() {
    let (rig, mia, leo) = family();
    rig.core.set_game_enabled(&mia.id, "maze-adventure", false).unwrap();
    assert_eq!(rig.core.select_profile(&mia.id).unwrap().disabled, vec!["maze-adventure"]);
    assert!(rig.core.save_game_state("maze-adventure", "x").is_err());
    assert!(play(&rig, "maze-adventure", 1, &round("mazes", 5)).is_err());
    assert_eq!(rig.core.set_game_enabled(&mia.id, "maze-adventure", true).unwrap_err().code(), "parent_locked");

    assert!(rig.core.select_profile(&leo.id).unwrap().disabled.is_empty());
    rig.core.unlock_parent(PIN).unwrap();
    rig.core.set_game_enabled(&mia.id, "maze-adventure", true).unwrap();
    rig.core.select_profile(&mia.id).unwrap();
    rig.core.save_game_state("maze-adventure", "x").unwrap();
}

#[test]
fn another_account_cannot_reach_these_children() {
    let (rig, mia, _) = family();
    rig.core.logout().unwrap();
    rig.core.register("Eve", "eve@example.com", PASSWORD, false).unwrap();
    rig.core.set_pin(PIN).unwrap();

    assert!(rig.core.list_profiles().unwrap().is_empty());
    assert!(rig.core.select_profile(&mia.id).is_err());
    assert!(rig.core.update_profile(&mia.id, &input("Sam", 5)).is_err());
    rig.core.delete_profile(&mia.id).unwrap();
    rig.core.logout().unwrap();
    rig.core.login(EMAIL, PASSWORD, false).unwrap();
    assert_eq!(rig.core.list_profiles().unwrap().len(), 2);
}

#[test]
fn deleting_a_child_removes_their_progress() {
    let (rig, mia, _) = family();
    rig.core.select_profile(&mia.id).unwrap();
    play(&rig, "maze-adventure", 1, &round("mazes", 5)).unwrap();
    rig.core.unlock_parent(PIN).unwrap();
    rig.core.delete_profile(&mia.id).unwrap();

    let rows: i64 = lock(&rig.core.db).query_row("SELECT COUNT(*) FROM game_progress", [], |r| r.get(0)).unwrap();
    assert_eq!(rows, 0);
    assert!(play(&rig, "maze-adventure", 1, &round("mazes", 5)).is_err());
}

#[test]
fn keep_me_signed_in_expires() {
    let rig = rig();
    register(&rig, true);
    rig.now.fetch_add(SESSION_SECONDS - 1, Ordering::SeqCst);
    assert!(restart(&rig).account.is_some());
    rig.now.fetch_add(1, Ordering::SeqCst);
    assert!(restart(&rig).account.is_none());
}

#[test]
fn migrates_an_onboarding_only_database() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(&format!("{} PRAGMA user_version = 1;", MIGRATIONS[0])).unwrap();
    migrate(&db).unwrap();
    migrate(&db).unwrap();
    let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
    assert_eq!(version, 5);
}

/// Mia has played one perfect round and is selected.
fn player() -> (Rig, Profile) {
    let (rig, mia, _) = family();
    rig.core.select_profile(&mia.id).unwrap();
    play(&rig, "number-quest", 1, &round("counting", 5)).unwrap();
    (rig, mia)
}

fn earn(rig: &Rig, rounds: usize) {
    for _ in 0..rounds {
        play(rig, "word-builder", 1, &round("spelling", 5)).unwrap();
    }
}

fn queue_len(rig: &Rig) -> i64 {
    lock(&rig.core.db).query_row("SELECT COUNT(*) FROM sync_queue", [], |r| r.get(0)).unwrap()
}

#[test]
fn the_same_round_is_rewarded_only_once() {
    let (rig, _) = player();
    let id = uuid::Uuid::new_v4().to_string();
    let first = rig.core.finish_game("word-builder", &id, 1, &round("spelling", 5)).unwrap();
    let queued = queue_len(&rig);
    let again = rig.core.finish_game("word-builder", &id, 1, &round("spelling", 5)).unwrap();
    assert_eq!((first.child.points, again.child.points, again.stars, again.next_level), (60, 60, 3, 2));
    assert_eq!(queue_len(&rig), queued);
}

#[test]
fn badges_unlock_once_and_show_progress() {
    let (rig, mia) = player();
    let badges = rig.core.rewards().unwrap().badges;
    let find = |id: &str| badges.iter().find(|b| b.id == id).unwrap();
    assert!(find("first-game").earned);
    assert_eq!((find("star-collector").current, find("star-collector").target), (30, 100));
    let result = play(&rig, "word-builder", 1, &round("spelling", 5)).unwrap();
    assert!(result.new_badges.is_empty());
    let third = play(&rig, "phonics-fun", 1, &round("sounds", 5)).unwrap();
    assert_eq!(third.new_badges, vec!["explorer"]);
    rig.core.unlock_parent(PIN).unwrap();
    assert!(rig.core.child_rewards(&mia.id).unwrap().badges.iter().any(|b| b.id == "explorer" && b.earned));
}

#[test]
fn points_unlock_avatars_and_frames_without_double_charging() {
    let (rig, _) = player();
    assert!(rig.core.buy_item("dragon").is_err());
    assert!(rig.core.equip_item("penguin").is_err());
    earn(&rig, 1);
    assert_eq!(rig.core.buy_item("penguin").unwrap().balance, 20);
    assert_eq!(rig.core.buy_item("penguin").unwrap().balance, 20);
    let child = rig.core.equip_item("penguin").unwrap();
    assert_eq!((child.profile.avatar.as_str(), child.points, child.balance), ("penguin", 60, 20));
    assert!(rig.core.equip_item("gold").is_err());
    assert_eq!(rig.core.equip_item("none").unwrap().profile.frame, None);
}

#[test]
fn a_parent_sets_rewards_and_settles_claims() {
    let (rig, mia) = player();
    assert_eq!(rig.core.add_reward(&mia.id, "Park trip", 20).unwrap_err().code(), "parent_locked");
    rig.core.unlock_parent(PIN).unwrap();
    let reward = rig.core.add_reward(&mia.id, "Park trip", 20).unwrap().rewards.remove(0);

    rig.core.select_profile(&mia.id).unwrap();
    let claim = uuid::Uuid::new_v4().to_string();
    rig.core.claim_reward(&reward.id, &claim).unwrap();
    assert_eq!(rig.core.claim_reward(&reward.id, &claim).unwrap().balance, 10);
    assert!(rig.core.claim_reward(&reward.id, &uuid::Uuid::new_v4().to_string()).is_err());
    assert_eq!(rig.core.resolve_claim(&mia.id, &claim, false).unwrap_err().code(), "parent_locked");

    rig.core.unlock_parent(PIN).unwrap();
    assert_eq!(rig.core.resolve_claim(&mia.id, &claim, false).unwrap().balance, 30);
    let settled = rig.core.resolve_claim(&mia.id, &claim, false).unwrap();
    assert_eq!((settled.balance, settled.claims[0].status.as_str()), (30, "returned"));
}

#[test]
fn signing_in_and_playing_never_call_the_cloud() {
    let (rig, mia) = player();
    rig.cloud.set_online(true);
    rig.core.logout().unwrap_err();
    rig.core.login(EMAIL, PASSWORD, true).unwrap();
    restart(&rig);
    rig.core.select_profile(&mia.id).unwrap();
    rig.core.save_game_state("maze-adventure", "x").unwrap();
    earn(&rig, 1);
    rig.core.rewards().unwrap();
    assert_eq!(rig.cloud.calls(), 0);
}

#[test]
fn changes_are_kept_until_the_cloud_acknowledges_them() {
    let (rig, _) = player();
    let waiting = queue_len(&rig);
    assert!(waiting >= 4, "two profiles, a round and its points");
    rig.core.sync_all().unwrap();
    assert_eq!(queue_len(&rig), waiting);
    assert_eq!(rig.core.sync_status().unwrap().state, "offline");

    // The upload arrives but the reply is lost: sending again must not duplicate anything.
    rig.cloud.set_online(true);
    lock(&rig.cloud.0).drop_replies = true;
    rig.core.sync_all().unwrap();
    assert_eq!(queue_len(&rig), waiting);
    lock(&rig.cloud.0).drop_replies = false;
    rig.core.sync_all().unwrap();
    assert_eq!(queue_len(&rig), 0);
    assert_eq!(lock(&rig.cloud.0).events.len() as i64, waiting);
    assert_eq!(rig.core.sync_status().unwrap().state, "synced");
}

#[test]
fn a_refused_change_is_kept_and_does_not_block_the_rest() {
    let (rig, _) = player();
    rig.cloud.set_online(true);
    lock(&rig.cloud.0).reject_kind = Some("round");
    rig.core.sync_all().unwrap();
    let status = rig.core.sync_status().unwrap();
    assert_eq!((status.pending, status.failed), (0, 1));
}

#[test]
fn large_backlogs_upload_in_batches() {
    let (rig, _) = player();
    earn(&rig, 40);
    rig.cloud.set_online(true);
    rig.core.sync_all().unwrap();
    assert_eq!(queue_len(&rig), 0);
}

#[test]
fn retries_back_off_and_reset_on_success() {
    let rig = rig();
    register(&rig, false);
    let attempt = |seconds| {
        rig.now.fetch_add(seconds, Ordering::SeqCst);
        let before = rig.cloud.calls();
        rig.core.sync_due().unwrap();
        rig.cloud.calls() > before
    };
    assert!(attempt(0));
    assert!(!attempt(14));
    assert!(attempt(1));
    assert!(!attempt(29));
    assert!(attempt(1));
    rig.cloud.set_online(true);
    rig.core.sync_all().unwrap();
    assert!(!attempt(29));
    assert!(attempt(1));
}

#[test]
fn failing_uploads_back_off_even_while_the_heartbeat_succeeds() {
    let (rig, _) = player();
    rig.cloud.set_online(true);
    lock(&rig.cloud.0).drop_replies = true;
    let attempt = |seconds| {
        rig.now.fetch_add(seconds, Ordering::SeqCst);
        let before = rig.cloud.calls();
        rig.core.sync_due().unwrap();
        rig.cloud.calls() > before
    };
    assert!(attempt(0));
    assert!(attempt(15));
    assert!(!attempt(29));
    assert!(attempt(1));
}

#[test]
fn a_renewed_device_token_replaces_the_old_one() {
    let rig = rig();
    rig.cloud.set_online(true);
    let account = register(&rig, false);
    rig.core.sync_all().unwrap();
    lock(&rig.cloud.0).renew_token = true;
    rig.core.sync_all().unwrap();
    assert!(rig.secrets.get(&token_key(&account.id)).unwrap().unwrap().ends_with("-renewed"));
    rig.core.sync_all().unwrap();
    assert_eq!(rig.core.sync_status().unwrap().state, "synced");
}

#[test]
fn a_damaged_database_is_set_aside_and_the_backup_restored() {
    let folder = std::env::temp_dir().join(format!("desktopgames-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&folder).unwrap();
    let path = folder.join("app.db");
    let open = || Core::open(&path, Box::new(MemorySecrets::default()), None).unwrap();
    open().register("Ada", EMAIL, PASSWORD, false).unwrap();
    drop(open()); // This start takes the backup.

    std::fs::write(&path, b"this is not a database").unwrap();
    assert!(open().bootstrap().unwrap().has_accounts);
    let damaged = std::fs::read_dir(&folder)
        .unwrap()
        .filter(|f| f.as_ref().unwrap().file_name().to_string_lossy().contains("damaged-"))
        .count();
    assert_eq!(damaged, 1);
    std::fs::remove_dir_all(&folder).unwrap();
}

fn tick(rig: &Rig, seconds: i64) -> PlayStatus {
    rig.now.fetch_add(seconds, Ordering::SeqCst);
    rig.core.play_tick(Some("number-quest"), 0).unwrap()
}

fn count(rig: &Rig, table: &str) -> i64 {
    lock(&rig.core.db).query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0)).unwrap()
}

#[test]
fn screen_time_counts_down_and_ignores_gaps() {
    let (rig, mia, _) = family();
    let limit = Settings { daily_minutes: Some(5), ..Settings::default() };
    rig.core.save_settings(&mia.id, &limit).unwrap();
    rig.core.select_profile(&mia.id).unwrap();
    assert_eq!(tick(&rig, 0).remaining_seconds, Some(300));
    assert_eq!(tick(&rig, 10).used_seconds, 10);
    // The computer slept: that is not play.
    assert_eq!(tick(&rig, 3_600).used_seconds, 10);
    for _ in 0..30 {
        tick(&rig, 10);
    }
    assert_eq!(tick(&rig, 0).remaining_seconds, Some(0));
    assert_eq!(rig.core.grant_extra_time(&mia.id, 0).unwrap_err().code(), "parent_locked");
    rig.core.unlock_parent(PIN).unwrap();
    rig.core.grant_extra_time(&mia.id, 0).unwrap();
    rig.core.select_profile(&mia.id).unwrap();
    assert!(tick(&rig, 0).remaining_seconds.unwrap() > 14 * 60);
    rig.core.unlock_parent(PIN).unwrap();
    let report = rig.core.learning_report(&mia.id).unwrap();
    assert_eq!((report.games[0].game_id.as_str(), report.days.len()), ("number-quest", 1));
}

#[test]
fn categories_and_level_caps_restrict_play() {
    let (rig, mia, _) = family();
    rig.core.set_category_enabled(&mia.id, "Mathematics World", false).unwrap();
    rig.core.save_settings(&mia.id, &Settings { max_level: 1, ..Settings::default() }).unwrap();
    let child = rig.core.select_profile(&mia.id).unwrap();
    assert!(child.disabled.contains(&"number-quest".to_string()));
    assert!(rig.core.game_state("number-quest").is_err());
    let finished = play(&rig, "word-builder", 1, &round("spelling", 5)).unwrap();
    assert_eq!((finished.next_level, finished.child.levels["word-builder"].unlocked), (1, 1));
}

#[test]
fn a_game_withdrawn_mid_round_can_still_be_finished() {
    let (rig, mia) = player();
    rig.cloud.set_online(true);
    rig.core.sync_all().unwrap();
    lock(&rig.cloud.0).unavailable = vec!["word-builder".into()];
    rig.core.sync_all().unwrap();
    let child = rig.core.select_profile(&mia.id).unwrap();
    assert!(child.disabled.contains(&"word-builder".to_string()));
    assert!(rig.core.game_state("word-builder").is_err());
    assert!(play(&rig, "word-builder", 1, &round("spelling", 5)).is_ok());
}

#[test]
fn nothing_about_children_is_queued_without_consent() {
    let rig = rig();
    register(&rig, false);
    rig.core.set_pin(PIN).unwrap();
    let mia = rig.core.create_profile(&input("Mia", 5)).unwrap();
    rig.core.select_profile(&mia.id).unwrap();
    play(&rig, "number-quest", 1, &round("counting", 5)).unwrap();
    tick(&rig, 0);
    tick(&rig, 10);
    rig.now.fetch_add(600, Ordering::SeqCst);
    rig.core.sync_due().unwrap();
    assert_eq!(count(&rig, "sync_queue"), 0);

    rig.core.unlock_parent(PIN).unwrap();
    rig.core.set_sharing(true).unwrap();
    assert_eq!(count(&rig, "sync_queue"), 1);
    rig.core.set_sharing(false).unwrap();
    let kind: String = lock(&rig.core.db).query_row("SELECT kind FROM sync_queue", [], |r| r.get(0)).unwrap();
    assert_eq!(kind, "forget-children");
}

#[test]
fn finished_sessions_are_queued() {
    let (rig, mia, _) = family();
    rig.core.select_profile(&mia.id).unwrap();
    tick(&rig, 0);
    tick(&rig, 20);
    rig.now.fetch_add(301, Ordering::SeqCst);
    let before = queue_len(&rig);
    rig.core.close_idle_sessions().unwrap();
    rig.core.close_idle_sessions().unwrap();
    assert_eq!(queue_len(&rig), before + 1);
}

#[test]
fn reports_export_as_csv_and_pdf_without_formulas() {
    let (rig, mia) = player();
    rig.core.unlock_parent(PIN).unwrap();
    rig.core.update_profile(&mia.id, &input("=HYPERLINK(1)", 5)).unwrap();
    let folder = std::env::temp_dir().join(format!("desktopgames-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&folder).unwrap();
    let csv = std::fs::read_to_string(rig.core.export_report(&mia.id, "csv", &folder).unwrap()).unwrap();
    assert!(csv.contains("\"'=HYPERLINK(1)\"") && csv.contains("counting"));
    let pdf = std::fs::read(rig.core.export_report(&mia.id, "pdf", &folder).unwrap()).unwrap();
    assert!(pdf.starts_with(b"%PDF-1.4") && pdf.ends_with(b"%%EOF\n"));
    assert!(rig.core.export_report(&mia.id, "exe", &folder).is_err());
    std::fs::remove_dir_all(&folder).unwrap();
}

#[test]
fn deleting_the_account_erases_local_data_and_later_the_cloud_copy() {
    let (rig, mia) = player();
    rig.cloud.set_online(true);
    rig.core.sync_all().unwrap();
    rig.cloud.set_online(false);
    rig.core.unlock_parent(PIN).unwrap();
    assert!(rig.core.delete_account("wrong password").is_err());
    rig.core.delete_account(PASSWORD).unwrap();
    for table in ["accounts", "child_profiles", "ledger", "rounds", "answers", "sync_queue", "trusted_session"] {
        assert_eq!(count(&rig, table), 0, "{table} (child {})", mia.nickname);
    }
    assert_eq!(lock(&rig.cloud.0).accounts.len(), 1);
    rig.core.sync_due().unwrap();
    rig.cloud.set_online(true);
    rig.now.fetch_add(15, Ordering::SeqCst);
    rig.core.sync_due().unwrap();
    assert!(lock(&rig.cloud.0).accounts.is_empty());
    assert_eq!(count(&rig, "cloud_deletions"), 0);
}

#[test]
fn the_question_bank_follows_the_childs_curriculum_and_age() {
    let rig = rig();
    rig.core.register("Ada", "ada@example.com", "correct horse", false).unwrap();
    rig.core.set_pin("2468").unwrap();
    rig.core.unlock_parent("2468").unwrap();
    let child = rig
        .core
        .create_profile(&ProfileInput { nickname: "Mia".into(), age: 8, avatar: "fox".into(), age_group: None })
        .unwrap();
    assert_eq!(rig.core.curriculum(&child.id).unwrap(), None);
    assert!(rig.core.set_curriculum(&child.id, Some("mars")).is_err());

    rig.core.select_profile(&child.id).unwrap();
    // Choosing is for grown-ups; handing over to a child locks the parent area.
    assert_eq!(rig.core.set_curriculum(&child.id, Some("uk")).unwrap_err().code(), "parent_locked");
    let subjects = vec!["maths".to_string()];
    let mixed = rig.core.question_bank(&subjects).unwrap();
    assert!(mixed.len() > 500);
    assert!(mixed.iter().all(|q| q.topic == "maths" && q.wrong.len() >= 2 && !q.wrong.contains(&q.answer)));

    rig.core.unlock_parent("2468").unwrap();
    rig.core.set_curriculum(&child.id, Some("ng")).unwrap();
    rig.core.select_profile(&child.id).unwrap();
    let nigerian = rig.core.question_bank(&subjects).unwrap();
    assert!(!nigerian.is_empty() && nigerian.len() < mixed.len());
    assert!(nigerian.iter().any(|q| q.question.contains('₦')));
    assert!(!nigerian.iter().any(|q| q.question.contains('£')));
}
