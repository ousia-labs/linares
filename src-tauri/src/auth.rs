use crate::{AppState, store::Result};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use oauth2::{CsrfToken, PkceCodeChallenge};
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;
use tauri_plugin_opener::OpenerExt;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpListener,
};
use tokio_util::sync::CancellationToken;

const ISSUER: &str = "https://auth.openai.com";
const TOKEN_URL: &str = "https://auth.openai.com/api/accounts/oauth/token";
const RESOURCE: &str = "https://api.openai.com/v1";
const PLAN_SCOPE: &str = "chatgpt.tokens.use.direct";

#[derive(Serialize, Deserialize)]
struct Credentials {
    client_id: String,
    subject: String,
    email: Option<String>,
    access_token: String,
    refresh_token: Option<String>,
    id_token: String,
    expires_at: i64,
    scopes: Vec<String>,
}

#[derive(Serialize, Default)]
pub struct AuthStatus {
    pub connected: bool,
    pub sharing: bool,
    pub email: Option<String>,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    id_token: Option<String>,
    expires_in: u64,
    scope: Option<String>,
    token_type: String,
}

#[cfg(not(target_os = "android"))]
fn entry() -> Result<keyring::Entry> {
    // No fallback to plaintext credentials or keyring's mock backend.
    if !cfg!(any(
        target_os = "macos",
        target_os = "ios",
        target_os = "windows"
    )) {
        return Err("Secure credential storage is not configured for this platform.".into());
    }
    keyring::Entry::new("com.robinsrimal.linares", "chatgpt-oauth").map_err(|e| e.to_string())
}

fn load(_state: &AppState) -> Result<Option<Credentials>> {
    #[cfg(target_os = "android")]
    return crate::android::credentials(&_state.android, "load", None)?
        .map(|s| serde_json::from_str(&s).map_err(|_| "Saved credentials could not be read. Sign out and reconnect.".into()))
        .transpose();
    #[cfg(not(target_os = "android"))]
    match entry()?.get_password() {
        Ok(s) => serde_json::from_str(&s)
            .map(Some)
            .map_err(|_| "Saved credentials could not be read. Sign out and reconnect.".into()),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Keychain: {e}")),
    }
}

fn save(_state: &AppState, credentials: &Credentials) -> Result<()> {
    let value = serde_json::to_string(credentials).map_err(|e| e.to_string())?;
    #[cfg(target_os = "android")]
    return crate::android::credentials(&_state.android, "save", Some(value)).map(|_| ());
    #[cfg(not(target_os = "android"))]
    entry()?
        .set_password(&value)
        .map_err(|e| format!("Keychain: {e}"))
}

pub fn status(state: &AppState) -> Result<AuthStatus> {
    Ok(match load(state)? {
        Some(c) => AuthStatus {
            connected: true,
            sharing: c.scopes.iter().any(|s| s == PLAN_SCOPE),
            email: c.email,
        },
        None => AuthStatus::default(),
    })
}

pub fn disconnect(_state: &AppState) -> Result<()> {
    #[cfg(target_os = "android")]
    return crate::android::credentials(&_state.android, "delete", None).map(|_| ());
    #[cfg(not(target_os = "android"))]
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Keychain: {e}")),
    }
}

