// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod mcp_server;
mod rig_agent;

use db::{Database, ProjectRecord};
use mcp_server::{JsonRpcRequest, JsonRpcResponse, RustMcpServer};
use reqwest::Url;
use rig_agent::{RigAgentResponse, RigManager};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::net::IpAddr;
use std::sync::Mutex;
use std::time::Duration;
use tauri::State;

struct AppState {
    db: Mutex<Option<Database>>,
    mcp: Mutex<RustMcpServer>,
    rig: Mutex<RigManager>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OllamaModelDto {
    pub name: String,
    pub size: u64,
    #[serde(rename = "modifiedAt")]
    pub modified_at: String,
    pub family: String,
    #[serde(rename = "parameterSize")]
    pub parameter_size: String,
    #[serde(rename = "quantizationLevel")]
    pub quantization_level: String,
    pub format: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OllamaQueryResponseDto {
    pub endpoint: String,
    pub models: Vec<OllamaModelDto>,
    pub source: String,
    #[serde(rename = "usedFallbackHost")]
    pub used_fallback_host: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OllamaGenerateResponseDto {
    pub model: String,
    pub text: String,
    #[serde(rename = "totalDurationMs")]
    pub total_duration_ms: Option<u64>,
}

fn is_blocked_metadata_host(host: &str) -> bool {
    let lower = host.trim_matches(|c| c == '[' || c == ']').to_lowercase();
    if matches!(lower.as_str(), "metadata.google.internal" | "metadata.goog" | "instance-data") {
        return true;
    }
    if lower.starts_with("169.254.")
        || lower.starts_with("::ffff:169.254.")
        || lower.starts_with("::ffff:a9fe:")
        || lower.starts_with("fe80:")
    {
        return true;
    }
    if let Ok(ip) = lower.parse::<IpAddr>() {
        match ip {
            IpAddr::V4(v4) => {
                if v4.is_link_local() {
                    return true;
                }
            }
            IpAddr::V6(v6) => {
                if let Some(v4) = v6.to_ipv4_mapped() {
                    if v4.is_link_local() {
                        return true;
                    }
                }
                let seg0 = v6.segments()[0];
                if (seg0 & 0xffc0) == 0xfe80 {
                    return true;
                }
            }
        }
    }
    false
}

fn validate_and_normalize_ollama_url(raw: &str) -> Result<String, String> {
    let mut trimmed = raw.trim().to_string();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_whitespace()) {
        return Err("Enter a valid http:// or https:// Ollama endpoint.".into());
    }
    if !trimmed.contains("://") {
        trimmed = format!("http://{}", trimmed);
    }
    let mut parsed = Url::parse(&trimmed)
        .map_err(|_| "Enter a valid http:// or https:// Ollama endpoint.".to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("Only http:// and https:// Ollama endpoints are allowed.".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Credentials in the Ollama endpoint URL are not allowed.".into());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Ollama endpoint must include a valid host.".to_string())?;
    if is_blocked_metadata_host(host) {
        return Err("Link-local and cloud metadata addresses are blocked.".into());
    }
    if host == "0.0.0.0" {
        let _ = parsed.set_host(Some("localhost"));
    }

    let mut path = parsed.path().trim_end_matches('/').to_string();
    for suffix in ["/api/tags", "/api/generate", "/api/chat", "/api/version", "/api/ps", "/v1/models", "/api", "/v1"] {
        if path.to_lowercase().ends_with(suffix) {
            let new_len = path.len() - suffix.len();
            path.truncate(new_len);
            path = path.trim_end_matches('/').to_string();
            break;
        }
    }

    let origin = parsed.origin().ascii_serialization();
    Ok(format!("{}{}", origin, path))
}

fn loopback_counterpart(endpoint: &str) -> Option<String> {
    let mut parsed = Url::parse(endpoint).ok()?;
    let host = parsed.host_str()?.to_lowercase();
    if host == "localhost" {
        parsed.set_host(Some("127.0.0.1")).ok()?;
    } else if host == "127.0.0.1" {
        parsed.set_host(Some("localhost")).ok()?;
    } else {
        return None;
    }
    let path = parsed.path().trim_end_matches('/');
    Some(format!("{}{}", parsed.origin().ascii_serialization(), path))
}

async fn query_ollama_single(client: &reqwest::Client, base_url: &str) -> Result<(Vec<OllamaModelDto>, &'static str), String> {
    let tags_url = format!("{}/api/tags", base_url);
    let resp = client
        .get(&tags_url)
        .send()
        .await
        .map_err(|e| format!("Could not reach {}: {}", base_url, e))?;

    let status = resp.status();
    if status.as_u16() == 404 || status.as_u16() == 405 {
        let v1_url = format!("{}/v1/models", base_url);
        let v1_resp = client
            .get(&v1_url)
            .send()
            .await
            .map_err(|e| format!("Could not reach {}: {}", v1_url, e))?;
        if !v1_resp.status().is_success() {
            return Err(format!(
                "Endpoint returned HTTP {} on /api/tags and HTTP {} on /v1/models.",
                status.as_u16(),
                v1_resp.status().as_u16()
            ));
        }
        let body: serde_json::Value = v1_resp
            .json()
            .await
            .map_err(|_| format!("Unexpected JSON response from {}/v1/models.", base_url))?;
        let data = body
            .get("data")
            .and_then(|v| v.as_array())
            .ok_or_else(|| format!("Unexpected response from {}/v1/models.", base_url))?;
        let mut models: Vec<OllamaModelDto> = data
            .iter()
            .take(200)
            .filter_map(|item| {
                let id = item.get("id").and_then(|v| v.as_str())?.trim().to_string();
                if id.is_empty() {
                    return None;
                }
                let owner = item.get("owned_by").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                Some(OllamaModelDto {
                    name: id,
                    size: 0,
                    modified_at: String::new(),
                    family: owner,
                    parameter_size: String::new(),
                    quantization_level: String::new(),
                    format: String::new(),
                })
            })
            .collect();
        models.sort_by(|a, b| a.name.cmp(&b.name));
        return Ok((models, "openai"));
    }

    if !status.is_success() {
        return Err(format!("Ollama returned HTTP {} from /api/tags.", status.as_u16()));
    }

    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| format!("Unexpected JSON response from {}/api/tags.", base_url))?;
    let models_val = body.get("models").unwrap_or(&serde_json::Value::Null);
    if models_val.is_null() {
        return Ok((Vec::new(), "ollama"));
    }
    let arr = models_val
        .as_array()
        .ok_or_else(|| format!("Unexpected response from {}/api/tags.", base_url))?;

    let mut models: Vec<OllamaModelDto> = arr
        .iter()
        .take(200)
        .filter_map(|item| {
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .filter(|s| !s.trim().is_empty())
                .or_else(|| item.get("model").and_then(|v| v.as_str()).filter(|s| !s.trim().is_empty()))?
                .trim()
                .to_string();
            let details = item.get("details");
            Some(OllamaModelDto {
                name,
                size: item.get("size").and_then(|v| v.as_u64()).unwrap_or(0),
                modified_at: item.get("modified_at").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                family: details.and_then(|d| d.get("family")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
                parameter_size: details.and_then(|d| d.get("parameter_size")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
                quantization_level: details.and_then(|d| d.get("quantization_level")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
                format: details.and_then(|d| d.get("format")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
            })
        })
        .collect();
    models.sort_by(|a, b| a.name.cmp(&b.name));
    Ok((models, "ollama"))
}

#[tauri::command]
async fn ollama_query_models(endpoint: String) -> Result<OllamaQueryResponseDto, String> {
    let normalized = validate_and_normalize_ollama_url(&endpoint)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    match query_ollama_single(&client, &normalized).await {
        Ok((models, source)) => Ok(OllamaQueryResponseDto {
            endpoint: normalized,
            models,
            source: source.to_string(),
            used_fallback_host: false,
        }),
        Err(first_err) => {
            if let Some(fallback) = loopback_counterpart(&normalized) {
                if let Ok((models, source)) = query_ollama_single(&client, &fallback).await {
                    return Ok(OllamaQueryResponseDto {
                        endpoint: fallback,
                        models,
                        source: source.to_string(),
                        used_fallback_host: true,
                    });
                }
            }
            Err(first_err)
        }
    }
}

#[tauri::command]
async fn ollama_generate(
    endpoint: String,
    model: String,
    prompt: String,
    system: Option<String>,
) -> Result<OllamaGenerateResponseDto, String> {
    let normalized = validate_and_normalize_ollama_url(&endpoint)?;
    let clean_model = model.trim().to_string();
    if clean_model.is_empty() {
        return Err("Select or enter an Ollama model before running a prompt.".into());
    }
    let clean_prompt = prompt.trim().to_string();
    if clean_prompt.is_empty() {
        return Err("Enter a prompt to run.".into());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(90))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let mut payload = json!({
        "model": clean_model,
        "prompt": clean_prompt,
        "stream": false
    });
    if let Some(sys) = system {
        let s = sys.trim();
        if !s.is_empty() {
            payload["system"] = json!(s);
        }
    }

    let url = format!("{}/api/generate", normalized);
    let resp = match client.post(&url).json(&payload).send().await {
        Ok(r) => r,
        Err(first_err) => {
            if let Some(fallback) = loopback_counterpart(&normalized) {
                let fb_url = format!("{}/api/generate", fallback);
                client
                    .post(&fb_url)
                    .json(&payload)
                    .send()
                    .await
                    .map_err(|_| format!("Could not reach Ollama at {}: {}", normalized, first_err))?
            } else {
                return Err(format!("Could not reach Ollama at {}: {}", normalized, first_err));
            }
        }
    };

    let status = resp.status();
    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| format!("Unexpected JSON response from {}/api/generate.", normalized))?;

    if !status.is_success() {
        let msg = body
            .get("error")
            .and_then(|v| v.as_str())
            .filter(|s| !s.trim().is_empty())
            .map(|s| s.trim().to_string())
            .unwrap_or_else(|| format!("Ollama returned HTTP {}.", status.as_u16()));
        return Err(msg);
    }

    let text = body
        .get("response")
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("Unexpected response from {}/api/generate.", normalized))?
        .trim()
        .to_string();

    Ok(OllamaGenerateResponseDto {
        model: body
            .get("model")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(&clean_model)
            .to_string(),
        text: if text.is_empty() { "Completed without text output.".into() } else { text },
        total_duration_ms: body
            .get("total_duration")
            .and_then(|v| v.as_u64())
            .map(|ns| ns / 1_000_000),
    })
}

#[tauri::command]
fn save_project_native(project: ProjectRecord, state: State<'_, AppState>) -> Result<String, String> {
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(ref db) = *db_guard {
        db.save_project(&project).map_err(|e| e.to_string())?;
        Ok("Project saved to native rusqlite database".into())
    } else {
        Err("Database not initialized".into())
    }
}

#[tauri::command]
fn load_projects_native(state: State<'_, AppState>) -> Result<Vec<ProjectRecord>, String> {
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(ref db) = *db_guard {
        db.load_projects().map_err(|e| e.to_string())
    } else {
        Err("Database not initialized".into())
    }
}

#[tauri::command]
fn delete_project_native(id: String, state: State<'_, AppState>) -> Result<String, String> {
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(ref db) = *db_guard {
        db.delete_project(&id).map_err(|e| e.to_string())?;
        Ok("Project removed from native database".into())
    } else {
        Err("Database not initialized".into())
    }
}

#[tauri::command]
fn call_rust_mcp(request: JsonRpcRequest, state: State<'_, AppState>) -> Result<JsonRpcResponse, String> {
    let db_stats = {
        let db_guard = state.db.lock().map_err(|e| e.to_string())?;
        db_guard.as_ref().and_then(|db| db.table_counts().ok())
    };
    let mcp_guard = state.mcp.lock().map_err(|e| e.to_string())?;
    Ok(mcp_guard.handle_request(request, db_stats))
}

#[tauri::command]
async fn call_rig_agent(
    preamble: String,
    prompt: String,
    state: State<'_, AppState>,
) -> Result<RigAgentResponse, String> {
    let rig_manager = {
        let rig = state.rig.lock().map_err(|e| e.to_string())?;
        rig.clone()
    };
    rig_manager
        .prompt_gemini(&preamble, &prompt)
        .await
        .map_err(|e| e.to_string())
}

fn main() {
    let app_dir = dirs::data_dir()
        .unwrap_or_else(|| std::path::PathBuf::from("."))
        .join("planterra");
    let _ = std::fs::create_dir_all(&app_dir);
    let db_path = app_dir.join("planterra_native.sqlite");

    let db_instance = Database::new(db_path).ok();

    tauri::Builder::default()
        .manage(AppState {
            db: Mutex::new(db_instance),
            mcp: Mutex::new(RustMcpServer::new()),
            rig: Mutex::new(RigManager::new()),
        })
        .invoke_handler(tauri::generate_handler![
            save_project_native,
            load_projects_native,
            delete_project_native,
            call_rust_mcp,
            call_rig_agent,
            ollama_query_models,
            ollama_generate
        ])
        .run(tauri::generate_context!())
        .expect("error while running PlanTerra Tauri application");
}
