import React, { useState, useEffect } from 'react';
import {
  X,
  Terminal,
  Play,
  Copy,
  Check,
  RefreshCw,
  Code2,
  Cpu,
  Layers,
  Radio
} from 'lucide-react';
import { fetchMCPTools, fetchMCPLogs, callMCPMethod } from '../services/geminiService';
import { MCPToolDef, MCPLog } from '../types/project';

interface MCPModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MCPModal: React.FC<MCPModalProps> = ({ isOpen, onClose }) => {
  const [tools, setTools] = useState<MCPToolDef[]>([]);
  const [logs, setLogs] = useState<MCPLog[]>([]);
  const [selectedTool, setSelectedTool] = useState<string>('search_multi_engine');
  const [paramInput, setParamInput] = useState<string>('{\n  "query": "wildlife pond marginal plants"\n}');
  const [toolResult, setToolResult] = useState<any>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const loadData = async () => {
    try {
      const data = await fetchMCPTools();
      setTools(data.tools || []);
      const mcpLogs = await fetchMCPLogs();
      setLogs(mcpLogs);
    } catch (err) {
      console.warn('Failed to load MCP info:', err);
    }
  };

  if (!isOpen) return null;

  const handleExecute = async () => {
    setIsExecuting(true);
    setToolResult(null);
    try {
      let parsedParams = {};
      try {
        parsedParams = JSON.parse(paramInput);
      } catch {
        throw new Error('Parameters must be valid JSON');
      }

      const res = await callMCPMethod('tools/call', {
        name: selectedTool,
        arguments: parsedParams,
      });
      setToolResult(res);
      await loadData();
    } catch (err: any) {
      setToolResult({ error: err.message });
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCopyClaudeConfig = () => {
    const config = {
      mcpServers: {
        planterra: {
          url: `${window.location.origin}/api/mcp/sse`,
          transport: "sse"
        }
      }
    };
    navigator.clipboard.writeText(JSON.stringify(config, null, 2));
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">Model Context Protocol (MCP) Server</h2>
                <span className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-ping" />
                  Active
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                JSON-RPC 2.0 &amp; SSE multi-search protocol endpoint for AI agents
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
          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800">
              <span className="text-stone-600 dark:text-stone-400 text-[10px] uppercase font-mono block">Endpoint URI</span>
              <span className="font-mono text-emerald-800 dark:text-emerald-400 font-semibold truncate block mt-0.5">/api/mcp</span>
            </div>
            <div className="p-3 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800">
              <span className="text-stone-600 dark:text-stone-400 text-[10px] uppercase font-mono block">Registered Tools</span>
              <span className="font-semibold text-stone-900 dark:text-stone-200 block mt-0.5">{tools.length || 4} Tools Available</span>
            </div>
            <div className="p-3 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800">
              <span className="text-stone-600 dark:text-stone-400 text-[10px] uppercase font-mono block">Supported Transports</span>
              <span className="font-semibold text-stone-900 dark:text-stone-200 block mt-0.5">HTTP POST, SSE, Tauri Stdio</span>
            </div>
          </div>

          {/* Interactive Tool Caller */}
          <div className="bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 p-4 space-y-3">
            <h3 className="font-bold text-stone-900 dark:text-stone-200 flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Execute Tool via JSON-RPC 2.0
            </h3>

            <div className="space-y-2">
              <label className="text-[11px] text-stone-600 dark:text-stone-400">Select MCP Tool</label>
              <select
                value={selectedTool}
                onChange={(e) => {
                  setSelectedTool(e.target.value);
                  if (e.target.value === 'search_multi_engine') {
                    setParamInput('{\n  "query": "wildlife pond marginal plants"\n}');
                  } else if (e.target.value === 'generate_seasonal_schedule') {
                    setParamInput('{\n  "timezone": "Europe/London",\n  "hemisphere": "Northern"\n}');
                  } else if (e.target.value === 'list_cached_skills') {
                    setParamInput('{\n  "scope": "all"\n}');
                  } else if (e.target.value === 'search_cached_skills') {
                    setParamInput('{\n  "query": "solar",\n  "limit": 5\n}');
                  } else {
                    setParamInput('{\n  "action": "status"\n}');
                  }
                }}
                className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100 font-mono text-xs focus:outline-none focus:border-emerald-600"
              >
                {tools.map(t => (
                  <option key={t.name} value={t.name}>{t.name} - {t.description}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] text-stone-600 dark:text-stone-400">Arguments (JSON Object)</label>
              <textarea
                rows={4}
                value={paramInput}
                onChange={(e) => setParamInput(e.target.value)}
                className="w-full font-mono text-[11px] p-3 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-xl text-emerald-800 dark:text-emerald-400 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleExecute}
                disabled={isExecuting}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium text-xs transition-colors disabled:opacity-50"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isExecuting ? 'Invoking MCP Tool...' : 'Invoke Tool'}</span>
              </button>
            </div>

            {toolResult && (
              <div className="mt-3 pt-3 border-t border-paper-300 dark:border-stone-800 space-y-1">
                <span className="text-[10px] font-mono text-stone-600 dark:text-stone-400">Tool Result:</span>
                <pre className="p-3 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-emerald-900 dark:text-emerald-300 overflow-x-auto max-h-48 border border-paper-300 dark:border-stone-800">
                  {JSON.stringify(toolResult, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* Connect External Agents (Claude Desktop Config) */}
          <div className="bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-stone-900 dark:text-stone-200 flex items-center gap-2">
                <Code2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                Claude Desktop &amp; External MCP Client Setup
              </h3>
              <button
                type="button"
                onClick={handleCopyClaudeConfig}
                className="flex items-center gap-1 text-[11px] text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300"
              >
                {copiedConfig ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedConfig ? 'Copied' : 'Copy JSON'}</span>
              </button>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              Add this block to your <code className="text-stone-800 dark:text-stone-300 font-mono">claude_desktop_config.json</code> to let your desktop Claude or custom AI agents interact with PlanTerra:
            </p>
            <pre className="p-3 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-stone-800 dark:text-stone-300 overflow-x-auto border border-paper-300 dark:border-stone-800">
{`{
  "mcpServers": {
    "planterra": {
      "url": "${window.location.origin}/api/mcp/sse",
      "transport": "sse"
    }
  }
}`}
            </pre>
          </div>

          {/* Recent Activity Log */}
          <div className="bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-stone-900 dark:text-stone-200 flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Live MCP Server Activity Stream ({logs.length})
              </h3>
              <button
                type="button"
                onClick={loadData}
                className="text-[11px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                Refresh
              </button>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto font-mono text-[11px] divide-y divide-paper-200 dark:divide-stone-800">
              {logs.map((log) => (
                <div key={log.id} className="pt-1.5 flex items-start justify-between gap-2 text-stone-700 dark:text-stone-300">
                  <span className="text-stone-500 shrink-0">[{log.timestamp}]</span>
                  <span className="text-emerald-800 dark:text-emerald-400 truncate flex-1">{log.method}</span>
                  {log.error ? (
                    <span className="text-rose-700 dark:text-rose-400 shrink-0">ERROR</span>
                  ) : (
                    <span className="text-sky-700 dark:text-sky-400 shrink-0">200 OK</span>
                  )}
                </div>
              ))}
              {logs.length === 0 && (
                <div className="text-stone-600 dark:text-stone-500 py-3 text-center italic font-sans">
                  No MCP calls logged yet. Execute a tool above or create a new project.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