pub fn api_error(status: reqwest::StatusCode, body: &Value) -> String {
    let code = body
        .get("error")
        .and_then(|v| v.get("code").or_else(|| v.as_str().map(|_| v)))
        .and_then(Value::as_str)
        .filter(|s| s.len() < 120 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_'))
        .unwrap_or("request_failed");
    let hint = match code {
        "subscription_sharing_usage_limit_exceeded" => {
            "Your ChatGPT plan or app usage limit has been reached. Open Manage usage."
        }
        "subscription_sharing_user_not_eligible" => {
            "ChatGPT plan usage is unavailable for this account or workspace."
        }
        "subscription_sharing_unsupported_capability" => {
            "The selected model or request capability is not available through ChatGPT plan usage."
        }
        "invalid_grant" => {
            "The login or refresh token is no longer valid. Reconnect your ChatGPT account."
        }
        _ => "The request did not complete. Check your connection and account access.",
    };
    format!("{hint} (HTTP {}, {code})", status.as_u16())
}

fn sign_in_request_error(error: reqwest::Error) -> String {
    use std::error::Error;
    let error = error.without_url();
    let mut message = format!("Sign-in request failed: {error}");
    let mut source = error.source();
    while let Some(cause) = source {
        message.push_str(&format!("; caused by: {cause}"));
        source = cause.source();
    }
    message
}

async fn exchange(http: &Client, form: &[(&str, &str)]) -> Result<TokenResponse> {
    let response = http
        .post(TOKEN_URL)
        .form(form)
        .send()
        .await
        .map_err(sign_in_request_error)?;
    let status = response.status();
    let body: Value = response
        .json()
        .await
        .map_err(|_| "Invalid sign-in response.")?;
    if !status.is_success() {
        return Err(api_error(status, &body));
    }
    let token: TokenResponse =
        serde_json::from_value(body).map_err(|_| "Incomplete sign-in response.")?;
    if !token.token_type.eq_ignore_ascii_case("bearer") || token.access_token.is_empty() {
        return Err("Unsupported credential type.".into());
    }
    Ok(token)
}

async fn identity(
    http: &Client,
    token: &str,
    client_id: &str,
    nonce: Option<&str>,
) -> Result<Value> {
    let header = decode_header(token).map_err(|_| "Invalid identity token.")?;
    if !matches!(header.alg, Algorithm::RS256 | Algorithm::ES256) {
        return Err("Unsupported identity signature.".into());
    }
    let keys: JwkSet = http
        .get(format!("{ISSUER}/.well-known/jwks.json"))
        .send()
        .await
        .map_err(|_| "Could not fetch identity keys.")?
        .error_for_status()
        .map_err(|_| "Could not fetch identity keys.")?
        .json()
        .await
        .map_err(|_| "Invalid identity keys.")?;
    let key = keys
        .find(
            header
                .kid
                .as_deref()
                .ok_or("Identity token has no key ID.")?,
        )
        .ok_or("Unknown identity signing key.")?;
    let mut validation = Validation::new(header.alg);
    validation.set_issuer(&[ISSUER]);
    validation.set_audience(&[client_id]);
    validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
    let claims = decode::<Value>(
        token,
        &DecodingKey::from_jwk(key).map_err(|_| "Invalid signing key.")?,
        &validation,
    )
    .map_err(|_| "Identity token verification failed.")?
    .claims;
    if let Some(nonce) = nonce {
        if claims["nonce"].as_str() != Some(nonce) {
            return Err("Identity nonce did not match.".into());
        }
    }
    if claims["sub"].as_str().is_none_or(str::is_empty) {
        return Err("Identity has no subject.".into());
    }
    Ok(claims)
}

fn callback(
    uri: &str,
    expected_state: &str,
    saved_client: Option<&str>,
) -> Result<(String, String)> {
    let url = Url::parse(&format!("http://127.0.0.1{uri}")).map_err(|_| "Invalid callback.")?;
    if url.path() != "/auth/callback" {
        return Err("Unexpected callback path.".into());
    }
    let values: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
    if values.get("state").map(String::as_str) != Some(expected_state) {
        return Err("Sign-in state did not match.".into());
    }
    if values.contains_key("error") {
        return Err("ChatGPT sign-in was declined.".into());
    }
    let client = values
        .get("client_id")
        .map(String::as_str)
        .or(saved_client)
        .ok_or("Missing registered client ID.")?;
    if client == "dynamic_agent_client"
        || client.is_empty()
        || saved_client.is_some_and(|saved| saved != client)
    {
        return Err("The registered client ID did not match.".into());
    }
    Ok((
        values
            .get("code")
            .filter(|s| !s.is_empty())
            .ok_or("Missing authorization code.")?
            .clone(),
        client.into(),
    ))
}

pub async fn connect(
    app: &tauri::AppHandle,
    state: &AppState,
    cancel: &CancellationToken,
) -> Result<AuthStatus> {
    let _guard = state
        .auth_gate
        .try_lock()
        .map_err(|_| "Another sign-in request is in progress.")?;
    let old = load(state)?;
    let (host_id, saved_client, saved_subject) = {
        let db = state.db()?;
        (
            db.setting("host_id")?.ok_or("Missing host identity")?,
            db.setting("client_id")?,
            db.setting("subject")?,
        )
    };
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| e.to_string())?;
    let redirect = format!(
        "http://127.0.0.1:{}/auth/callback",
        listener.local_addr().map_err(|e| e.to_string())?.port()
    );
    let csrf = CsrfToken::new_random();
    let nonce = CsrfToken::new_random();
    let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
    let mut url =
        Url::parse(&format!("{ISSUER}/api/accounts/authorize")).map_err(|e| e.to_string())?;
    {
        let mut query = url.query_pairs_mut();
        query.extend_pairs([
            (
                "client_id",
                saved_client.as_deref().unwrap_or("dynamic_agent_client"),
            ),
            ("ext_agent_host_id", &host_id),
            ("response_type", "code"),
            ("redirect_uri", &redirect),
            (
                "scope",
                "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct",
            ),
            ("resource", RESOURCE),
            ("state", csrf.secret()),
            ("nonce", nonce.secret()),
            ("code_challenge_method", "S256"),
            ("code_challenge", challenge.as_str()),
        ]);
        if saved_client.is_none() {
            query.append_pair("agent_name_hint", "Linares");
        }
        if let Some(old) = &old {
            query.append_pair("id_token_hint", &old.id_token);
        }
    }
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|e| e.to_string())?;
    let receive = async {
        loop {
            let (mut stream, _) = listener.accept().await.map_err(|e| e.to_string())?;
            let mut bytes = Vec::new();
            let request = tokio::time::timeout(Duration::from_secs(5), async {
                let mut chunk = [0u8; 2048];
                loop {
                    let n = stream.read(&mut chunk).await.map_err(|e| e.to_string())?;
                    if n == 0 {
                        return Err("Empty callback".to_string());
                    }
                    bytes.extend_from_slice(&chunk[..n]);
                    if bytes.len() > 16384 {
                        return Err("Callback too large".to_string());
                    }
                    let mut headers = [httparse::EMPTY_HEADER; 32];
                    let mut request = httparse::Request::new(&mut headers);
                    if request
                        .parse(&bytes)
                        .map_err(|e| e.to_string())?
                        .is_complete()
                    {
                        if request.method != Some("GET") {
                            return Err("Invalid callback method".into());
                        }
                        return Ok(request.path.ok_or("Missing callback path")?.to_string());
                    }
                }
            })
            .await;
            let uri = match request {
                Ok(Ok(uri)) => uri,
                _ => continue,
            };
            // Ignore unrelated browser requests without consuming the one-time login.
            if !uri.starts_with("/auth/callback?") {
                let _ = stream
                    .write_all(
                        b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                    )
                    .await;
                continue;
            }
            let result = callback(&uri, csrf.secret(), saved_client.as_deref());
            let response = if result.is_ok() {
                "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nAuthorization code received. Sign-in is not complete yet. Return to Linares to finish connecting."
            } else {
                "HTTP/1.1 400 Bad Request\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nSign-in could not be completed. Return to Linares."
            };
            let _ = stream.write_all(response.as_bytes()).await;
            return result;
        }
    };
    let (code, client_id) = tokio::select! {
        _=cancel.cancelled()=>return Err("Sign-in cancelled.".into()),
        result=tokio::time::timeout(Duration::from_secs(300),receive)=>result.map_err(|_|"Sign-in timed out. Try again.")??,
    };
    state.db()?.set_setting("client_id", &client_id)?;
    // Android may block DNS/network access while the authorization browser is foreground.
    #[cfg(target_os = "android")]
    crate::android::wait_for_foreground(&state.android).await?;
    let token = exchange(
        &state.http,
        &[
            ("grant_type", "authorization_code"),
            ("client_id", &client_id),
            ("code", &code),
            ("code_verifier", verifier.secret()),
            ("redirect_uri", &redirect),
            ("resource", RESOURCE),
        ],
    )
    .await?;
    let id_token = token.id_token.ok_or("Missing identity token.")?;
    let claims = identity(&state.http, &id_token, &client_id, Some(nonce.secret())).await?;
    let subject = claims["sub"]
        .as_str()
        .ok_or("Missing identity.")?
        .to_string();
    if saved_subject
        .as_ref()
        .or_else(|| old.as_ref().map(|c| &c.subject))
        .is_some_and(|s| s != &subject)
    {
        return Err("The signed-in account does not match this registration.".into());
    }
    let credentials = Credentials {
        client_id,
        subject: subject.clone(),
        email: claims["email"].as_str().map(str::to_string),
        access_token: token.access_token,
        refresh_token: token.refresh_token,
        id_token,
        expires_at: crate::store::now() + token.expires_in.min(86400) as i64 * 1000,
        scopes: token
            .scope
            .unwrap_or_default()
            .split_whitespace()
            .map(str::to_string)
            .collect(),
    };
    save(state, &credentials)?;
    state.db()?.set_setting("subject", &subject)?;
    status(state)
}

