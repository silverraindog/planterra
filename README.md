# PlanTerra

PlanTerra is a cross-platform, domain-agnostic project planning workspace for gardens, ponds, timber-frame structures, off-grid solar arrays, greenhouses, rainwater systems, workshops, and custom DIY builds. It combines AI-assisted research and planning with an embedded Model Context Protocol (MCP) server, a [Rig.rs](https://rig.rs/) Rust AI provider backend, local SQLite persistence, Google Drive synchronization, and Tauri v2 desktop packaging for Windows, Linux, and macOS.

## Features

- **Domain-Agnostic AI Project Generation**: Describe any project along with location, timezone, hemisphere, and site conditions to generate a structured summary, inspiration ideas, step-by-step construction guide, pitfalls, components, bill of materials, maintenance tasks, and web citations.
- **Maintenance Kanban Board & Seasonal Grid**:
  - Track maintenance tasks across **To Do**, **In Progress**, and **Completed** columns with native drag-and-drop (including intra-column reordering and accessible previous/next column controls).
  - Filter tasks by season (`Spring`, `Summer`, `Autumn`, `Winter`, `Year-round`) and priority (`High`, `Medium`, `Low`), monitor completion progress, and add tasks directly into any column.
  - Switch between the **Kanban Board** and the 4-season **Seasonal Grid** at any time; task status persists to SQLite and stays synchronized with completion metrics and exports.
- **Dynamic Structured Tables**: Manage project components/assemblies and bill of materials with live cost totals, purchase tracking, readiness toggles, and quick-add forms.
- **Seasonal Schedule & Location Awareness**: Organize phased timelines and weather-aware tasks across a 12-month calendar tuned to the project's timezone and hemisphere.
- **Markdown & PDF Report Export**: Export the active project's overview, construction guide, bill of materials, maintenance tasks (with current status), and citations as formatted Markdown (`.md`) or PDF (`.pdf`) via `jsPDF`.
- **SQLite Persistence & SQL Console**: Stores projects, components, materials, maintenance tasks, and citations in an embedded SQLite database (`sql.js` WebAssembly in the browser with automatic schema migration, `rusqlite` in the Tauri Rust backend). Run custom SQL queries and import/export `.sqlite` binaries directly from the UI.
- **Google Drive Sync**: Sign in with Google via Firebase Authentication (using the least-privilege `https://www.googleapis.com/auth/drive.file` scope) to back up your SQLite database or upload formatted project reports to a `PlanTerra Projects` folder in Google Drive.
- **Model Context Protocol (MCP) Server**: Built-in JSON-RPC 2.0 and SSE MCP server endpoints for tool discovery, multi-engine search, seasonal schedule generation, and inspection via the in-app MCP Inspector.
- **Rig.rs Rust Backend (`rig-core 0.47`)**: Modular Rust agent layer in `src-tauri/src/rig_agent.rs` configured for [Rig.rs](https://rig.rs/) providers (Gemini, with status metadata for Anthropic, OpenAI, and local Ollama).
- **Cross-Platform Desktop Builds (Tauri v2)**: Packages the workspace for Windows (`.msi`, `.exe`), Linux (`.AppImage`, `.deb`), and macOS (`.dmg`, `.app`) using GitHub Actions and [Semantic Versioning 2.0.0](https://semver.org/).

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript 5.7, Vite 8, Tailwind CSS v4, `lucide-react` |
| Web Server & MCP | Node.js 22, Express 4, `tsx`, `@google/genai` |
| Desktop & Rust Backend | Tauri v2, Rust (edition 2021), `rig-core` 0.47, `tokio`, `reqwest`, `serde` |
| Database | `sql.js` (SQLite WASM in web), `rusqlite` (bundled SQLite in desktop) |
| Cloud Sync & Export | Firebase Auth (`firebase`), Google Drive REST API, `jsPDF` |
| CI/CD | GitHub Actions (`ci.yml`, `release.yml`), `tauri-apps/tauri-action` |

## Repository Structure

```text
.
├── .github/workflows/
│   ├── ci.yml                     # Lint, build, and cross-platform cargo check
│   └── release.yml                # SemVer-validated Windows/Linux/macOS release build
├── scripts/
│   └── bump-version.js            # Syncs SemVer across package.json, tauri.conf.json, Cargo.toml
├── src/
│   ├── components/
│   │   ├── ExportReportModal.tsx  # Markdown & PDF export modal
│   │   ├── GoogleDriveModal.tsx   # Google Drive backup & report upload modal
│   │   ├── Header.tsx             # Project switcher and toolbar
│   │   ├── MCPModal.tsx           # MCP server connection details
│   │   ├── MaintenanceKanbanBoard.tsx # Drag-and-drop Kanban board (To Do / In Progress / Completed)
│   │   ├── NewProjectModal.tsx    # New project creation wizard
│   │   ├── ProjectTabs.tsx        # Main workspace tabs and modals
│   │   ├── RigModal.tsx           # Rig.rs provider overview
│   │   └── TauriModal.tsx         # Desktop build & packaging info
│   ├── services/
│   │   ├── authService.ts         # Firebase Google Auth & Drive OAuth scope handling
│   │   ├── geminiService.ts       # Client helpers for generation and MCP calls
│   │   ├── googleDriveService.ts  # Google Drive folder, SQLite, and Markdown upload
│   │   ├── reportExportService.ts # Markdown and PDF report generation
│   │   └── sqliteService.ts       # sql.js lifecycle, schema migration, CRUD, import/export
│   ├── types/
│   │   └── project.ts             # Shared TypeScript interfaces and TaskStatus helpers
│   ├── App.tsx                    # Root application shell and starter project
│   └── index.css                  # Tailwind CSS v4 entry point
├── src-tauri/
│   ├── Cargo.toml                 # Rust crate & Tauri/Rig dependencies
│   ├── tauri.conf.json            # Tauri v2 window and bundle configuration
│   └── src/
│       ├── main.rs                # Tauri entry point
│       ├── db.rs                  # Native rusqlite schema and migrations
│       ├── mcp_server.rs          # Native MCP server module
│       └── rig_agent.rs           # Rig.rs agent implementation
├── server.ts                      # Express server, Vite middleware, API & MCP endpoints
├── package.json
└── vite.config.ts
```

## Prerequisites

- **Node.js** 22+ and **npm** 10+
- **Gemini API key** (`GEMINI_API_KEY`) for AI project generation with web grounding
- **For desktop builds (optional)**:
  - [Rust](https://www.rust-lang.org/tools/install) stable toolchain and Cargo
  - Tauri CLI (`npm install -D @tauri-apps/cli` or `cargo install tauri-cli --version "^2.0.0"`)
  - Platform prerequisites (on Ubuntu/Debian: `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`, `xdg-utils`, `rpm`, `build-essential`, `libssl-dev`)
  - App icons matching `src-tauri/tauri.conf.json` (`src-tauri/icons/`)
- **For Google Drive sync (optional)**:
  - A Firebase project with Google Sign-In enabled and the Google Drive API enabled, configured in `firebase-applet-config.json` at the repository root.

## Environment Variables

Copy `.env.example` to `.env` and populate your values (never commit `.env` or secret keys):

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI generation | API key used server-side by `server.ts` and `src-tauri/src/rig_agent.rs`. |
| `APP_URL` | Optional | Public URL where the app is hosted (used for self-referential links/callbacks). |
| `PORT` | Optional | Server port for `server.ts` (defaults to `3000`). |

## Getting Started

### Web Application (Development)

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. `server.ts` serves both the Vite React frontend and the Express API/MCP endpoints on port `3000`.

### Web Application (Production Build)

```bash
npm run build
npm start
```

### Desktop Application (Tauri v2)

```bash
# Development mode (launches Vite + native window)
npx tauri dev

# Release bundle for your current OS
npx tauri build
```

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Express + Vite development server on port 3000 (`tsx server.ts`). |
| `npm run build` | Build the production frontend bundle into `dist/`. |
| `npm start` | Run the Express server serving `dist/` and API routes. |
| `npm run preview` | Preview the built Vite bundle locally. |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`). |
| `npm run clean` | Remove build artifacts (`dist`, `server.js`). |
| `npm run release:patch` | Bump patch version (`0.1.0` -> `0.1.1`) across `package.json`, `tauri.conf.json`, and `Cargo.toml`. |
| `npm run release:minor` | Bump minor version (`0.1.0` -> `0.2.0`) across all three manifests. |
| `npm run release:major` | Bump major version (`0.1.0` -> `1.0.0`) across all three manifests. |

You can also pass an explicit SemVer or pre-release string directly:

```bash
node scripts/bump-version.js 1.2.0-rc.1
```

## API & MCP Server Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/project/generate` | Generates a structured project plan with citations and seasonal tasks. |
| `POST` | `/api/mcp` | MCP JSON-RPC 2.0 endpoint (`initialize`, `tools/list`, `tools/call`, `resources/list`). |
| `GET` | `/api/mcp/tools` | Lists available MCP tool definitions and server metadata. |
| `GET` | `/api/mcp/sse` | Server-Sent Events transport stream for MCP clients. |
| `GET` | `/api/mcp/logs` | Returns recent MCP invocation logs for inspection. |
| `GET` | `/api/rig/status` | Reports Rig.rs (`rig-core`) framework and supported provider metadata. |
| `GET` | `/api/tauri/status` | Reports Tauri v2 desktop configuration metadata. |

### Registered MCP Tools

- `search_multi_engine` — Multi-engine reference search across project topics.
- `generate_project_plan` — End-to-end structured project planning.
- `generate_seasonal_schedule` — Timezone-aware seasonal scheduling.
- `sync_sqlite_db` — SQLite synchronization helper.
- `rig_provider_agent` — Provider-routed agent prompt via Rig.rs configuration.

### Connecting an External MCP Client

With the server running locally, point an SSE-compatible MCP client to:

```json
{
  "mcpServers": {
    "planterra": {
      "url": "http://localhost:3000/api/mcp/sse",
      "transport": "sse"
    }
  }
}
```

## Releases & CI/CD (Semantic Versioning)

- **Continuous Integration (`.github/workflows/ci.yml`)**: Runs on pushes and pull requests to `main`. Validates frontend linting/build (`npm run lint`, `npm run build`) and runs `cargo check` inside `src-tauri/` on Ubuntu, Windows, and macOS.
- **Multi-Platform Releases & Packages (`.github/workflows/release.yml`)**: Runs when pushing a SemVer tag matching `v*.*.*` (e.g., `v0.1.0`, `v1.2.0-rc.1`) or manually via **Actions -> Release & Package -> Run workflow** (choosing `exact`, `patch`, `minor`, or `major`, with an optional draft toggle).
  1. Validates the version against [SemVer 2.0.0](https://semver.org/) (auto-bumping above the latest `v*` tag and `package.json` for `patch`/`minor`/`major`) and marks versions containing `-` as pre-releases.
  2. Syncs the resolved version across `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` via `scripts/bump-version.js`.
  3. Builds all platform packages in parallel:
     - **Windows (`windows-latest`)**: `.msi` and `-setup.exe` installers
     - **Linux (`ubuntu-24.04`)**: `.AppImage`, `.deb`, and `.rpm` packages
     - **macOS (`macos-latest`)**: Universal `.dmg` and `.app.tar.gz` (Apple Silicon & Intel)
     - **Web / Server Archive**: `planterra-web-v<version>.tar.gz`
     - **GitHub Packages (GHCR)**: Multi-stage Docker image published to `ghcr.io/<owner>/<repo>:<version>` (skipped when running as a draft; `latest` updated for stable releases)
  4. Generates `SHA256SUMS.txt` and publishes a single GitHub Release with auto-generated release notes and all attached assets.

### Cutting a Release

Either trigger **Release & Package** directly from the GitHub **Actions** tab, or push a version tag:

```bash
npm run release:minor
git commit -am "chore(release): bump to v0.2.0"
git tag -a v0.2.0 -m "Release v0.2.0"
git push origin main --tags
```
