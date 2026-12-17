// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod mcp_server;
mod rig_agent;

use db::{Database, ProjectRecord};
use mcp_server::{JsonRpcRequest, JsonRpcResponse, RustMcpServer};
use rig_agent::{RigAgentResponse, RigManager};
use std::sync::Mutex;
use tauri::State;

struct AppState {
    db: Mutex<Option<Database>>,
    mcp: Mutex<RustMcpServer>,
    rig: Mutex<RigManager>,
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
    let mcp_guard = state.mcp.lock().map_err(|e| e.to_string())?;
    Ok(mcp_guard.handle_request(request))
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
    rig_manager.prompt_gemini(&preamble, &prompt)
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
            call_rig_agent
        ])
        .run(tauri::generate_context!())
        .expect("error while running PlanTerra Tauri application");
}