pub async fn access_token(state: &AppState) -> Result<String> {
    let _guard = state.auth_gate.lock().await;
    let mut c = load(state)?.ok_or("Connect your ChatGPT account first.")?;
    if !c.scopes.iter().any(|s| s == PLAN_SCOPE) {
        return Err(
            "ChatGPT plan usage was not authorized. Reconnect and grant plan access.".into(),
        );
    }
    if c.expires_at < crate::store::now() + 60000 {
        let refresh = c
            .refresh_token
            .as_deref()
            .ok_or("Reconnect your ChatGPT account.")?;
        let t = exchange(
            &state.http,
            &[
                ("grant_type", "refresh_token"),
                ("client_id", &c.client_id),
                ("refresh_token", refresh),
                ("resource", RESOURCE),
            ],
        )
        .await?;
        if let Some(id) = t.id_token {
            let claims = identity(&state.http, &id, &c.client_id, None).await?;
            if claims["sub"].as_str() != Some(c.subject.as_str()) {
                return Err("Refreshed identity did not match.".into());
            }
            c.id_token = id;
        }
        c.access_token = t.access_token;
        if t.refresh_token.is_some() {
            c.refresh_token = t.refresh_token;
        }
        if let Some(scope) = t.scope {
            c.scopes = scope.split_whitespace().map(str::to_string).collect();
        }
        c.expires_at = crate::store::now() + t.expires_in.min(86400) as i64 * 1000;
        save(state, &c)?;
        if !c.scopes.iter().any(|s| s == PLAN_SCOPE) {
            return Err("ChatGPT plan access is no longer enabled.".into());
        }
    }
    Ok(c.access_token)
}

