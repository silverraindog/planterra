import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Database,
  HardDrive,
  Play,
  Download,
  Upload,
  RefreshCw,
  AlertCircle,
  Table,
} from 'lucide-react';
import {
  executeRawQuery,
  exportDatabaseBinary,
  getStorageInfo,
  importDatabaseBinary,
  SQLiteStorageInfo,
} from '../services/sqliteService';
import { ConfirmDialogOptions, ToastTone } from './FeedbackUI';

interface SQLiteModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeProjectName?: string;
  onNotify: (message: string, tone?: ToastTone, title?: string) => void;
  onConfirm: (options: ConfirmDialogOptions) => Promise<boolean>;
  onDatabaseImported?: () => Promise<void> | void;
}

const PRESET_QUERIES = [
  {
    label: 'Projects',
    sql: 'SELECT id, name, category, location, hemisphere, updated_at FROM projects ORDER BY updated_at DESC;',
  },
  {
    label: 'Materials',
    sql: 'SELECT item, category, quantity, estimated_cost, purchased, supplier_source FROM materials LIMIT 50;',
  },
  {
    label: 'Expenses',
    sql: 'SELECT date, title, category, amount, currency, vendor FROM expenses ORDER BY date DESC LIMIT 50;',
  },
  {
    label: 'Tasks',
    sql: 'SELECT season, priority, status, title, target_month FROM maintenance_tasks LIMIT 50;',
  },
  {
    label: 'Tables',
    sql: "SELECT name, type FROM sqlite_master WHERE type='table' ORDER BY name;",
  },
];

