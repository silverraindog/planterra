import React, { useState } from 'react';
import {
  X,
  Monitor,
  Terminal,
  FolderTree,
  Download,
  Copy,
  Check,
  Code2,
  Box,
  CheckCircle2
} from 'lucide-react';

interface TauriModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TauriModal: React.FC<TauriModalProps> = ({ isOpen, onClose }) => {
  const [selectedFile, setSelectedFile] = useState<'main' | 'mcp' | 'db' | 'cargo'>('main');
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const fileSnippets = {
    main: `// src-tauri/src/main.rs
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod mcp_server;

use db::{Database, ProjectRecord};
use mcp_server::{JsonRpcRequest, JsonRpcResponse, RustMcpServer};
use std::sync::Mutex;
use tauri::State;

struct AppState {
    db: Mutex<Option<Database>>,
    mcp: Mutex<RustMcpServer>,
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

fn main() {
    tauri::Builder::default()
        .manage(AppState {
            db: Mutex::new(Database::new("planterra.sqlite".into()).ok()),
            mcp: Mutex::new(RustMcpServer::new()),
        })
        .invoke_handler(tauri::generate_handler![
            save_project_native,
            load_projects_native,
            call_rust_mcp
        ])
        .run(tauri::generate_context!())
        .expect("error running PlanTerra Tauri app");
}`,
    mcp: `// src-tauri/src/mcp_server.rs
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub struct RustMcpServer {
    name: String,
    version: String,
}

impl RustMcpServer {
    pub fn new() -> Self {
        Self {
            name: "planterra-rust-mcp".to_string(),
            version: "1.0.0".to_string(),
        }
    }

    pub fn handle_request(&self, req: JsonRpcRequest) -> JsonRpcResponse {
        match req.method.as_str() {
            "initialize" => JsonRpcResponse { ... },
            "tools/list" => JsonRpcResponse {
                // search_multi_engine, generate_seasonal_schedule, sync_sqlite_db
            },
            "tools/call" => { ... }
        }
    }
}`,
    db: `// src-tauri/src/db.rs
use rusqlite::{params, Connection, Result};

pub struct Database {
    db_path: PathBuf,
}

impl Database {
    pub fn new(path: PathBuf) -> Result<Self> {
        let conn = Connection::open(&path)?;
        conn.execute_batch(r#"
            CREATE TABLE IF NOT EXISTS projects (...);
            CREATE TABLE IF NOT EXISTS plants (...);
            CREATE TABLE IF NOT EXISTS materials (...);
            CREATE TABLE IF NOT EXISTS maintenance_tasks (...);
        "#)?;
        Ok(Database { db_path: path })
    }
}`,
    cargo: `[package]
name = "planterra-desktop"
version = "0.1.0"
edition = "2021"

[dependencies]
tauri = { version = "2.0.0", features = [] }
rusqlite = { version = "0.31.0", features = ["bundled"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
tokio = { version = "1.38", features = ["full"] }
reqwest = { version = "0.12", features = ["json"] }
dirs = "5.0"`
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(fileSnippets[selectedFile]);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div
        className="w-full max-w-3xl bg-stone-900 border border-stone-750 rounded-2xl shadow-2xl text-stone-100 overflow-hidden my-8"
        style={{ backgroundColor: '#1c1917' }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-800 flex items-center justify-between bg-stone-850/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/30">
              <Monitor className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-stone-100">Cross-Platform Tauri & Rust Backend</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800">
                  v2.0 Native
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Runs as a high-performance native desktop application on Windows, macOS, and Linux
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-200 hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Quick Info Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-stone-850 rounded-xl border border-stone-800">
              <span className="text-stone-400 text-[10px] uppercase font-mono block">Windows Target</span>
              <span className="font-semibold text-stone-200 block mt-0.5">MSI / EXE Installer</span>
              <span className="text-[10px] text-cyan-400 font-mono">x86_64-pc-windows-msvc</span>
            </div>
            <div className="p-3 bg-stone-850 rounded-xl border border-stone-800">
              <span className="text-stone-400 text-[10px] uppercase font-mono block">macOS Target</span>
              <span className="font-semibold text-stone-200 block mt-0.5">DMG / APP Bundle</span>
              <span className="text-[10px] text-cyan-400 font-mono">Universal (Intel + Apple Silicon)</span>
            </div>
            <div className="p-3 bg-stone-850 rounded-xl border border-stone-800">
              <span className="text-stone-400 text-[10px] uppercase font-mono block">Linux Target</span>
              <span className="font-semibold text-stone-200 block mt-0.5">Debian (.deb) & AppImage</span>
              <span className="text-[10px] text-cyan-400 font-mono">x86_64-unknown-linux-gnu</span>
            </div>
          </div>

          {/* Quick Run Commands */}
          <div className="p-4 bg-stone-850 rounded-xl border border-stone-800 space-y-2">
            <h3 className="font-bold text-stone-200 flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-cyan-400" />
              Build Commands
            </h3>
            <div className="space-y-1.5">
              <div className="p-2.5 bg-black/60 rounded-lg font-mono text-[11px] text-stone-300 border border-stone-800">
                <span className="text-stone-500"># 1. Install Tauri CLI if needed</span>{"\n"}
                <span className="text-cyan-400">cargo install tauri-cli --version "^2.0.0"</span>
              </div>
              <div className="p-2.5 bg-black/60 rounded-lg font-mono text-[11px] text-stone-300 border border-stone-800">
                <span className="text-stone-500"># 2. Run Desktop application with hot-reloading</span>{"\n"}
                <span className="text-cyan-400">cargo tauri dev</span>
              </div>
              <div className="p-2.5 bg-black/60 rounded-lg font-mono text-[11px] text-stone-300 border border-stone-800">
                <span className="text-stone-500"># 3. Create optimized cross-platform native release installer</span>{"\n"}
                <span className="text-cyan-400">cargo tauri build</span>
              </div>
            </div>
          </div>

          {/* Rust Code Browser */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'main', label: 'main.rs' },
                  { id: 'mcp', label: 'mcp_server.rs' },
                  { id: 'db', label: 'db.rs' },
                  { id: 'cargo', label: 'Cargo.toml' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFile(f.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-colors ${
                      selectedFile === f.id
                        ? 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                        : 'text-stone-400 hover:text-stone-200 bg-stone-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <pre className="p-4 bg-black/70 rounded-xl font-mono text-[11px] text-cyan-300 overflow-x-auto max-h-64 border border-stone-800">
              {fileSnippets[selectedFile]}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