pub async fn models(state: &AppState) -> Result<Vec<Value>> {
    let token = access_token(state).await?;
    let response = state
        .http
        .get(format!("{RESOURCE}/models"))
        .bearer_auth(token)
        .send()
        .await
        .map_err(|_| "Could not load models.")?;
    let status = response.status();
    let body: Value = response
        .json()
        .await
        .map_err(|_| "Invalid model catalog.")?;
    if !status.is_success() {
        return Err(api_error(status, &body));
    }
    Ok(body["models"]
        .as_array()
        .ok_or("Missing model catalog.")?
        .iter()
        .filter(|m| m["visibility"] == "list")
        .filter_map(|m| {
            Some(serde_json::json!({"id":m["slug"].as_str()?,"name":m["display_name"].as_str()?}))
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_rsa_and_ec_identity_signatures() {
        let fixtures: Value =
            serde_json::from_str(include_str!("../test-fixtures/identity-signatures.json"))
                .unwrap();
        for fixture in fixtures["cases"].as_array().unwrap() {
            let token = fixture["token"].as_str().unwrap();
            let jwk = serde_json::from_value(fixture["key"].clone()).unwrap();
            let key = DecodingKey::from_jwk(&jwk).unwrap();
            let mut validation = Validation::new(decode_header(token).unwrap().alg);
            validation.set_issuer(&[ISSUER]);
            validation.set_audience(&["synthetic-client"]);
            validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
            assert_eq!(
                decode::<Value>(token, &key, &validation).unwrap().claims["sub"],
                "synthetic-user"
            );
            let mut forged = token.as_bytes().to_vec();
            let signature = token.rfind('.').unwrap() + 1;
            forged[signature] = if forged[signature] == b'A' {
                b'B'
            } else {
                b'A'
            };
            assert!(
                decode::<Value>(std::str::from_utf8(&forged).unwrap(), &key, &validation).is_err()
            );
            validation.set_audience(&["wrong-client"]);
            assert!(decode::<Value>(token, &key, &validation).is_err());
        }
    }

    #[test]
    fn rejects_malformed_optional_time_claims() {
        use jsonwebtoken::{EncodingKey, Header, encode};
        let secret = b"synthetic JWT regression test key";
        let mut validation = Validation::new(Algorithm::HS256);
        validation.validate_nbf = true;
        let valid = serde_json::json!({"sub": "test", "exp": 4_102_444_800u64});
        let verify = |claims: &Value| {
            let token = encode(
                &Header::default(),
                claims,
                &EncodingKey::from_secret(secret),
            )
            .unwrap();
            decode::<Value>(&token, &DecodingKey::from_secret(secret), &validation)
        };
        assert!(verify(&valid).is_ok());
        for malformed in [
            serde_json::json!("4102444800"),
            serde_json::json!({}),
            Value::Null,
        ] {
            // CVE-2026-25537: an optional nbf must be rejected when present but malformed.
            let mut claims = valid.clone();
            claims["nbf"] = malformed;
            assert!(verify(&claims).is_err());
        }
        for (claim, value) in [
            ("exp", serde_json::json!(0)),
            ("exp", serde_json::json!("4102444800")),
            ("nbf", serde_json::json!(4_102_444_800u64)),
        ] {
            let mut claims = valid.clone();
            claims[claim] = value;
            assert!(verify(&claims).is_err());
        }
    }

    #[tokio::test]
    async fn transport_errors_keep_the_cause_without_request_secrets() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (stream, _) = listener.accept().await.unwrap();
            drop(stream);
        });
        let error = Client::builder().no_proxy().timeout(Duration::from_secs(2)).build().unwrap()
            .post(format!("http://{address}/token?code=url-secret"))
            .bearer_auth("header-secret")
            .form(&[("code", "form-secret"), ("code_verifier", "verifier-secret")])
            .send().await.unwrap_err();
        server.await.unwrap();
        let message = sign_in_request_error(error);
        assert!(message.starts_with("Sign-in request failed:"));
        assert!(message.contains("; caused by:"), "{message}");
        for secret in ["url-secret", "header-secret", "form-secret", "verifier-secret", "http://"] {
            assert!(!message.contains(secret), "{message}");
        }
    }

    #[test]
    fn validates_callback_state_and_client_binding() {
        assert!(
            callback(
                "/auth/callback?code=x&state=bad&client_id=oaiapp_1",
                "good",
                None
            )
            .is_err()
        );
        assert!(
            callback(
                "/auth/callback?code=x&state=good&client_id=oaiapp_2",
                "good",
                Some("oaiapp_1")
            )
            .is_err()
        );
        assert!(
            callback(
                "/auth/callback?error=access_denied&state=good",
                "good",
                None
            )
            .is_err()
        );
        assert!(callback("/auth/callback?code=x&state=good", "good", None).is_err());
        assert_eq!(
            callback("/auth/callback?code=x&state=good", "good", Some("oaiapp_1")).unwrap(),
            ("x".into(), "oaiapp_1".into())
        );
    }
}
