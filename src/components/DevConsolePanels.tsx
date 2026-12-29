import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Database,
  Download,
  Monitor,
  Play,
  Terminal,
  Upload,
} from 'lucide-react';
import { Project } from '../types/project';
import { executeRawQuery, exportDatabaseBinary, importDatabaseBinary } from '../services/sqliteService';
import { callMCPMethod } from '../services/geminiService';
import { ToastTone } from './FeedbackUI';

interface DevConsolePanelsProps {
  activeTab: 'sqlite' | 'mcp' | 'rig' | 'tauri';
  project: Project;
  onOpenRigModal?: () => void;
  onNotify: (message: string, tone?: ToastTone, title?: string) => void;
}

export const DevConsolePanels: React.FC<DevConsolePanelsProps> = ({
  activeTab,
  project,
  onOpenRigModal,
  onNotify,
}) => {
  const [sqlQuery, setSqlQuery] = useState(
    `SELECT name, type, specifications FROM components WHERE project_id = '${project.id}';`
  );
  const [sqlResults, setSqlResults] = useState<{ columns: string[]; values: any[][] }[] | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);

  const [mcpSelectedTool, setMcpSelectedTool] = useState('search_multi_engine');
  const [mcpQueryInput, setMcpQueryInput] = useState('timber frame shed foundation or solar mppt sizing');
  const [mcpToolResult, setMcpToolResult] = useState<any>(null);
  const [isCallingMcp, setIsCallingMcp] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  useEffect(() => {
    setSqlQuery(`SELECT name, type, specifications FROM components WHERE project_id = '${project.id}';`);
    setSqlResults(null);
    setSqlError(null);
  }, [project.id]);

  const handleRunSQL = async () => {
    setSqlError(null);
    try {
      const res = await executeRawQuery(sqlQuery);
      setSqlResults(res);
    } catch (err: any) {
      setSqlError(err.message || 'SQL execution failed');
      setSqlResults(null);
    }
  };

  const handleExportSQLiteFile = () => {
    try {
      const bytes = exportDatabaseBinary();
      const blob = new Blob([bytes as any], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `planterra_${project.name.replace(/\s+/g, '_').toLowerCase()}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      onNotify(`Export error: ${err.message}`, 'error', 'SQLite Export Failed');
    }
  };

  const handleImportSQLiteFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const buffer = reader.result as ArrayBuffer;
        await importDatabaseBinary(new Uint8Array(buffer));
        onNotify('SQLite database imported successfully. Reloading workspace...', 'success', 'Import Complete');
        setTimeout(() => window.location.reload(), 650);
      } catch (err: any) {
        onNotify(`Import failed: ${err.message}`, 'error', 'SQLite Import Failed');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleRunMcpTool = async () => {
    setIsCallingMcp(true);
    setMcpToolResult(null);
    try {
      const res = await callMCPMethod('tools/call', {
        name: mcpSelectedTool,
        arguments: {
          query: mcpQueryInput,
          location: mcpQueryInput || project.location,
          category: project.category,
          projectName: project.name,
          projectCategory: project.category,
          timezone: project.timezone,
        },
      });
      setMcpToolResult(res);
    } catch (err: any) {
      setMcpToolResult({ error: err.message });
    } finally {
      setIsCallingMcp(false);
    }
  };

  const handleCopyConfig = () => {
    const config = {
      mcpServers: {
        planterra: {
          url: `${window.location.origin}/api/mcp/sse`,
          transport: 'sse',
        },
      },
    };
    navigator.clipboard.writeText(JSON.stringify(config, null, 2));
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2000);
  };

  if (activeTab === 'sqlite') {
    return (
      <div className="space-y-6">
        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Database className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                Live SQLite Database Engine (WASM + Rusqlite)
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Full relational SQLite storage running in-memory and synced to local disk / IndexedDB &amp; Google Drive.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportSQLiteFile}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-lg text-xs font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                Export .sqlite
              </button>
              <label className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-lg text-xs font-medium cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                <span>Import .sqlite</span>
                <input type="file" accept=".sqlite,.db" onChange={handleImportSQLiteFile} className="hidden" />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400 flex-wrap gap-1">
              <span>SQL Query Editor</span>
              <span className="font-mono text-[11px]">
                Tables: projects, components, materials, maintenance_tasks, citations, global_skills
              </span>
            </div>
            <textarea
              rows={3}
              value={sqlQuery}
              onChange={(e) => setSqlQuery(e.target.value)}
              className="w-full font-mono text-xs p-3 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl text-amber-900 dark:text-amber-300 focus:outline-none focus:border-amber-500 shadow-inner"
            />
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSqlQuery(`SELECT * FROM projects WHERE id = '${project.id}';`)}
                  className="text-[11px] text-stone-700 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200 bg-paper-200/80 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-transparent px-2 py-1 rounded transition-colors"
                >
                  Select Project
                </button>
                <button
                  type="button"
                  onClick={() => setSqlQuery(`SELECT name, type, specifications FROM components WHERE project_id = '${project.id}';`)}
                  className="text-[11px] text-stone-700 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200 bg-paper-200/80 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-transparent px-2 py-1 rounded transition-colors"
                >
                  Select Components
                </button>
                <button
                  type="button"
                  onClick={() => setSqlQuery(`SELECT item, category, estimated_cost, purchased FROM materials WHERE project_id = '${project.id}';`)}
                  className="text-[11px] text-stone-700 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200 bg-paper-200/80 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-transparent px-2 py-1 rounded transition-colors"
                >
                  Select Materials
                </button>
              </div>

              <button
                type="button"
                onClick={handleRunSQL}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-500 hover:bg-amber-400 dark:bg-amber-600 dark:hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Execute Query
              </button>
            </div>
          </div>

          {sqlError && (
            <div className="mt-4 p-3 bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs rounded-xl">
              {sqlError}
            </div>
          )}

          {sqlResults && sqlResults.length > 0 && (
            <div className="mt-5 space-y-3">
              <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                Query Results ({sqlResults[0].values.length} rows):
              </div>
              <div className="overflow-x-auto border border-paper-300 dark:border-stone-800 rounded-xl bg-white dark:bg-stone-900">
                <table className="w-full text-left text-xs divide-y divide-paper-200 dark:divide-stone-800 font-mono">
                  <thead className="bg-paper-200/70 dark:bg-stone-950 text-stone-600 dark:text-stone-400 text-[11px]">
                    <tr>
                      {sqlResults[0].columns.map((col, idx) => (
                        <th key={idx} className="py-2 px-3">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-200 dark:divide-stone-800 text-stone-800 dark:text-stone-300">
                    {sqlResults[0].values.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-paper-100/80 dark:hover:bg-stone-800/40">
                        {row.map((val, cIdx) => (
                          <td key={cIdx} className="py-2 px-3 truncate max-w-xs">
                            {val !== null ? String(val) : <span className="text-stone-500 dark:text-stone-600">NULL</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'mcp') {
    return (
      <div className="space-y-6">
        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Model Context Protocol (MCP) Server
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Standard JSON-RPC 2.0 &amp; SSE transport endpoint running at <code className="text-emerald-700 dark:text-emerald-400 font-mono">/api/mcp</code>
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyConfig}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-lg text-xs font-medium transition-colors"
            >
              {copiedConfig ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedConfig ? 'Copied' : 'Copy Claude Desktop Config'}</span>
            </button>
          </div>

          <div className="bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-xl p-4 space-y-3">
            <div className="text-xs font-semibold text-stone-900 dark:text-stone-200 flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Interactive MCP Tool Execution Playground
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Tool Method</label>
                <select
                  value={mcpSelectedTool}
                  onChange={(e) => setMcpSelectedTool(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="search_multi_engine">search_multi_engine</option>
                  <option value="search_weather_forecast">search_weather_forecast</option>
                  <option value="search_cached_skills">search_cached_skills</option>
                  <option value="get_cached_skill_doc">get_cached_skill_doc</option>
                  <option value="rig_provider_agent">rig_provider_agent</option>
                  <option value="generate_seasonal_schedule">generate_seasonal_schedule</option>
                  <option value="sync_sqlite_db">sync_sqlite_db</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Query Argument</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={mcpQueryInput}
                    onChange={(e) => setMcpQueryInput(e.target.value)}
                    placeholder="Enter query argument..."
                    className="flex-1 px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleRunMcpTool}
                    disabled={isCallingMcp}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Play className="w-3 h-3" />
                    <span>{isCallingMcp ? 'Calling...' : 'Call'}</span>
                  </button>
                </div>
              </div>
            </div>

            {mcpToolResult && (
              <div className="mt-3">
                <div className="text-[11px] text-stone-600 dark:text-stone-400 mb-1 font-mono">JSON-RPC 2.0 Response Result:</div>
                <pre className="p-3 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-emerald-900 dark:text-emerald-400 overflow-x-auto max-h-48 border border-paper-300 dark:border-stone-800">
                  {JSON.stringify(mcpToolResult, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'rig') {
    return (
      <div className="space-y-6">
        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                Rig.rs AI Provider Framework Integration
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Built with <a href="https://rig.rs/" target="_blank" rel="noopener noreferrer" className="text-amber-700 dark:text-amber-400 underline">rig.rs</a> (crate: <code className="text-amber-800 dark:text-amber-300">rig-core = &quot;0.47&quot;</code>) for unified LLM provider switching in Rust.
              </p>
            </div>

            {onOpenRigModal && (
              <button
                type="button"
                onClick={onOpenRigModal}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 dark:bg-amber-600 dark:hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs transition-colors"
              >
                Open Rig Hub
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
              <span className="font-bold text-amber-800 dark:text-amber-300 block">Rig Provider Client in Rust</span>
              <p className="text-stone-600 dark:text-stone-400 text-[11px]">
                Reads <code className="text-stone-800 dark:text-stone-300 font-mono">GEMINI_API_KEY</code> from the environment and instantiates completion models with type-safe tool execution.
              </p>
              <pre className="p-2.5 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-stone-800 dark:text-amber-300 border border-paper-300 dark:border-stone-800 overflow-x-auto">
{`let client = Gemini::from_env()?;
let model = client.completion("gemini-2.5-flash");
let agent = AgentBuilder::new(model)
    .preamble("Technical architect")
    .build();`}
              </pre>
            </div>

            <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
              <span className="font-bold text-emerald-800 dark:text-emerald-300 block">Multi-Provider Switching</span>
              <p className="text-stone-600 dark:text-stone-400 text-[11px]">
                Easily swap between Gemini, OpenAI, Anthropic, or local offline Ollama models without modifying prompt templates.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::gemini</span>
                <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::anthropic</span>
                <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::openai</span>
                <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::ollama</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md space-y-5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Monitor className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
              Cross-Platform Tauri &amp; Rust Native Backend
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800 font-mono">
              Windows • macOS • Linux
            </span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            PlanTerra includes a native Rust backend in <code className="text-cyan-800 dark:text-cyan-300 font-mono">src-tauri/</code> with native disk SQLite persistence, SSRF-hardened web research crawling, and local Ollama vision/text bridging.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
            <h3 className="font-bold text-xs text-cyan-800 dark:text-cyan-300">Run Desktop App with Tauri</h3>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              Prerequisites: Rust toolchain (<code className="text-stone-900 dark:text-stone-200 font-mono">curl --proto &apos;=https&apos; --tlsv1.2 -sSf https://sh.rustup.rs | sh</code>)
            </p>
            <pre className="p-3 bg-paper-200/80 dark:bg-black/60 rounded-lg text-xs font-mono text-stone-800 dark:text-cyan-400 border border-paper-300 dark:border-stone-800 overflow-x-auto">
              # Run in desktop dev mode{'\n'}
              cargo tauri dev{'\n\n'}
              # Build native installer (.msi, .dmg, .AppImage){'\n'}
              cargo tauri build
            </pre>
          </div>

          <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
            <h3 className="font-bold text-xs text-amber-800 dark:text-amber-300">Native Rust Backend Architecture</h3>
            <ul className="text-[11px] text-stone-700 dark:text-stone-400 space-y-1.5 list-disc list-inside">
              <li><code className="text-stone-900 dark:text-stone-200">src-tauri/Cargo.toml</code>: Tauri 2.0, Rig-core 0.47, Rusqlite 0.31</li>
              <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/rig_agent.rs</code>: Rig.rs Gemini &amp; multi-provider agent</li>
              <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/main.rs</code>: Native disk SQLite blob, SSRF-safe URL crawler &amp; Ollama vision/text bridge</li>
              <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/mcp_server.rs</code>: Native Rust MCP JSON-RPC 2.0</li>
              <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/db.rs</code>: Rusqlite tables &amp; relational queries</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
