mod agent;
#[cfg(target_os = "android")]
mod android;
mod auth;
mod chess;
mod engine;
#[cfg(target_os = "ios")]
mod ios;
mod recognition;
mod store;

use serde_json::{Value, json};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex, MutexGuard},
    time::Duration,
};
use store::{Result, Store};
use tauri::{Manager, State};
use tokio_util::sync::CancellationToken;

pub struct AppState {
    store: Mutex<Store>,
    http: reqwest::Client,
    auth_gate: tokio::sync::Mutex<()>,
    engine_gate: tokio::sync::Semaphore,
    preview: Mutex<Option<(String, CancellationToken)>>,
    active: Mutex<Option<(String, CancellationToken)>>,
    login: Mutex<Option<CancellationToken>>,
    recognizer: Arc<Mutex<Option<recognition::Recognizer>>>,
    data_dir: PathBuf,
    #[cfg(target_os = "android")]
    android: tauri::plugin::PluginHandle<tauri::Wry>,
    #[cfg(target_os = "android")]
    engine_ready: tokio::sync::OnceCell<bool>,
}

#[tauri::command]
async fn pick_library_photo(_webview: tauri::Webview) -> Result<Option<String>> {
    #[cfg(target_os = "ios")]
    { ios::pick_library_photo(_webview).await }
    #[cfg(not(target_os = "ios"))]
    { Err("Could not read this photo.".into()) }
}

#[tauri::command]
async fn recognize_position(state: State<'_, AppState>, image: String) -> Result<recognition::Recognition> {
    let recognizer = state.recognizer.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut slot = recognizer.try_lock().map_err(|_| "Recognition is still running. Try again shortly.")?;
        let started = std::time::Instant::now();
        let photo = recognition::decode_photo(&image)?;
        if slot.is_none() { *slot = Some(recognition::Recognizer::new()?); }
        let mut result = slot.as_mut().unwrap().predict(&photo.image)?;
        result.preview_image = photo.preview_image;
        result.time_ms = started.elapsed().as_millis();
        Ok(result)
    }).await.map_err(|_| "Photo recognition failed. Try another photo.")?
}
impl AppState {
    fn db(&self) -> Result<MutexGuard<'_, Store>> {
        self.store
            .lock()
            .map_err(|_| "The conversation database is unavailable.".into())
    }
    fn settings(&self) -> Result<Value> {
        let db = self.db()?;
        Ok(
            json!({"enginePath":db.setting("engine_path")?.unwrap_or_default(),"model":db.setting("model")?.unwrap_or_default(),"outputLanguage":db.output_language()?,"theme":db.color_theme()?,"showBestMove":db.show_best_move()?}),
        )
    }
    fn engine_files(&self) -> Result<(String, Option<String>)> {
        let db = self.db()?;
        Ok((db.setting("engine_path")?.unwrap_or_default(), db.setting("engine_network")?))
    }
    async fn prepare_engine(&self) -> Result<bool> {
        #[cfg(target_os = "android")]
        {
            // Validate the bundled network once per process; failed preparation can be retried.
            self.engine_ready.get_or_try_init(|| async {
                let files: android::EngineFiles = self.android.run_mobile_plugin_async("prepareEngine", json!({})).await
                    .map_err(|_| "Bundled engine could not be prepared.".to_string())?;
                let db = self.db()?;
                db.set_setting("engine_path", &files.path)?;
                db.set_setting("engine_network", &files.network)?;
                Ok(files.native_splash)
            }).await.copied()
        }
        #[cfg(not(target_os = "android"))]
        Ok(cfg!(target_os = "ios"))
    }
}

#[tauri::command]
async fn set_appearance(webview: tauri::Webview, _state: State<'_, AppState>, dark: bool) -> Result<()> {
    #[cfg(any(target_os = "ios", target_os = "android"))]
    {
        // Older frontend calls must not override the system appearance on mobile.
        let _ = (webview, dark);
        Ok(())
    }
    #[cfg(not(any(target_os = "ios", target_os = "android")))]
    {
        let color = if dark {
            tauri::window::Color(44, 44, 44, 255)
        } else {
            tauri::window::Color(244, 244, 240, 255)
        };
        webview.set_background_color(Some(color)).map_err(|error| error.to_string())
    }
}

