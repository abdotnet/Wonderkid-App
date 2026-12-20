use std::time::Duration;

use reqwest::{blocking::Client, StatusCode};
use serde::{Deserialize, Serialize};

#[derive(Debug, PartialEq, Clone, Copy)]
pub enum CloudError {
    Unreachable,
    Unauthorized,
    Conflict,
    Failed,
}

/// Which installation is talking.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Installation {
    pub installation_id: String,
    pub platform: &'static str,
    pub app_version: &'static str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Registration<'a> {
    pub account_id: &'a str,
    pub name: &'a str,
    pub email: &'a str,
    pub password_hash: &'a str,
    pub installation: &'a Installation,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DeviceLink {
    pub device_token: String,
    pub password_hash: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Heartbeat {
    pub password_hash: String,
    /// Sent when the device token is due for renewal.
    pub new_token: Option<String>,
    /// Games the service's administrators have switched off.
    #[serde(default)]
    pub unavailable_games: Option<Vec<String>>,
}

/// One queued change. The id makes uploading it twice harmless.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub id: String,
    pub seq: i64,
    pub kind: String,
    pub payload: serde_json::Value,
    pub occurred_at: i64,
}

#[derive(Deserialize, Default)]
pub struct PushResult {
    pub accepted: Vec<String>,
    pub rejected: Vec<String>,
}

pub trait Cloud: Send + Sync {
    fn register(&self, registration: &Registration) -> Result<DeviceLink, CloudError>;
    /// Links this computer to an existing cloud account using its password.
    fn link(&self, email: &str, password: &str, installation: &Installation) -> Result<DeviceLink, CloudError>;
    /// Reports that this computer is alive and picks up password changes.
    fn heartbeat(&self, device_token: &str) -> Result<Heartbeat, CloudError>;
    fn push(&self, device_token: &str, events: &[Event]) -> Result<PushResult, CloudError>;
    fn request_password_reset(&self, email: &str) -> Result<(), CloudError>;
    /// Removes the cloud account and everything stored for it.
    fn delete_account(&self, device_token: &str) -> Result<(), CloudError>;
}

pub struct HttpCloud {
    base: String,
    client: Client,
}

impl HttpCloud {
    /// Returns None for a URL that would send credentials unencrypted.
    pub fn new(base: &str) -> Option<Self> {
        let url = reqwest::Url::parse(base).ok()?;
        let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
        if !(url.scheme() == "https" || (url.scheme() == "http" && local)) {
            return None;
        }
        let client = Client::builder()
            .connect_timeout(Duration::from_secs(5))
            .timeout(Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .ok()?;
        Some(Self { base: base.trim_end_matches('/').to_string(), client })
    }

    fn send(&self, request: reqwest::blocking::RequestBuilder) -> Result<reqwest::blocking::Response, CloudError> {
        let response = request.send().map_err(|_| CloudError::Unreachable)?;
        match response.status() {
            s if s.is_success() => Ok(response),
            StatusCode::UNAUTHORIZED => Err(CloudError::Unauthorized),
            StatusCode::CONFLICT => Err(CloudError::Conflict),
            _ => Err(CloudError::Failed),
        }
    }

    fn url(&self, path: &str) -> String {
        format!("{}{path}", self.base)
    }

    fn json<T: serde::de::DeserializeOwned>(&self, request: reqwest::blocking::RequestBuilder) -> Result<T, CloudError> {
        self.send(request)?.json().map_err(|_| CloudError::Failed)
    }
}

impl Cloud for HttpCloud {
    fn register(&self, registration: &Registration) -> Result<DeviceLink, CloudError> {
        self.json(self.client.post(self.url("/api/accounts/register")).json(registration))
    }

    fn link(&self, email: &str, password: &str, installation: &Installation) -> Result<DeviceLink, CloudError> {
        let body = serde_json::json!({ "email": email, "password": password, "installation": installation });
        self.json(self.client.post(self.url("/api/accounts/link")).json(&body))
    }

    fn heartbeat(&self, device_token: &str) -> Result<Heartbeat, CloudError> {
        self.json(self.client.get(self.url("/api/accounts/me")).bearer_auth(device_token))
    }

    fn push(&self, device_token: &str, events: &[Event]) -> Result<PushResult, CloudError> {
        let body = serde_json::json!({ "events": events });
        self.json(self.client.post(self.url("/api/sync/events")).bearer_auth(device_token).json(&body))
    }

    fn delete_account(&self, device_token: &str) -> Result<(), CloudError> {
        self.send(self.client.delete(self.url("/api/accounts/me")).bearer_auth(device_token)).map(|_| ())
    }

    fn request_password_reset(&self, email: &str) -> Result<(), CloudError> {
        let body = serde_json::json!({ "email": email });
        self.send(self.client.post(self.url("/api/password-reset/request")).json(&body)).map(|_| ())
    }
}
