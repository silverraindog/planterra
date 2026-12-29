import React, { useState, useEffect } from 'react';
import {
  X,
  Cloud,
  RefreshCw,
  FolderSync,
  FileText,
  Database,
  ExternalLink,
  Download,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Lock
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  listPlanTerraDriveFiles,
  uploadSQLiteToGoogleDrive,
  uploadProjectReportToDrive,
  downloadSQLiteFromDrive,
  inspectDriveSQLiteBackupFull,
  computeBackupDiff,
  applyBackupMerge,
  saveLastBackupAt,
  BackupDiffEntry,
  BackupMergeChoice,
  DriveFileItem
} from '../services/googleDriveService';
import {
  saveProjectToSQLite,
  saveGlobalSkillToSQLite,
  saveInstructionProfilesToSQLite,
} from '../services/sqliteService';
import { LocalInstructionProfile, Project, ResearchGuide, normalizeBudgetConfig } from '../types/project';
import { getCachedExchangeRates, resolveConversionRate } from '../services/currencyService';
import { ResolvedRegion } from '../services/regionService';

interface GoogleDriveModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  activeProject: Project | null;
  localProjects?: Project[];
  resolvedRegion?: ResolvedRegion;
  onSignIn: () => void;
  onSignOut: () => void;
  isLoggingIn: boolean;
  autoBackupEnabled?: boolean;
  onToggleAutoBackup?: (enabled: boolean) => void;
  lastBackupAt?: string | null;
  onBackupCompleted?: (iso: string) => void;
  onProjectsMerged?: (merged: Project[], importedCount: number) => void;
  onGlobalDataMerged?: (data: {
    globalSkills?: ResearchGuide[];
    profiles?: LocalInstructionProfile[];
    activeProfileId?: string | null;
  }) => void;
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({
  isOpen,
  onClose,
  user,
  activeProject,
  localProjects = [],
  resolvedRegion,
  onSignIn,
  onSignOut,
  isLoggingIn,
  autoBackupEnabled = false,
  onToggleAutoBackup,
  lastBackupAt = null,
  onBackupCompleted,
  onProjectsMerged,
  onGlobalDataMerged,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isInspecting, setIsInspecting] = useState(false);
  const [mergePreview, setMergePreview] = useState<{
    file: DriveFileItem;
    entries: BackupDiffEntry[];
    choices: Record<string, BackupMergeChoice>;
    globalSkills: ResearchGuide[];
    profiles: LocalInstructionProfile[];
    activeProfileId: string | null;
    mergeGlobalData: boolean;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Destructive Confirmation Modal state
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    action: () => Promise<void>;
  } | null>(null);

  const fetchFiles = async () => {
    if (!user) return;
    setIsLoadingFiles(true);
    setErrorMessage(null);
    try {
      const driveFiles = await listPlanTerraDriveFiles();
      setFiles(driveFiles);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to list files from Google Drive');
    } finally {
      setIsLoadingFiles(false);
    }
  };

  useEffect(() => {
    if (isOpen && user) {
      fetchFiles();
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  // Handle SQLite Database upload with required confirmation
  const handleTriggerUploadSQLite = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Upload SQLite Database to Google Drive?',
      description: 'This will save your entire relational database (all projects, plants, materials, and schedules) to the "PlanTerra Projects" folder in your Google Drive. If a backup file already exists, it will be updated.',
      action: async () => {
        setIsUploading(true);
        setStatusMessage(null);
        setErrorMessage(null);
        try {
          const uploaded = await uploadSQLiteToGoogleDrive();
          const nowIso = new Date().toISOString();
          saveLastBackupAt(nowIso);
          onBackupCompleted?.(nowIso);
          setStatusMessage(`Successfully backed up database to Google Drive (${uploaded.name}).`);
          await fetchFiles();
        } catch (err: any) {
          setErrorMessage(err.message || 'Failed to upload database to Google Drive.');
        } finally {
          setIsUploading(false);
          setConfirmDialog(null);
        }
      }
    });
  };

  // Handle Project Markdown upload with confirmation
  const handleTriggerUploadReport = () => {
    if (!activeProject) return;
    setConfirmDialog({
      isOpen: true,
      title: `Export "${activeProject.name}" Report to Google Drive?`,
      description: `This will create or update a formatted Markdown document containing the executive summary, materials bill, expenses log, risks, maintenance schedule, photos summary, and citations in your Google Drive folder.`,
      action: async () => {
        setIsUploading(true);
        setStatusMessage(null);
        setErrorMessage(null);
        try {
          const cfg = normalizeBudgetConfig(activeProject.budgetConfig);
          const desired = cfg.useAppCurrency && resolvedRegion ? resolvedRegion.currency : cfg.displayCurrency;
          const snap = getCachedExchangeRates(cfg.baseCurrency);
          const rateInfo = resolveConversionRate(cfg.baseCurrency, desired, cfg.baseCurrency, snap, cfg.customRates);
          const displayCurrency = rateInfo ? desired : cfg.baseCurrency;
          const exchangeRate = rateInfo ? rateInfo.rate : 1;
          const locale = resolvedRegion && displayCurrency === resolvedRegion.currency ? resolvedRegion.locale : undefined;
          const uploaded = await uploadProjectReportToDrive(activeProject, {
            displayCurrency,
            exchangeRate,
            locale,
          });
          setStatusMessage(`Successfully created document on Google Drive (${uploaded.name}).`);
          await fetchFiles();
        } catch (err: any) {
          setErrorMessage(err.message || 'Failed to upload project report.');
        } finally {
          setIsUploading(false);
          setConfirmDialog(null);
        }
      }
    });
  };

  // Handle restore from drive with confirmation
  const handleTriggerRestore = (file: DriveFileItem) => {
    setConfirmDialog({
      isOpen: true,
      title: `Restore Database from "${file.name}"?`,
      description: `Warning: This operation will replace your current local SQLite database with the version from Google Drive (Modified: ${new Date(file.modifiedTime).toLocaleString()}). Any unsaved local edits will be replaced.`,
      action: async () => {
        setIsUploading(true);
        setStatusMessage(null);
        setErrorMessage(null);
        try {
          await downloadSQLiteFromDrive(file.id);
          setStatusMessage(`Database successfully restored from Google Drive! Reloading...`);
          setTimeout(() => window.location.reload(), 1500);
        } catch (err: any) {
          setErrorMessage(err.message || 'Failed to restore database from Google Drive.');
        } finally {
          setIsUploading(false);
          setConfirmDialog(null);
        }
      }
    });
  };

  const handleCompareBackup = async (file: DriveFileItem) => {
    setIsInspecting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const full = await inspectDriveSQLiteBackupFull(file.id);
      const entries = computeBackupDiff(localProjects, full.projects);
      const choices: Record<string, BackupMergeChoice> = {};
      for (const entry of entries) {
        choices[entry.projectId] = entry.defaultChoice;
      }
      setMergePreview({
        file,
        entries,
        choices,
        globalSkills: full.globalSkills,
        profiles: full.profiles,
        activeProfileId: full.activeProfileId,
        mergeGlobalData: full.globalSkills.length > 0 || full.profiles.length > 0,
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to inspect backup file from Google Drive.');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleApplyMerge = async () => {
    if (!mergePreview) return;
    setIsUploading(true);
    setErrorMessage(null);
    try {
      const { toSave, mergedAll, importedCount } = applyBackupMerge(
        mergePreview.entries,
        mergePreview.choices,
      );
      for (const proj of toSave) {
        await saveProjectToSQLite(proj);
      }
      if (mergePreview.mergeGlobalData) {
        for (const skill of mergePreview.globalSkills) {
          await saveGlobalSkillToSQLite(skill);
        }
        if (mergePreview.profiles.length > 0) {
          const nextActive = mergePreview.activeProfileId || mergePreview.profiles[0].id;
          await saveInstructionProfilesToSQLite(mergePreview.profiles, nextActive);
        }
        if (mergePreview.globalSkills.length > 0 || mergePreview.profiles.length > 0) {
          onGlobalDataMerged?.({
            globalSkills: mergePreview.globalSkills,
            profiles: mergePreview.profiles,
            activeProfileId: mergePreview.activeProfileId,
          });
        }
      }
      setMergePreview(null);
      setStatusMessage(
        importedCount > 0 || (mergePreview.mergeGlobalData && (mergePreview.globalSkills.length > 0 || mergePreview.profiles.length > 0))
          ? `Merged ${importedCount} project${importedCount === 1 ? '' : 's'}${mergePreview.mergeGlobalData && (mergePreview.globalSkills.length > 0 || mergePreview.profiles.length > 0) ? ' plus shared skills & Ollama profiles' : ''} from Google Drive.`
          : 'No remote changes were selected to merge.',
      );
      onProjectsMerged?.(mergedAll, importedCount);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to apply merge from Google Drive.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400 flex items-center justify-center border border-sky-200 dark:border-sky-500/30">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">Google Drive Cloud Synchronization</h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Backup projects and SQLite database files with your Google account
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
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Auth Status Strip */}
          {user ? (
            <div className="flex items-center justify-between p-3.5 bg-paper-100 dark:bg-stone-800/80 rounded-xl border border-paper-300 dark:border-stone-700">
              <div className="flex items-center gap-3">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="User" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-sky-700 font-bold text-xs flex items-center justify-center text-white">
                    {user.email?.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-200">{user.displayName || 'Connected Account'}</div>
                  <div className="text-[11px] text-stone-600 dark:text-stone-400">{user.email}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="text-xs text-rose-700 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 font-medium px-2.5 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <div className="p-6 bg-paper-100/80 dark:bg-stone-800/60 rounded-xl border border-paper-300 dark:border-stone-700 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-sky-100 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">Connect Google Drive</h3>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 max-w-md mx-auto">
                  Sign in with Google to enable automatic cloud backup of your SQLite database and garden plans.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={isLoggingIn}
                className="inline-flex items-center gap-2 bg-white hover:bg-stone-100 text-stone-900 border border-paper-300 dark:border-transparent font-medium text-xs px-4 py-2 rounded-xl shadow-xs dark:shadow transition-all"
              >
                {isLoggingIn ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.03 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                  </svg>
                )}
                <span>Sign in with Google</span>
              </button>
            </div>
          )}

          {/* Messages */}
          {statusMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Sync Action Buttons */}
          {user && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleTriggerUploadSQLite}
                disabled={isUploading}
                className="p-3.5 rounded-xl bg-white hover:bg-paper-100 dark:bg-stone-800/90 dark:hover:bg-stone-750 border border-paper-300 dark:border-stone-700 hover:border-amber-500/60 transition-all text-left group disabled:opacity-50"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs text-amber-800 dark:text-amber-300 group-hover:text-amber-900 dark:group-hover:text-amber-200 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    Sync SQLite to Drive
                  </span>
                  <FolderSync className={`w-3.5 h-3.5 text-stone-500 dark:text-stone-400 ${isUploading ? 'animate-spin' : ''}`} />
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                  Uploads full relational SQLite database file with all projects and items.
                </p>
              </button>

              <button
                type="button"
                onClick={handleTriggerUploadReport}
                disabled={isUploading || !activeProject}
                className="p-3.5 rounded-xl bg-white hover:bg-paper-100 dark:bg-stone-800/90 dark:hover:bg-stone-750 border border-paper-300 dark:border-stone-700 hover:border-sky-500/60 transition-all text-left group disabled:opacity-50"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs text-sky-800 dark:text-sky-300 group-hover:text-sky-900 dark:group-hover:text-sky-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    Upload Project Report
                  </span>
                  <FolderSync className={`w-3.5 h-3.5 text-stone-500 dark:text-stone-400 ${isUploading ? 'animate-spin' : ''}`} />
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                  Exports current project summary and planting guide as a Google Drive Markdown doc.
                </p>
              </button>
            </div>
          )}

          {/* Auto-backup toggle */}
          {user && onToggleAutoBackup && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-paper-100/80 dark:bg-stone-850/60 border border-paper-300 dark:border-stone-750">
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-stone-900 dark:text-stone-100">
                  Auto-backup to Google Drive
                </span>
                <span className="block text-[10px] text-stone-600 dark:text-stone-400">
                  {lastBackupAt
                    ? `Last synced: ${new Date(lastBackupAt).toLocaleString()}`
                    : 'Automatically saves a backup after project edits while signed in.'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoBackupEnabled}
                onClick={() => onToggleAutoBackup(!autoBackupEnabled)}
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                  autoBackupEnabled ? 'bg-emerald-600' : 'bg-stone-300 dark:bg-stone-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    autoBackupEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          )}

          {/* Conflict Merge Preview */}
          {mergePreview && (
            <div className="rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/30 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                    Compare &amp; Merge: {mergePreview.file.name}
                  </h4>
                  <p className="text-[10px] text-stone-600 dark:text-stone-400">
                    Choose which version to keep for each project before updating your local workspace.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMergePreview(null)}
                  className="text-[11px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                >
                  Close preview
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-paper-200 dark:divide-stone-800 rounded-lg border border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-900">
                {mergePreview.entries.map((entry) => {
                  const choice = mergePreview.choices[entry.projectId] || entry.defaultChoice;
                  const badge =
                    entry.status === 'remote_newer'
                      ? { label: 'Newer on Drive', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' }
                      : entry.status === 'local_newer'
                        ? { label: 'Newer Locally', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' }
                        : entry.status === 'remote_only'
                          ? { label: 'Drive Only', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' }
                          : entry.status === 'local_only'
                            ? { label: 'Local Only', cls: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300' }
                            : { label: 'Unchanged', cls: 'bg-paper-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400' };
                  return (
                    <div key={entry.projectId} className="p-2.5 flex items-center justify-between gap-2 flex-wrap text-[11px]">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">{entry.name}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${badge.cls}`}>{badge.label}</span>
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5 flex items-center gap-2 flex-wrap">
                          {entry.localSummary && <span>Local: {entry.localSummary}</span>}
                          {entry.remoteSummary && <span>Drive: {entry.remoteSummary}</span>}
                        </div>
                      </div>
                      {entry.status !== 'unchanged' && (
                        <select
                          aria-label={`Merge action for ${entry.name}`}
                          value={choice}
                          onChange={(e) =>
                            setMergePreview((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    choices: { ...prev.choices, [entry.projectId]: e.target.value as BackupMergeChoice },
                                  }
                                : null,
                            )
                          }
                          className="px-2 py-1 rounded border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 text-[10px] text-stone-800 dark:text-stone-200"
                        >
                          {entry.local && <option value="keep_local">Keep Local</option>}
                          {entry.remote && <option value="use_remote">Use Drive</option>}
                          {entry.local && entry.remote && <option value="keep_both">Keep Both</option>}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
              {(mergePreview.globalSkills.length > 0 || mergePreview.profiles.length > 0) && (
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-900 text-[11px] text-stone-800 dark:text-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergePreview.mergeGlobalData}
                    onChange={(e) =>
                      setMergePreview((prev) =>
                        prev ? { ...prev, mergeGlobalData: e.target.checked } : null,
                      )
                    }
                    className="accent-emerald-600"
                  />
                  <span>
                    Also import shared library ({mergePreview.globalSkills.length} global skill{mergePreview.globalSkills.length === 1 ? '' : 's'}, {mergePreview.profiles.length} Ollama instruction profile{mergePreview.profiles.length === 1 ? '' : 's'})
                  </span>
                </label>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMergePreview(null)}
                  className="px-3 py-1.5 text-[11px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleApplyMerge()}
                  disabled={isUploading}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors disabled:opacity-50"
                >
                  Apply Selected Merge
                </button>
              </div>
            </div>
          )}

          {/* Existing Files in Google Drive */}
          {user && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-stone-800 dark:text-stone-300">
                  Files in "PlanTerra Projects" Google Drive Folder ({files.length})
                </h3>
                <button
                  type="button"
                  onClick={fetchFiles}
                  disabled={isLoadingFiles}
                  className="text-[11px] text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {isLoadingFiles ? (
                <div className="py-8 text-center text-xs text-stone-600 dark:text-stone-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400" />
                  Loading Google Drive files...
                </div>
              ) : files.length > 0 ? (
                <div className="border border-paper-300 dark:border-stone-800 rounded-xl divide-y divide-paper-200 dark:divide-stone-800 overflow-hidden bg-white dark:bg-stone-850/60">
                  {files.map((file) => {
                    const isSqlite = file.name.endsWith('.sqlite') || file.mimeType.includes('sqlite');
                    return (
                      <div key={file.id} className="p-3 flex items-center justify-between gap-3 hover:bg-paper-100/80 dark:hover:bg-stone-800/50 transition-colors">
                        <div className="flex items-center gap-2.5 truncate">
                          {isSqlite ? (
                            <Database className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                          )}
                          <div className="truncate">
                            <div className="text-xs font-semibold text-stone-900 dark:text-stone-200 truncate">{file.name}</div>
                            <div className="text-[10px] text-stone-600 dark:text-stone-400">
                              Modified: {new Date(file.modifiedTime).toLocaleDateString()}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isSqlite && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleCompareBackup(file)}
                                disabled={isUploading || isInspecting}
                                className="px-2.5 py-1 bg-sky-50 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800 rounded-lg text-[11px] font-medium hover:bg-sky-100 dark:hover:bg-sky-900 transition-colors disabled:opacity-50"
                              >
                                {isInspecting ? 'Reading…' : 'Compare'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTriggerRestore(file)}
                                disabled={isUploading || isInspecting}
                                className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded-lg text-[11px] font-medium hover:bg-amber-100 dark:hover:bg-amber-900 transition-colors disabled:opacity-50"
                              >
                                Restore
                              </button>
                            </>
                          )}
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 text-stone-500 dark:text-stone-400 hover:text-sky-700 dark:hover:text-sky-400 transition-colors"
                              title="Open in Google Drive"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-stone-600 dark:text-stone-500 italic bg-paper-100/60 dark:bg-stone-850/30 rounded-xl border border-paper-300 dark:border-stone-800">
                  No PlanTerra files found on Google Drive yet. Click "Sync SQLite to Drive" above to create your first backup.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mandatory User Confirmation Dialog for Destructive Operations */}
        {confirmDialog && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-stone-950/50 dark:bg-black/80 backdrop-blur-md">
            <div className="w-full max-w-md bg-paper-50 dark:bg-stone-900 border border-amber-400 dark:border-amber-600/60 rounded-2xl p-5 shadow-2xl space-y-4">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-sm">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>{confirmDialog.title}</span>
              </div>
              <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                {confirmDialog.description}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-paper-300 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  className="px-3 py-1.5 text-xs text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDialog.action}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 dark:bg-amber-600 dark:hover:bg-amber-500 text-stone-950 font-bold text-xs rounded-lg transition-colors"
                >
                  Confirm &amp; Proceed
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