function formatBytes(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const SQLiteModal: React.FC<SQLiteModalProps> = ({
  isOpen,
  onClose,
  activeProjectName,
  onNotify,
  onConfirm,
  onDatabaseImported,
}) => {
  const [storageInfo, setStorageInfo] = useState<SQLiteStorageInfo | null>(null);
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);
  const [sqlQuery, setSqlQuery] = useState(PRESET_QUERIES[0].sql);
  const [queryResults, setQueryResults] = useState<{ columns: string[]; values: any[][] }[] | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshStorageInfo = useCallback(async () => {
    setIsLoadingInfo(true);
    try {
      const info = await getStorageInfo();
      setStorageInfo(info);
    } catch (err: any) {
      setQueryError(err?.message || 'Unable to inspect SQLite database.');
    } finally {
      setIsLoadingInfo(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setQueryError(null);
    void refreshStorageInfo();
  }, [isOpen, refreshStorageInfo]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRunQuery = async (sqlOverride?: string) => {
    const sql = (sqlOverride ?? sqlQuery).trim();
    if (!sql) return;
    setIsRunning(true);
    setQueryError(null);
    try {
      const res = await executeRawQuery(sql);
      setQueryResults(res);
      await refreshStorageInfo();
      if (res.length === 0) {
        onNotify('SQL statement executed successfully (no rows returned).', 'success');
      }
    } catch (err: any) {
      setQueryError(err?.message || 'SQL execution failed.');
      setQueryResults(null);
    } finally {
      setIsRunning(false);
    }
  };

  const handleExport = () => {
    try {
      const bytes = exportDatabaseBinary();
      const blob = new Blob([bytes as BlobPart], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const safeName = (activeProjectName || 'workspace').toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const a = document.createElement('a');
      a.href = url;
      a.download = `planterra_${safeName}.sqlite`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify(`Exported SQLite backup (${formatBytes(bytes.byteLength)}).`, 'success', 'Database Exported');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to export SQLite database.', 'error', 'Export Failed');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const confirmed = await onConfirm({
      title: 'Replace Local Database?',
      message: `Importing "${file.name}" (${formatBytes(file.size)}) will replace all projects currently stored in your local SQLite database.`,
      confirmLabel: 'Import Database',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      const buffer = await file.arrayBuffer();
      await importDatabaseBinary(new Uint8Array(buffer));
      await refreshStorageInfo();
      setQueryResults(null);
      if (onDatabaseImported) {
        await onDatabaseImported();
      }
      onNotify(`Imported "${file.name}" into IndexedDB-backed SQLite.`, 'success', 'Database Imported');
    } catch (err: any) {
      onNotify(err?.message || 'Could not import SQLite binary file.', 'error', 'Import Failed');
    }
  };

  const quotaPct =
    storageInfo?.usageBytes && storageInfo?.quotaBytes && storageInfo.quotaBytes > 0
      ? Math.min(100, Math.max(0.5, (storageInfo.usageBytes / storageInfo.quotaBytes) * 100))
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sqlite-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30 shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="sqlite-modal-title" className="text-base font-bold text-stone-900 dark:text-stone-100">
                  SQLite Storage &amp; SQL Console
                </h2>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {storageInfo?.backend === 'tauri-disk'
                    ? 'Native Disk Engine'
                    : storageInfo?.backend === 'localstorage'
                      ? 'localStorage Fallback'
                      : 'IndexedDB Engine'}
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Inspect tables, run SQL queries, check local storage quota, and import/export `.sqlite` snapshots
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SQLite console"
            className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Storage Diagnostics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-paper-100/70 dark:bg-stone-850 border border-paper-300 dark:border-stone-800 space-y-2 md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Database Size &amp; Storage Quota
                </span>
                <button
                  type="button"
                  onClick={() => void refreshStorageInfo()}
                  disabled={isLoadingInfo}
                  className="inline-flex items-center gap-1 text-[11px] text-stone-600 dark:text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingInfo ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <div>
                  <span className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                    {formatBytes(storageInfo?.dbBytes)}
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 ml-2">
                    SQLite binary (
                    {storageInfo?.backend === 'tauri-disk'
                      ? storageInfo.diskPath || 'planterra.sqlite'
                      : storageInfo?.backend === 'indexeddb'
                        ? 'planterra_db / sqlite_store'
                        : 'localStorage'}
                    )
                  </span>
                </div>
                {storageInfo?.quotaBytes ? (
                  <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                    Origin usage: {formatBytes(storageInfo.usageBytes)} / {formatBytes(storageInfo.quotaBytes)}
                  </span>
                ) : null}
              </div>
              <div className="h-2 w-full rounded-full bg-paper-300/70 dark:bg-stone-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                  style={{ width: `${quotaPct !== null ? Math.max(quotaPct, 1) : 2}%` }}
                />
              </div>
              <p className="text-[11px] text-stone-600 dark:text-stone-400">
                {storageInfo?.backend === 'tauri-disk'
                  ? 'Desktop builds write the SQLite database directly to disk in your OS application data directory for offline durability.'
                  : "IndexedDB stores the raw binary without base64 bloat, supporting large receipts and work progress photos beyond localStorage's ~5 MB cap."}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-paper-100/70 dark:bg-stone-850 border border-paper-300 dark:border-stone-800 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <span className="font-bold text-stone-800 dark:text-stone-200 block">Backup &amp; Restore</span>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Portable standard SQLite 3 binary format compatible with DB Browser and Tauri desktop.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .sqlite File</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-semibold text-xs transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import .sqlite File</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".sqlite,.db,.sqlite3"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* Table Row Counts */}
          {storageInfo && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: 'projects', count: storageInfo.tableCounts.projects },
                { label: 'components', count: storageInfo.tableCounts.components },
                { label: 'materials', count: storageInfo.tableCounts.materials },
                { label: 'maintenance_tasks', count: storageInfo.tableCounts.maintenance_tasks },
                { label: 'expenses', count: storageInfo.tableCounts.expenses },
                { label: 'citations', count: storageInfo.tableCounts.citations },
                { label: 'global_skills', count: storageInfo.tableCounts.global_skills },
                { label: 'instruction_profiles', count: storageInfo.tableCounts.instruction_profiles },
              ].map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => {
                    const q = `SELECT * FROM ${t.label} LIMIT 50;`;
                    setSqlQuery(q);
                    void handleRunQuery(q);
                  }}
                  className="p-2.5 rounded-xl bg-white dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-emerald-500/60 text-left transition-colors"
                >
                  <span className="flex items-center gap-1 text-[10px] font-mono text-stone-500 dark:text-stone-400 truncate">
                    <Table className="w-3 h-3 shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </span>
                  <span className="block mt-1 text-base font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                    {t.count}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* SQL Query Runner */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-stone-900 dark:text-stone-100">SQL Query Runner</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {PRESET_QUERIES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSqlQuery(preset.sql);
                      void handleRunQuery(preset.sql);
                    }}
                    className="px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 hover:border-emerald-500 text-[11px] font-medium text-stone-700 dark:text-stone-300 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <textarea
                rows={3}
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                spellCheck={false}
                placeholder="SELECT * FROM projects;"
                className="w-full p-3 rounded-xl font-mono text-xs bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 resize-y"
              />
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => void handleRunQuery()}
                  disabled={isRunning}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-colors disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isRunning ? 'Running...' : 'Execute Query'}</span>
                </button>
              </div>
            </div>

            {queryError && (
              <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-mono">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words">{queryError}</span>
              </div>
            )}

            {queryResults && queryResults.length > 0 && (
              <div className="space-y-3">
                {queryResults.map((resultSet, rIdx) => (
                  <div
                    key={rIdx}
                    className="rounded-xl border border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-950 overflow-hidden"
                  >
                    <div className="px-3 py-1.5 bg-paper-100 dark:bg-stone-850 border-b border-paper-300 dark:border-stone-800 text-[10px] font-mono text-stone-600 dark:text-stone-400">
                      Result Set {rIdx + 1} · {resultSet.values.length} row{resultSet.values.length === 1 ? '' : 's'}
                    </div>
                    <div className="overflow-x-auto max-h-64">
                      <table className="w-full text-left text-[11px] font-mono">
                        <thead className="bg-paper-100/70 dark:bg-stone-900 sticky top-0 border-b border-paper-300 dark:border-stone-800">
                          <tr>
                            {resultSet.columns.map((col) => (
                              <th key={col} className="px-3 py-2 font-semibold text-stone-700 dark:text-stone-300 whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-paper-200 dark:divide-stone-800/70">
                          {resultSet.values.map((row, rowIdx) => (
                            <tr key={rowIdx} className="hover:bg-paper-100/60 dark:hover:bg-stone-900/60">
                              {row.map((val, colIdx) => {
                                const displayVal =
                                  val === null || val === undefined
                                    ? 'NULL'
                                    : typeof val === 'string' && val.length > 90
                                      ? `${val.slice(0, 87)}…`
                                      : String(val);
                                return (
                                  <td key={colIdx} className="px-3 py-1.5 text-stone-800 dark:text-stone-300 whitespace-nowrap max-w-[260px] truncate">
                                    {displayVal}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
