mod cloud;
mod accounts;
mod error;
mod secrets;

use std::{sync::Arc, time::Duration};

use tauri::{Manager, State};

use crate::{
    cloud::{Cloud, HttpCloud},
    accounts::{
        Account, Answer, Bootstrap, Child, Core, Finished, PlayStatus, Profile, ProfileInput, Report, Rewards, Settings,
        SyncStatus,
    },
    error::{Error, Result},
    secrets::OsSecrets,
};

/// How often the worker checks whether anything is due.
const SYNC_TICK: Duration = Duration::from_secs(5);

type Shared<'a> = State<'a, Arc<Core>>;

/// Password hashing and network calls must not run on the UI thread.
async fn blocking<T: Send + 'static>(
    core: Shared<'_>,
    task: impl FnOnce(&Core) -> Result<T> + Send + 'static,
) -> Result<T> {
    let core = Arc::clone(&core);
    tauri::async_runtime::spawn_blocking(move || task(&core))
        .await
        .map_err(|e| Error::Internal(e.to_string()))?
}

#[tauri::command]
async fn bootstrap(core: Shared<'_>) -> Result<Bootstrap> {
    blocking(core, |c| c.bootstrap()).await
}

#[tauri::command]
async fn register(core: Shared<'_>, name: String, email: String, password: String, remember: bool) -> Result<Account> {
    blocking(core, move |c| c.register(&name, &email, &password, remember)).await
}

#[tauri::command]
async fn login(core: Shared<'_>, email: String, password: String, remember: bool) -> Result<Account> {
    blocking(core, move |c| c.login(&email, &password, remember)).await
}

#[tauri::command]
async fn logout(core: Shared<'_>) -> Result<()> {
    blocking(core, |c| c.logout()).await
}

#[tauri::command]
async fn request_password_reset(core: Shared<'_>, email: String) -> Result<()> {
    blocking(core, move |c| c.request_password_reset(&email)).await
}

#[tauri::command]
async fn question_bank(core: Shared<'_>, subjects: Vec<String>) -> Result<Vec<accounts::BankQuestion>> {
    blocking(core, move |c| c.question_bank(&subjects)).await
}

#[tauri::command]
async fn curriculum(core: Shared<'_>, profile_id: String) -> Result<Option<String>> {
    blocking(core, move |c| c.curriculum(&profile_id)).await
}

#[tauri::command]
async fn set_curriculum(core: Shared<'_>, profile_id: String, curriculum: Option<String>) -> Result<()> {
    blocking(core, move |c| c.set_curriculum(&profile_id, curriculum.as_deref())).await
}

#[tauri::command]
async fn sync_status(core: Shared<'_>) -> Result<SyncStatus> {
    blocking(core, |c| c.sync_status()).await
}

#[tauri::command]
async fn sync_now(core: Shared<'_>) -> Result<SyncStatus> {
    blocking(core, |c| c.sync_now()).await
}

#[tauri::command]
async fn set_pin(core: Shared<'_>, pin: String) -> Result<()> {
    blocking(core, move |c| c.set_pin(&pin)).await
}

#[tauri::command]
async fn unlock_parent(core: Shared<'_>, pin: String) -> Result<()> {
    blocking(core, move |c| c.unlock_parent(&pin)).await
}

#[tauri::command]
async fn reset_pin(core: Shared<'_>, password: String, pin: String) -> Result<()> {
    blocking(core, move |c| c.reset_pin(&password, &pin)).await
}

#[tauri::command]
async fn lock_parent(core: Shared<'_>) -> Result<()> {
    blocking(core, |c| {
        c.lock_parent();
        Ok(())
    })
    .await
}

#[tauri::command]
async fn list_profiles(core: Shared<'_>) -> Result<Vec<Profile>> {
    blocking(core, |c| c.list_profiles()).await
}

#[tauri::command]
async fn create_profile(core: Shared<'_>, input: ProfileInput) -> Result<Profile> {
    blocking(core, move |c| c.create_profile(&input)).await
}

#[tauri::command]
async fn update_profile(core: Shared<'_>, id: String, input: ProfileInput) -> Result<Profile> {
    blocking(core, move |c| c.update_profile(&id, &input)).await
}

#[tauri::command]
async fn delete_profile(core: Shared<'_>, id: String) -> Result<()> {
    blocking(core, move |c| c.delete_profile(&id)).await
}

#[tauri::command]
async fn select_profile(core: Shared<'_>, id: String) -> Result<Child> {
    blocking(core, move |c| c.select_profile(&id)).await
}

#[tauri::command]
async fn game_state(core: Shared<'_>, game_id: String) -> Result<Option<String>> {
    blocking(core, move |c| c.game_state(&game_id)).await
}

#[tauri::command]
async fn save_game_state(core: Shared<'_>, game_id: String, state: String) -> Result<()> {
    blocking(core, move |c| c.save_game_state(&game_id, &state)).await
}

#[tauri::command]
async fn finish_game(
    core: Shared<'_>,
    game_id: String,
    round_id: String,
    level: i64,
    answers: Vec<Answer>,
) -> Result<Finished> {
    blocking(core, move |c| c.finish_game(&game_id, &round_id, level, &answers)).await
}

#[tauri::command]
async fn rewards(core: Shared<'_>) -> Result<Rewards> {
    blocking(core, |c| c.rewards()).await
}

