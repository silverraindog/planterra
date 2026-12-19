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
  CheckCircle2,
  GitBranch,
  Tag,
  ExternalLink,
  Layers
} from 'lucide-react';

interface TauriModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TauriModal: React.FC<TauriModalProps> = ({ isOpen, onClose }) => {
  const [selectedFile, setSelectedFile] = useState<'workflow' | 'main' | 'mcp' | 'db' | 'cargo'>('workflow');
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const fileSnippets = {
    workflow: `# .github/workflows/release.yml
name: Release & Package

on:
  push:
    tags:
      - 'v[0-9]+.[0-9]+.[0-9]+*'
  workflow_dispatch:
    inputs:
      bump_type:
        type: choice
        options: ['exact', 'patch', 'minor', 'major']
        default: 'exact'
      version:
        default: '0.1.0'
      draft:
        type: boolean
        default: false

jobs:
  prepare:
    runs-on: ubuntu-24.04
    # Validates SemVer 2.0.0 and computes version_tag / image_name / image_tag

  build-desktop:
    needs: prepare
    strategy:
      fail-fast: false
      matrix:
        include:
          - label: 'Windows x64'
            platform: 'windows-latest'
          - label: 'Linux x64'
            platform: 'ubuntu-24.04' # NO_STRIP=true, .AppImage / .deb / .rpm
          - label: 'macOS Universal'
            platform: 'macos-latest' # --target universal-apple-darwin
    runs-on: \${{ matrix.platform }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - uses: dtolnay/rust-toolchain@stable
      - run: npm install --legacy-peer-deps
      - uses: tauri-apps/tauri-action@v1
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          NO_STRIP: \${{ matrix.platform == 'ubuntu-24.04' && 'true' || '' }}

  build-web:        # Builds planterra-web-vX.Y.Z.tar.gz
  publish-container: # Pushes ghcr.io/<owner>/<repo>:<version> (non-draft)
  publish-release:  # Single race-free job generating SHA256SUMS.txt + softprops/action-gh-release@v2`,
    main: `// src-tauri/src/main.rs
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod mcp_server;
mod rig_agent;

use db::{Database, ProjectRecord};
use mcp_server::{JsonRpcRequest, JsonRpcResponse, RustMcpServer};
use rig_agent::RigManager;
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

fn main() {
    tauri::Builder::default()
        .manage(AppState {
            db: Mutex::new(Database::new("planterra.sqlite".into()).ok()),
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
            "tools/list" => JsonRpcResponse { ... },
            "tools/call" => JsonRpcResponse { ... },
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
            CREATE TABLE IF NOT EXISTS components (...);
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

[build-dependencies]
tauri-build = { version = "2.0.0", features = [] }

[dependencies]
tauri = { version = "2.0.0", features = [] }
tauri-plugin-fs = "2.0.0"
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
rusqlite = { version = "0.31.0", features = ["bundled"] }
tokio = { version = "1.38", features = ["full"] }
dirs = "5.0"
anyhow = "1.0"
rig-core = { version = "0.47", features = ["reqwest"] }`
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(fileSnippets[selectedFile]);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-4xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-100 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 flex items-center justify-center border border-cyan-200 dark:border-cyan-500/30">
              <Monitor className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">Cross-Platform Desktop &amp; GitHub Actions Matrix</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800">
                  Tauri v2 • SemVer 2.0.0
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Automated multi-platform CI/CD compiling 3 platform releases (Windows, Linux, macOS)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* 3 Platform Targets Matrix */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-stone-900 dark:text-stone-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                Release &amp; Package Deliverables (Desktop, Web, GHCR)
              </span>
              <a
                href="https://semver.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1"
              >
                <span>Semantic Versioning Spec</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 hover:border-cyan-500/50 transition-colors">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-stone-600 dark:text-stone-400 text-[10px] uppercase font-mono">1. Windows Target</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-transparent font-mono">x86_64</span>
                </div>
                <span className="font-bold text-stone-900 dark:text-stone-200 block text-xs">PlanTerra Setup (.msi &amp; .exe)</span>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-1">
                  Compiled on <code className="text-stone-800 dark:text-stone-300">windows-latest</code> runner via WiX &amp; NSIS bundlers.
                </p>
              </div>

              <div className="p-3.5 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 hover:border-cyan-500/50 transition-colors">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-stone-600 dark:text-stone-400 text-[10px] uppercase font-mono">2. Linux Target</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-transparent font-mono">x86_64</span>
                </div>
                <span className="font-bold text-stone-900 dark:text-stone-200 block text-xs">PlanTerra (.AppImage, .deb &amp; .rpm)</span>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-1">
                  Compiled on <code className="text-stone-800 dark:text-stone-300">ubuntu-24.04</code> with WebKit2GTK 4.1, Ayatana AppIndicator &amp; <code className="text-stone-800 dark:text-stone-300">NO_STRIP=true</code>.
                </p>
              </div>

              <div className="p-3.5 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 hover:border-cyan-500/50 transition-colors">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-stone-600 dark:text-stone-400 text-[10px] uppercase font-mono">3. macOS &amp; Web</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-transparent font-mono">Universal</span>
                </div>
                <span className="font-bold text-stone-900 dark:text-stone-200 block text-xs">.dmg, .app.tar.gz &amp; Web/GHCR</span>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-1">
                  Built on <code className="text-stone-800 dark:text-stone-300">macos-latest</code> plus <code className="text-stone-800 dark:text-stone-300">planterra-web.tar.gz</code> &amp; GHCR container.
                </p>
              </div>
            </div>
          </div>

          {/* SemVer Version Bumper & Release Instructions */}
          <div className="p-4 bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 space-y-2.5">
            <h3 className="font-bold text-stone-900 dark:text-stone-200 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Automated SemVer Bumping &amp; Release Trigger
            </h3>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              Run any of these commands to increment the version according to <a href="https://semver.org/" target="_blank" rel="noopener noreferrer" className="text-amber-700 dark:text-amber-400 underline">Semantic Versioning 2.0.0</a> (MAJOR.MINOR.PATCH) and sync all config files:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="p-2.5 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] border border-paper-300 dark:border-stone-800">
                <span className="text-stone-600 dark:text-stone-400 block text-[10px]">Bugfixes / Tweaks</span>
                <span className="text-emerald-800 dark:text-emerald-400 font-bold">npm run release:patch</span>
                <span className="text-stone-500 block text-[10px] mt-0.5">1.0.0 → 1.0.1</span>
              </div>
              <div className="p-2.5 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] border border-paper-300 dark:border-stone-800">
                <span className="text-stone-600 dark:text-stone-400 block text-[10px]">New Backward-Compatible Features</span>
                <span className="text-sky-800 dark:text-sky-400 font-bold">npm run release:minor</span>
                <span className="text-stone-500 block text-[10px] mt-0.5">1.0.1 → 1.1.0</span>
              </div>
              <div className="p-2.5 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] border border-paper-300 dark:border-stone-800">
                <span className="text-stone-600 dark:text-stone-400 block text-[10px]">Breaking Architecture Changes</span>
                <span className="text-amber-800 dark:text-amber-400 font-bold">npm run release:major</span>
                <span className="text-stone-500 block text-[10px] mt-0.5">1.1.0 → 2.0.0</span>
              </div>
            </div>

            <div className="p-2.5 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-800">
              <span className="text-stone-500"># Pushing git tags triggers the GitHub Actions matrix build:</span>{"\n"}
              <span className="text-cyan-800 dark:text-cyan-400">git tag -a v1.0.0 -m "Release v1.0.0" &amp;&amp; git push origin main --tags</span>
            </div>
          </div>

          {/* Code Viewer: Workflow & Rust Backend */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'workflow', label: 'release.yml' },
                  { id: 'main', label: 'main.rs' },
                  { id: 'mcp', label: 'mcp_server.rs' },
                  { id: 'db', label: 'db.rs' },
                  { id: 'cargo', label: 'Cargo.toml' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFile(f.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-colors border ${
                      selectedFile === f.id
                        ? 'bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border-cyan-300 dark:border-cyan-800'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 bg-white dark:bg-stone-800 border-paper-300 dark:border-transparent'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-[11px] text-cyan-700 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <pre className="p-4 bg-paper-200/80 dark:bg-black/70 rounded-xl font-mono text-[11px] text-stone-800 dark:text-cyan-300 overflow-x-auto max-h-64 border border-paper-300 dark:border-stone-800">
              {fileSnippets[selectedFile]}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
