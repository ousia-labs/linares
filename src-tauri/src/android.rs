use crate::store::Result;
use serde::Deserialize;
use serde_json::json;
use tauri::{Manager, Wry, plugin::{PluginHandle, TauriPlugin}};

pub struct Native(pub PluginHandle<Wry>);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineFiles {
    pub path: String,
    pub network: String,
    pub native_splash: bool,
}

#[derive(Deserialize)]
struct Foreground {
    foreground: bool,
}

pub async fn wait_for_foreground(native: &PluginHandle<Wry>) -> Result<()> {
    tokio::time::timeout(std::time::Duration::from_secs(120), async {
        loop {
            let status: Foreground = native.run_mobile_plugin_async("isForeground", json!({})).await
                .map_err(|_| "Could not check the app's sign-in state.")?;
            if status.foreground { return Ok(()); }
            tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        }
    }).await.map_err(|_| "Return to Linares and try signing in again.")?
}

#[derive(Deserialize)]
#[serde(tag = "status", rename_all = "snake_case", deny_unknown_fields)]
enum Reply {
    Ok { value: Option<String> },
    Expired,
    Unavailable,
}

pub fn credentials(native: &PluginHandle<Wry>, operation: &str, value: Option<String>) -> Result<Option<String>> {
    let reply: Reply = native.run_mobile_plugin("credentials", json!({"operation": operation, "value": value}))
        .map_err(|_| "Secure credential storage is unavailable.")?;
    match reply {
        Reply::Ok { value } => Ok(value),
        Reply::Expired => Err("Saved sign-in expired. Connect your ChatGPT account again.".into()),
        Reply::Unavailable => Err("Secure credential storage is unavailable.".into()),
    }
}

pub fn init() -> TauriPlugin<Wry> {
    tauri::plugin::Builder::new("android-services")
        .invoke_handler(|invoke| {
            // Deny the automatic mobile fallback: credentials are never a WebView API.
            invoke.resolver.reject("native_only");
            true
        })
        .setup(|app, api| {
            app.manage(Native(api.register_android_plugin("com.robinsrimal.linares", "AndroidServicesPlugin")?));
            Ok(())
        })
        .build()
}