#[tauri::command]
async fn child_rewards(core: Shared<'_>, profile_id: String) -> Result<Rewards> {
    blocking(core, move |c| c.child_rewards(&profile_id)).await
}

#[tauri::command]
async fn buy_item(core: Shared<'_>, item_id: String) -> Result<Rewards> {
    blocking(core, move |c| c.buy_item(&item_id)).await
}

#[tauri::command]
async fn equip_item(core: Shared<'_>, item_id: String) -> Result<Child> {
    blocking(core, move |c| c.equip_item(&item_id)).await
}

#[tauri::command]
async fn add_reward(core: Shared<'_>, profile_id: String, title: String, cost: i64) -> Result<Rewards> {
    blocking(core, move |c| c.add_reward(&profile_id, &title, cost)).await
}

#[tauri::command]
async fn remove_reward(core: Shared<'_>, profile_id: String, reward_id: String) -> Result<Rewards> {
    blocking(core, move |c| c.remove_reward(&profile_id, &reward_id)).await
}

#[tauri::command]
async fn claim_reward(core: Shared<'_>, reward_id: String, claim_id: String) -> Result<Rewards> {
    blocking(core, move |c| c.claim_reward(&reward_id, &claim_id)).await
}

#[tauri::command]
async fn resolve_claim(core: Shared<'_>, profile_id: String, claim_id: String, given: bool) -> Result<Rewards> {
    blocking(core, move |c| c.resolve_claim(&profile_id, &claim_id, given)).await
}

#[tauri::command]
async fn set_game_enabled(core: Shared<'_>, profile_id: String, game_id: String, enabled: bool) -> Result<()> {
    blocking(core, move |c| c.set_game_enabled(&profile_id, &game_id, enabled)).await
}

#[tauri::command]
async fn learning_report(core: Shared<'_>, profile_id: String) -> Result<Report> {
    blocking(core, move |c| c.learning_report(&profile_id)).await
}

#[tauri::command]
async fn play_tick(core: Shared<'_>, game_id: Option<String>, utc_offset_minutes: i64) -> Result<PlayStatus> {
    blocking(core, move |c| c.play_tick(game_id.as_deref(), utc_offset_minutes)).await
}

#[tauri::command]
async fn save_settings(core: Shared<'_>, profile_id: String, settings: Settings) -> Result<()> {
    blocking(core, move |c| c.save_settings(&profile_id, &settings)).await
}

#[tauri::command]
async fn set_category_enabled(core: Shared<'_>, profile_id: String, category: String, enabled: bool) -> Result<()> {
    blocking(core, move |c| c.set_category_enabled(&profile_id, &category, enabled)).await
}

#[tauri::command]
async fn grant_extra_time(core: Shared<'_>, profile_id: String, utc_offset_minutes: i64) -> Result<()> {
    blocking(core, move |c| c.grant_extra_time(&profile_id, utc_offset_minutes)).await
}

/// Saves into the Downloads folder; the UI never chooses a path.
#[tauri::command]
async fn export_report(app: tauri::AppHandle, core: Shared<'_>, profile_id: String, format: String) -> Result<String> {
    let folder = app.path().download_dir().map_err(|e| Error::Internal(e.to_string()))?;
    blocking(core, move |c| c.export_report(&profile_id, &format, &folder)).await
}

#[tauri::command]
async fn sharing(core: Shared<'_>) -> Result<bool> {
    blocking(core, |c| c.sharing()).await
}

#[tauri::command]
async fn set_sharing(core: Shared<'_>, share: bool) -> Result<()> {
    blocking(core, move |c| c.set_sharing(share)).await
}

#[tauri::command]
async fn delete_account(core: Shared<'_>, password: String) -> Result<()> {
    blocking(core, move |c| c.delete_account(&password)).await
}

/// Release builds take the cloud URL fixed at compile time; debug builds may override it.
fn cloud_url() -> Option<String> {
    if cfg!(debug_assertions) {
        if let Ok(url) = std::env::var("DESKTOPGAMES_API_URL") {
            return Some(url);
        }
    }
    option_env!("DESKTOPGAMES_API_URL").map(String::from)
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let cloud = cloud_url()
                .and_then(|url| HttpCloud::new(&url))
                .map(|c| Box::new(c) as Box<dyn Cloud>);
            let secrets = Box::new(OsSecrets { service: app.config().identifier.clone() });
            let core = Arc::new(Core::open(&dir.join("desktopgames.db"), secrets, cloud)?);
            app.manage(Arc::clone(&core));

            std::thread::spawn(move || loop {
                if let Err(e) = core.sync_due() {
                    eprintln!("background sync failed: {e:?}");
                }
                std::thread::sleep(SYNC_TICK);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            register,
            login,
            logout,
            request_password_reset,
            sync_status,
            question_bank,
            curriculum,
            set_curriculum,
            sync_now,
            set_pin,
            unlock_parent,
            reset_pin,
            lock_parent,
            list_profiles,
            create_profile,
            update_profile,
            delete_profile,
            select_profile,
            game_state,
            save_game_state,
            finish_game,
            set_game_enabled,
            learning_report,
            rewards,
            child_rewards,
            buy_item,
            equip_item,
            add_reward,
            remove_reward,
            claim_reward,
            resolve_claim,
            play_tick,
            save_settings,
            set_category_enabled,
            grant_extra_time,
            export_report,
            sharing,
            set_sharing,
            delete_account
        ])
        .run(tauri::generate_context!())
        .expect("failed to start WonderKid Games");
}