#[tauri::command]
async fn finish_launch(_webview: tauri::Webview, _state: State<'_, AppState>) -> Result<()> {
    #[cfg(target_os = "ios")]
    ios::finish(_webview).map_err(|error| error.to_string())?;
    #[cfg(target_os = "android")]
    _state.android.run_mobile_plugin_async::<Value>("finishLaunch", json!({})).await
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
async fn bootstrap(state: State<'_, AppState>) -> Result<Value> {
    let native_splash = state.prepare_engine().await?;
    let auth = auth::status(&state);
    let threads = state.db()?.list()?;
    let settings = state.settings()?;
    Ok(
        json!({"threads":threads,"settings":settings,"auth":auth.as_ref().ok(),"authError":auth.as_ref().err(),"dataDir":state.data_dir,"analysisAvailable":true,"platform":std::env::consts::OS,"nativeSplash":native_splash}),
    )
}
#[tauri::command]
fn create_thread(
    state: State<AppState>,
    fen: String,
    tags: Option<Vec<String>>,
    player_side: store::PlayerSide,
    title: Option<String>,
) -> Result<store::Thread> {
    chess::position(&fen, &[])?;
    state
        .db()?
        .create(&fen, tags.as_deref().unwrap_or_default(), player_side, title.as_deref().unwrap_or_default())
}
#[tauri::command]
fn get_thread(state: State<AppState>, id: String) -> Result<store::ThreadDetail> {
    state.db()?.detail(&id)
}
#[tauri::command]
fn list_variations(state: State<AppState>, thread_id: String) -> Result<Vec<store::SavedVariation>> {
    state.db()?.variations(&thread_id)
}
#[tauri::command]
fn save_variation(state: State<AppState>, thread_id: String, fen: String, moves: Vec<String>) -> Result<store::SavedVariation> {
    state.db()?.save_variation(&thread_id, &fen, &moves)
}
#[tauri::command]
fn delete_variation(state: State<AppState>, thread_id: String, id: String) -> Result<()> {
    state.db()?.delete_variation(&thread_id, &id)
}
#[tauri::command]
fn update_thread(
    state: State<AppState>,
    id: String,
    tags: Option<Vec<String>>,
    title: Option<String>,
) -> Result<()> {
    state.db()?.update(&id, tags.as_deref(), title.as_deref())
}
#[tauri::command]
fn delete_thread(state: State<AppState>, id: String) -> Result<()> {
    let active = state.active.lock().map_err(|_| "Turn state unavailable")?;
    if active.as_ref().is_some_and(|a| a.0 == id) {
        return Err("Stop the current answer before deleting this thread.".into());
    }
    state.db()?.delete(&id)
}
#[tauri::command]
fn save_settings(
    state: State<AppState>,
    engine_path: String,
    model: String,
    output_language: store::OutputLanguage,
    theme: store::ColorTheme,
    show_best_move: bool,
) -> Result<()> {
    if engine_path.len() > 4096 || model.len() > 160 {
        return Err("Invalid settings.".into());
    }
    if !engine_path.is_empty()
        && (!std::path::Path::new(&engine_path).is_absolute()
            || !std::path::Path::new(&engine_path).is_file())
    {
        return Err("Arasan path must point to an existing executable file.".into());
    }
    let db = state.db()?;
    db.set_setting("engine_path", &engine_path)?;
    db.set_setting("model", &model)?;
    db.set_setting("output_language", output_language.code())?;
    db.set_setting("color_theme", theme.code())?;
    db.set_setting("show_best_move", if show_best_move { "true" } else { "false" })?;
    Ok(())
}
#[tauri::command]
async fn connect_chatgpt(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<auth::AuthStatus> {
    let cancel = CancellationToken::new();
    {
        let mut login = state.login.lock().map_err(|_| "Login state unavailable")?;
        if login.is_some() {
            return Err("Sign-in is already in progress.".into());
        }
        *login = Some(cancel.clone());
    }
    let result = tokio::select! {
        _ = cancel.cancelled() => Err("Sign-in cancelled.".into()),
        result = auth::connect(&app, &state, &cancel) => result,
    };
    *state.login.lock().map_err(|_| "Login state unavailable")? = None;
    result
}
#[tauri::command]
fn cancel_sign_in(state: State<AppState>) -> Result<()> {
    if let Some(cancel) = state
        .login
        .lock()
        .map_err(|_| "Login state unavailable")?
        .as_ref()
    {
        cancel.cancel();
    }
    Ok(())
}
#[tauri::command]
async fn disconnect_chatgpt(state: State<'_, AppState>) -> Result<()> {
    let _guard = state
        .auth_gate
        .try_lock()
        .map_err(|_| "Cancel sign-in before disconnecting.")?;
    if state
        .active
        .lock()
        .map_err(|_| "Turn state unavailable")?
        .is_some()
    {
        return Err("Stop the active answer before signing out.".into());
    }
    auth::disconnect(&state)
}
#[tauri::command]
async fn list_models(state: State<'_, AppState>) -> Result<Vec<Value>> {
    auth::models(&state).await
}
#[tauri::command]
async fn analyze_position(
    state: State<'_, AppState>,
    request: engine::AnalysisRequest,
    request_id: String,
) -> Result<engine::Analysis> {
    uuid::Uuid::parse_str(&request_id).map_err(|_| "Invalid analysis request ID")?;
    let (path, network) = state.engine_files()?;
    let cancel = CancellationToken::new();
    {
        let mut preview = state.preview.lock().map_err(|_| "Analysis state unavailable")?;
        if let Some((_, previous)) = preview.replace((request_id.clone(), cancel.clone())) {
            previous.cancel();
        }
    }
    let result = async {
        let _permit = tokio::select! {
            biased;
            _ = cancel.cancelled() => return Err("Analysis cancelled.".into()),
            permit = state.engine_gate.acquire() => permit.map_err(|_| "Engine unavailable")?,
        };
        engine::analyze(&path, request, &cancel, network.as_deref()).await
    }.await;
    let mut preview = state.preview.lock().map_err(|_| "Analysis state unavailable")?;
    if preview.as_ref().is_some_and(|(id, _)| id == &request_id) {
        *preview = None;
    }
    result
}
#[tauri::command]
fn cancel_analysis(state: State<AppState>, request_id: String) -> Result<()> {
    if let Some((id, cancel)) = state.preview.lock().map_err(|_| "Analysis state unavailable")?.as_ref() {
        if id == &request_id {
            cancel.cancel();
        }
    }
    Ok(())
}
#[tauri::command]
async fn send_message(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    thread_id: String,
    text: String,
    fen: String,
) -> Result<()> {
    let cancel = CancellationToken::new();
    {
        let mut active = state.active.lock().map_err(|_| "Turn state unavailable")?;
        if active.is_some() {
            return Err("Wait for the current answer or stop it first.".into());
        }
        *active = Some((thread_id.clone(), cancel.clone()));
    }
    let result = agent::run(&state, &app, &thread_id, &text, &fen, &cancel).await;
    *state.active.lock().map_err(|_| "Turn state unavailable")? = None;
    result
}
#[tauri::command]
fn stop_turn(state: State<AppState>, thread_id: String) -> Result<()> {
    if let Some((id, cancel)) = state
        .active
        .lock()
        .map_err(|_| "Turn state unavailable")?
        .as_ref()
    {
        if id == &thread_id {
            cancel.cancel();
        }
    }
    Ok(())
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .append_invoke_initialization_script(format!("window.__LINARES_PLATFORM__ = '{}';", std::env::consts::OS));
    #[cfg(target_os = "android")]
    let builder = builder.plugin(android::init());
    builder
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            #[cfg(target_os = "ios")]
            if let Some(view) = app.get_webview_window("main") { ios::install(view)?; }
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&data_dir, std::fs::Permissions::from_mode(0o700))?;
            }
            let db = Store::open(&data_dir.join("conversations.sqlite3"))
                .map_err(std::io::Error::other)?;
            #[cfg(target_os = "ios")]
            {
                let network = ios::prepare_engine(&app.path().app_cache_dir()?).map_err(std::io::Error::other)?;
                db.set_setting("engine_network", &network).map_err(std::io::Error::other)?;
                db.set_setting("engine_path", std::env::current_exe()?.to_str().ok_or("Invalid app path")?)
                    .map_err(std::io::Error::other)?;
            }
            if db
                .setting("host_id")
                .map_err(std::io::Error::other)?
                .is_none()
            {
                db.set_setting("host_id", &format!("urn:uuid:{}", uuid::Uuid::new_v4()))
                    .map_err(std::io::Error::other)?;
            }
            #[cfg(not(any(target_os = "ios", target_os = "android")))]
            {
                let configured = db.setting("engine_path").map_err(std::io::Error::other)?;
                let project = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
                if let Some(default) = engine::default_engine_path(configured.as_deref(), &project) {
                    db.set_setting(
                        "engine_path",
                        default
                            .canonicalize()?
                            .to_str()
                            .ok_or("Invalid engine path")?,
                    )
                    .map_err(std::io::Error::other)?;
                }
            }
            app.manage(AppState {
                store: Mutex::new(db),
                http: reqwest::Client::builder()
                    .timeout(Duration::from_secs(180))
                    .connect_timeout(Duration::from_secs(15))
                    .redirect(reqwest::redirect::Policy::none())
                    .build()?,
                auth_gate: tokio::sync::Mutex::new(()),
                engine_gate: tokio::sync::Semaphore::new(1),
                preview: Mutex::new(None),
                active: Mutex::new(None),
                login: Mutex::new(None),
                recognizer: Arc::new(Mutex::new(None)),
                data_dir,
                #[cfg(target_os = "android")]
                android: app.state::<android::Native>().0.clone(),
                #[cfg(target_os = "android")]
                engine_ready: tokio::sync::OnceCell::new(),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_appearance,
            finish_launch,
            pick_library_photo,
            recognize_position,
            bootstrap,
            create_thread,
            get_thread,
            list_variations,
            save_variation,
            delete_variation,
            update_thread,
            delete_thread,
            save_settings,
            connect_chatgpt,
            cancel_sign_in,
            disconnect_chatgpt,
            list_models,
            analyze_position,
            cancel_analysis,
            send_message,
            stop_turn
        ])
        .run(tauri::generate_context!())
        .expect("Could not start Linares");
}
