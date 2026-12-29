import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Project, ProjectIdea, ResearchGuide, LocalInstructionProfile, addDaysIso, createDefaultBudgetConfig, createDefaultTimeline, normalizeBudgetConfig, toLocalIsoDate } from './types/project';
import { Header } from './components/Header';
import { ProjectTabs } from './components/ProjectTabs';
import { NewProjectModal } from './components/NewProjectModal';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { MCPModal } from './components/MCPModal';
import { TauriModal } from './components/TauriModal';
import { RigModal } from './components/RigModal';
import { ExportReportModal } from './components/ExportReportModal';
import { SettingsModal } from './components/SettingsModal';
import { SQLiteModal } from './components/SQLiteModal';
import { PortfolioOverviewModal } from './components/PortfolioOverviewModal';
import { CommandPaletteModal, JumpTab } from './components/CommandPaletteModal';
import { AIRefineModal } from './components/AIRefineModal';
import { TodayAgendaModal } from './components/TodayAgendaModal';
import { ShoppingListModal } from './components/ShoppingListModal';
import { ConfirmDialog, ConfirmDialogOptions, ToastContainer, ToastItem, ToastTone } from './components/FeedbackUI';
import {
  AgendaItem,
  buildCrossProjectAgenda,
  deriveCompletedGuideStepsFromTimeline,
  toggleGuideStepWithTimeline,
} from './services/plannerToolsService';
import {
  ProjectTemplateDefinition,
  duplicateProject,
  instantiateProjectFromTemplate,
} from './services/projectTemplatesService';
import { downloadProjectIcsCalendar } from './services/calendarExportService';
import {
  initSQLite,
  getAllProjectsFromSQLite,
  saveProjectToSQLite,
  deleteProjectFromSQLite,
  getGlobalSkillsFromSQLite,
  saveGlobalSkillToSQLite,
  deleteGlobalSkillFromSQLite,
  getInstructionProfilesFromSQLite,
  saveInstructionProfilesToSQLite,
} from './services/sqliteService';
import {
  RegionPreferences,
  ServerRegionHint,
  fetchServerRegion,
  loadRegionPreferences,
  resolveRegion,
  saveRegionPreferences,
} from './services/regionService';
import { generateProjectWithAI, GenerateProjectParams, syncCachedSkillsToMcpServer } from './services/geminiService';
import {
  loadInstructionProfiles,
  saveInstructionProfiles as saveInstructionProfilesToStorage,
  loadActiveInstructionProfileId,
  saveActiveInstructionProfileId,
} from './services/researchService';
import { initAuth, googleSignIn, logout } from './services/authService';
import {
  uploadSQLiteToGoogleDrive,
  loadAutoBackupEnabled,
  saveAutoBackupEnabled,
  loadLastBackupAt,
  saveLastBackupAt,
} from './services/googleDriveService';
import { User } from 'firebase/auth';
import { Sparkles, Plus, Download, ExternalLink, GitBranch, X, RefreshCw } from 'lucide-react';
import {
  APP_VERSION,
  GitHubLatestRelease,
  compareSemver,
  fetchLatestGitHubRelease,
  getGitHubUrls,
  loadGitHubRepo,
  saveGitHubRepo,
} from './services/githubService';
import {
  OllamaConfig,
  OllamaModelInfo,
  loadOllamaConfig,
  saveOllamaConfig,
} from './services/ollamaService';

const THEME_STORAGE_KEY = 'planterra_theme';
const DISMISSED_UPDATE_TAG_KEY = 'planterra_dismissed_update_tag';
export type AppTheme = 'dark' | 'light';

export default function App() {
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Region & Currency Preferences
  const [regionPrefs, setRegionPrefs] = useState<RegionPreferences>(() => loadRegionPreferences());
  const [serverRegionHint, setServerRegionHint] = useState<ServerRegionHint | null>(null);
  const [isRedetectingRegion, setIsRedetectingRegion] = useState(false);

  const handleUpdateRegionPrefs = useCallback((next: RegionPreferences) => {
    setRegionPrefs(next);
    saveRegionPreferences(next);
  }, []);

  const refreshServerRegionHint = useCallback(async () => {
    const hint = await fetchServerRegion();
    setServerRegionHint(hint);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchServerRegion()
      .then((hint) => {
        if (!cancelled) setServerRegionHint(hint);
      })
      .catch(() => {
        // Browser timezone and locale remain active fallback signals
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolvedRegion = useMemo(
    () => resolveRegion(regionPrefs, serverRegionHint),
    [regionPrefs, serverRegionHint]
  );

  const handleRedetectRegion = useCallback(async () => {
    setIsRedetectingRegion(true);
    try {
      setRegionPrefs((prev) => {
        const { gpsCountryCode: _c, gpsLabel: _l, gpsCountryName: _n, ...rest } = prev;
        const next: RegionPreferences = { ...rest, mode: 'auto' };
        saveRegionPreferences(next);
        return next;
      });
      await refreshServerRegionHint();
    } finally {
      setIsRedetectingRegion(false);
    }
  }, [refreshServerRegionHint]);

  // Modals
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [isDriveModalOpen, setIsDriveModalOpen] = useState(false);
  const [isMCPModalOpen, setIsMCPModalOpen] = useState(false);
  const [isTauriModalOpen, setIsTauriModalOpen] = useState(false);
  const [isRigModalOpen, setIsRigModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isSQLModalOpen, setIsSQLModalOpen] = useState(false);
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isRefineModalOpen, setIsRefineModalOpen] = useState(false);
  const [isAgendaModalOpen, setIsAgendaModalOpen] = useState(false);
  const [isShoppingListOpen, setIsShoppingListOpen] = useState(false);
  const [refineInitialPrompt, setRefineInitialPrompt] = useState<string | undefined>(undefined);
  const [refineInitialSkillIds, setRefineInitialSkillIds] = useState<string[] | undefined>(undefined);
  const [globalSkills, setGlobalSkills] = useState<ResearchGuide[]>([]);
  const [instructionProfiles, setInstructionProfiles] = useState<LocalInstructionProfile[]>(() => loadInstructionProfiles());
  const [activeInstructionProfileId, setActiveInstructionProfileId] = useState<string>(() =>
    loadActiveInstructionProfileId(loadInstructionProfiles())
  );
  const [requestedTab, setRequestedTab] = useState<{ tab: JumpTab; nonce: number } | null>(null);
  const [settingsSection, setSettingsSection] = useState<'region' | 'ollama' | 'github'>('region');
  const [githubRepo, setGithubRepo] = useState<string>(() => loadGitHubRepo());
  const [ollamaConfig, setOllamaConfig] = useState<OllamaConfig>(() => loadOllamaConfig());
  const [ollamaModels, setOllamaModels] = useState<OllamaModelInfo[]>([]);
  const [footerBadgeFailed, setFooterBadgeFailed] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<GitHubLatestRelease | null>(null);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [dismissedUpdateTag, setDismissedUpdateTag] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DISMISSED_UPDATE_TAG_KEY);
    } catch {
      return null;
    }
  });
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(() => loadAutoBackupEnabled());
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => loadLastBackupAt());
  const autoBackupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifiedUpdateTagRef = useRef<string | null>(null);

  // Per-project Undo / Redo History Stacks (capped at 40 snapshots each)
  const [historyMap, setHistoryMap] = useState<Record<string, { past: Project[]; future: Project[] }>>({});

  // In-app Toast notifications & accessible Confirm Dialog
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmDialogOptions;
    resolve: (result: boolean) => void;
  } | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: ToastTone = 'info', title?: string, durationMs = 4500) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone, title, durationMs }]);
    if (durationMs > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    }
  }, []);

  const confirmAction = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const resolveConfirm = useCallback((result: boolean) => {
    setConfirmState((prev) => {
      if (prev) prev.resolve(result);
      return null;
    });
  }, []);

  const handleUpdateGitHubRepo = useCallback((nextRepo: string) => {
    const saved = saveGitHubRepo(nextRepo);
    setGithubRepo(saved);
    setFooterBadgeFailed(false);
  }, []);

  const handleUpdateOllamaConfig = useCallback((nextConfig: OllamaConfig) => {
    setOllamaConfig(saveOllamaConfig(nextConfig));
  }, []);

  const openSettingsTo = useCallback((section: 'region' | 'ollama' | 'github' = 'region') => {
    setSettingsSection(section);
    setIsSettingsModalOpen(true);
  }, []);

  const githubUrls = useMemo(() => getGitHubUrls(githubRepo), [githubRepo]);

  // AI Generation state
  const [isGenerating, setIsGenerating] = useState(false);

  // Auth & Drive sync state
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [driveSyncSuccess, setDriveSyncSuccess] = useState<string | null>(null);

  const handleDismissUpdate = useCallback((tag: string) => {
    setDismissedUpdateTag(tag);
    try {
      localStorage.setItem(DISMISSED_UPDATE_TAG_KEY, tag);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const recommendedUpdateAsset = useMemo(() => {
    if (!availableUpdate?.assets?.length) return null;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
    const isMac = ua.includes('mac');
    const isWin = ua.includes('win');
    const isLinux = ua.includes('linux');
    const assets = availableUpdate.assets;
    if (isMac) {
      return assets.find((a) => /\.dmg$/i.test(a.name)) || assets.find((a) => /\.app\.tar\.gz$/i.test(a.name)) || null;
    }
    if (isWin) {
      return assets.find((a) => /\.exe$/i.test(a.name)) || assets.find((a) => /\.msi$/i.test(a.name)) || null;
    }
    if (isLinux) {
      return assets.find((a) => /\.appimage$/i.test(a.name)) || assets.find((a) => /\.deb$/i.test(a.name)) || assets.find((a) => /\.rpm$/i.test(a.name)) || null;
    }
    return null;
  }, [availableUpdate]);

  const checkForUpdates = useCallback(
    async (manual = false) => {
      if (!githubRepo) {
        setAvailableUpdate(null);
        if (manual) openSettingsTo('github');
        return;
      }
      if (manual) setIsCheckingUpdates(true);
      try {
        const rel = await fetchLatestGitHubRelease(githubRepo);
        if (compareSemver(rel.tagName, APP_VERSION) > 0) {
          setAvailableUpdate(rel);
          if (manual) {
            setDismissedUpdateTag(null);
            try {
              localStorage.removeItem(DISMISSED_UPDATE_TAG_KEY);
            } catch {
              // Ignore storage errors
            }
          }
          if (manual || (dismissedUpdateTag !== rel.tagName && notifiedUpdateTagRef.current !== rel.tagName)) {
            notifiedUpdateTagRef.current = rel.tagName;
            notify(
              `PlanTerra ${rel.tagName} is available (you are on v${APP_VERSION}).`,
              'info',
              'Update Available',
              6000
            );
          }
        } else {
          setAvailableUpdate(null);
          if (manual) {
            notify(`You are up to date on PlanTerra v${APP_VERSION}.`, 'success', 'No Updates Found');
          }
        }
      } catch (err: any) {
        if (manual) {
          notify(err?.message || 'Unable to check GitHub releases right now.', 'error', 'Update Check Failed');
        }
      } finally {
        if (manual) setIsCheckingUpdates(false);
      }
    },
    [githubRepo, dismissedUpdateTag, notify, openSettingsTo]
  );

  // Check for newer GitHub release when a repository is configured
  useEffect(() => {
    if (!githubRepo) {
      setAvailableUpdate(null);
      return;
    }
    void checkForUpdates(false);
  }, [githubRepo, checkForUpdates]);

  const handleToggleAutoBackup = useCallback((enabled: boolean) => {
    setAutoBackupEnabled(enabled);
    saveAutoBackupEnabled(enabled);
    notify(
      enabled ? 'Auto-backup to Google Drive enabled.' : 'Auto-backup to Google Drive paused.',
      'info',
    );
  }, [notify]);

  const scheduleAutoBackup = useCallback(() => {
    if (!autoBackupEnabled || !user) return;
    if (autoBackupTimerRef.current) clearTimeout(autoBackupTimerRef.current);
    autoBackupTimerRef.current = setTimeout(() => {
      setIsSyncingDrive(true);
      uploadSQLiteToGoogleDrive()
        .then(() => {
          const nowIso = new Date().toISOString();
          saveLastBackupAt(nowIso);
          setLastBackupAt(nowIso);
          setDriveSyncSuccess('Auto-synced');
          setTimeout(() => setDriveSyncSuccess(null), 2500);
        })
        .catch(() => {
          // Avoid noisy error popups during silent background backup
        })
        .finally(() => {
          setIsSyncingDrive(false);
        });
    }, 15000);
  }, [autoBackupEnabled, user]);

  useEffect(() => {
    return () => {
      if (autoBackupTimerRef.current) clearTimeout(autoBackupTimerRef.current);
    };
  }, []);

  const handleProjectsMerged = useCallback((merged: Project[], importedCount: number) => {
    setProjects(merged);
    if (merged.length > 0 && !merged.some((p) => p.id === activeProjectId)) {
      setActiveProjectId(merged[0].id);
    }
    if (importedCount > 0) {
      notify(
        `Merged ${importedCount} project${importedCount === 1 ? '' : 's'} from Google Drive.`,
        'success',
        'Drive Merge Complete',
      );
    }
  }, [activeProjectId, notify]);

  // 1. Initialize Auth
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
      },
      () => {
        setUser(null);
        setToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGlobalDataMerged = useCallback(
    (data: {
      globalSkills?: ResearchGuide[];
      profiles?: LocalInstructionProfile[];
      activeProfileId?: string | null;
    }) => {
      if (data.globalSkills) {
        setGlobalSkills(data.globalSkills);
      }
      if (data.profiles && data.profiles.length > 0) {
        setInstructionProfiles(data.profiles);
        saveInstructionProfilesToStorage(data.profiles);
        const nextActiveId =
          data.activeProfileId && data.profiles.some((p) => p.id === data.activeProfileId)
            ? data.activeProfileId
            : data.profiles[0].id;
        setActiveInstructionProfileId(nextActiveId);
        saveActiveInstructionProfileId(nextActiveId);
      }
    },
    []
  );

  // 2. Initialize SQLite & Load Saved Projects, Global Skills, and Instruction Profiles
  useEffect(() => {
    async function loadData() {
      try {
        await initSQLite();
        const saved = await getAllProjectsFromSQLite();
        if (saved.length > 0) {
          setProjects(saved);
          setActiveProjectId(saved[0].id);
        } else {
          const initialProject = createInitialProject();
          await saveProjectToSQLite(initialProject);
          setProjects([initialProject]);
          setActiveProjectId(initialProject.id);
        }

        const savedSkills = await getGlobalSkillsFromSQLite();
        setGlobalSkills(savedSkills);

        const savedProfiles = await getInstructionProfilesFromSQLite();
        if (savedProfiles.profiles.length > 0) {
          setInstructionProfiles(savedProfiles.profiles);
          saveInstructionProfilesToStorage(savedProfiles.profiles);
          const resolvedActiveId =
            savedProfiles.activeProfileId && savedProfiles.profiles.some((p) => p.id === savedProfiles.activeProfileId)
              ? savedProfiles.activeProfileId
              : savedProfiles.profiles[0].id;
          setActiveInstructionProfileId(resolvedActiveId);
          saveActiveInstructionProfileId(resolvedActiveId);
        } else {
          const localList = loadInstructionProfiles();
          const localActive = loadActiveInstructionProfileId(localList);
          setInstructionProfiles(localList);
          setActiveInstructionProfileId(localActive);
          await saveInstructionProfilesToSQLite(localList, localActive);
        }
      } catch (err) {
        console.error('Failed to init SQLite data:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  // Keep MCP server skill index synced with project + global cached SKILL.md docs
  useEffect(() => {
    if (isLoading) return;
    const byId = new Map<string, {
      id: string;
      title: string;
      url: string;
      projectName?: string;
      scope: 'global' | 'project';
      tags: string[];
      overview: string;
      howToSteps: string[];
      ambiguousNotes: string[];
      markdown: string;
      updatedAt: string;
    }>();
    for (const g of globalSkills) {
      byId.set(g.id, {
        id: g.id,
        title: g.title,
        url: g.url,
        scope: 'global',
        tags: g.tags || [],
        overview: g.overview,
        howToSteps: g.howToSteps || [],
        ambiguousNotes: g.ambiguousNotes || [],
        markdown: g.markdown,
        updatedAt: g.updatedAt,
      });
    }
    for (const p of projects) {
      for (const d of p.researchDocs || []) {
        if (!byId.has(d.id)) {
          byId.set(d.id, {
            id: d.id,
            title: d.title,
            url: d.url,
            projectName: p.name,
            scope: 'project',
            tags: d.tags || [],
            overview: d.overview,
            howToSteps: d.howToSteps || [],
            ambiguousNotes: d.ambiguousNotes || [],
            markdown: d.markdown,
            updatedAt: d.updatedAt,
          });
        }
      }
    }
    void syncCachedSkillsToMcpServer(Array.from(byId.values()));
  }, [projects, globalSkills, isLoading]);

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0] || null;

  // Create Project via AI Research Agent
  const handleCreateProject = async (params: GenerateProjectParams) => {
    setIsGenerating(true);
    try {
      const generated = await generateProjectWithAI(params, ollamaConfig);
      await saveProjectToSQLite(generated);
      setProjects(prev => [generated, ...prev]);
      setActiveProjectId(generated.id);
      setIsNewProjectOpen(false);
      notify(`Created "${generated.name}" and saved to SQLite.`, 'success', 'Project Created');
    } catch (err: any) {
      notify(`Project generation failed: ${err.message}`, 'error', 'Generation Failed', 7000);
    } finally {
      setIsGenerating(false);
    }
  };

  // Update Project changes (components, materials, tasks, etc.) with Undo/Redo snapshot capture
  const handleUpdateProject = useCallback(async (updated: Project, options?: { skipHistory?: boolean }) => {
    const previous = projects.find((p) => p.id === updated.id);
    if (previous && !options?.skipHistory) {
      setHistoryMap((prev) => {
        const entry = prev[updated.id] || { past: [], future: [] };
        return {
          ...prev,
          [updated.id]: {
            past: [...entry.past.slice(-39), previous],
            future: [],
          },
        };
      });
    }
    setProjects(prev => prev.map(p => p.id === updated.id ? updated : p));
    try {
      await saveProjectToSQLite(updated);
      scheduleAutoBackup();
    } catch (err) {
      console.error('Failed to update project in SQLite:', err);
    }
  }, [projects, scheduleAutoBackup]);

  const activeHistory = activeProject ? historyMap[activeProject.id] : undefined;
  const canUndo = Boolean(activeHistory && activeHistory.past.length > 0);
  const canRedo = Boolean(activeHistory && activeHistory.future.length > 0);

  const handleUndo = useCallback(() => {
    if (!activeProject) return;
    const entry = historyMap[activeProject.id];
    if (!entry || entry.past.length === 0) return;
    const previous = entry.past[entry.past.length - 1];
    const nextPast = entry.past.slice(0, -1);
    setHistoryMap((prev) => ({
      ...prev,
      [activeProject.id]: {
        past: nextPast,
        future: [activeProject, ...entry.future.slice(0, 39)],
      },
    }));
    setProjects((prev) => prev.map((p) => (p.id === previous.id ? previous : p)));
    void saveProjectToSQLite(previous).catch((err) => console.error('Undo persist error:', err));
    notify('Reverted last project change.', 'info', 'Undo');
  }, [activeProject, historyMap, notify]);

  const handleRedo = useCallback(() => {
    if (!activeProject) return;
    const entry = historyMap[activeProject.id];
    if (!entry || entry.future.length === 0) return;
    const next = entry.future[0];
    const nextFuture = entry.future.slice(1);
    setHistoryMap((prev) => ({
      ...prev,
      [activeProject.id]: {
        past: [...entry.past.slice(-39), activeProject],
        future: nextFuture,
      },
    }));
    setProjects((prev) => prev.map((p) => (p.id === next.id ? next : p)));
    void saveProjectToSQLite(next).catch((err) => console.error('Redo persist error:', err));
    notify('Re-applied undone project change.', 'info', 'Redo');
  }, [activeProject, historyMap, notify]);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Search), Cmd/Ctrl+Z (Undo), Cmd/Ctrl+Shift+Z / Ctrl+Y (Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((open) => !open);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;
      if (key === 'z' && !e.shiftKey) {
        if (canUndo) {
          e.preventDefault();
          handleUndo();
        }
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (canRedo) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canUndo, canRedo, handleUndo, handleRedo]);

  const handleCreateFromTemplate = useCallback(
    async (
      template: ProjectTemplateDefinition,
      overrides: { location: string; timezone: string; hemisphere: 'Northern' | 'Southern'; includeBudget?: boolean }
    ) => {
      const created = instantiateProjectFromTemplate(template, overrides);
      await saveProjectToSQLite(created);
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setIsNewProjectOpen(false);
      notify(`Created "${created.name}" from template.`, 'success', 'Template Ready');
    },
    [notify]
  );

  const handleOpenRefineWithIdea = useCallback((idea: ProjectIdea) => {
    setRefineInitialSkillIds(undefined);
    setRefineInitialPrompt(
      `Incorporate the idea "${idea.title}" into this project (${idea.description}). Suggest practical components, materials, construction steps, maintenance tasks, or risks to make it build-ready.`
    );
    setIsRefineModalOpen(true);
  }, []);

  const handleOpenRefineWithSkill = useCallback((doc: ResearchGuide) => {
    setRefineInitialSkillIds([doc.id]);
    setRefineInitialPrompt(
      `Apply insights and practical steps from the cached skill "${doc.title}" to expand this project with concrete steps, materials, tasks, or safety notes.`
    );
    setIsRefineModalOpen(true);
  }, []);

  const handleToggleGlobalSkill = useCallback(
    async (doc: ResearchGuide, share: boolean) => {
      try {
        if (share) {
          await saveGlobalSkillToSQLite(doc);
          setGlobalSkills((prev) => {
            const exists = prev.some((g) => g.id === doc.id);
            return exists ? prev.map((g) => (g.id === doc.id ? doc : g)) : [doc, ...prev];
          });
          notify(`Shared "${doc.title}" to the global skill library.`, 'success', 'Global Skill Saved');
        } else {
          await deleteGlobalSkillFromSQLite(doc.id);
          setGlobalSkills((prev) => prev.filter((g) => g.id !== doc.id));
          notify(`Removed "${doc.title}" from the global skill library.`, 'info', 'Unshared');
        }
        scheduleAutoBackup();
      } catch (err) {
        console.error('Failed to update global skill in SQLite:', err);
        notify('Could not update global skill library.', 'error', 'SQLite Error');
      }
    },
    [notify, scheduleAutoBackup]
  );

  const handleSaveInstructionProfiles = useCallback(
    async (profiles: LocalInstructionProfile[], activeId: string) => {
      setInstructionProfiles(profiles);
      setActiveInstructionProfileId(activeId);
      saveInstructionProfilesToStorage(profiles);
      saveActiveInstructionProfileId(activeId);
      try {
        await saveInstructionProfilesToSQLite(profiles, activeId);
        scheduleAutoBackup();
      } catch (err) {
        console.error('Failed to save instruction profiles in SQLite:', err);
      }
    },
    [scheduleAutoBackup]
  );

  const handleDuplicateActiveProject = useCallback(async () => {
    if (!activeProject) return;
    const copy = duplicateProject(activeProject, { resetProgress: true });
    await saveProjectToSQLite(copy);
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    notify(`Duplicated as "${copy.name}" with fresh progress.`, 'success', 'Project Duplicated');
  }, [activeProject, notify]);

  const handleExportIcs = useCallback(() => {
    if (!activeProject) return;
    const res = downloadProjectIcsCalendar(activeProject);
    notify(`Exported ${res.eventCount} calendar events (.ics).`, 'success', 'Calendar Exported');
  }, [activeProject, notify]);

  const handleSelectProjectAndTab = useCallback((projectId: string, tab?: JumpTab) => {
    setActiveProjectId(projectId);
    if (tab) {
      setRequestedTab({ tab, nonce: Date.now() });
    }
  }, []);

  const urgentAgendaCount = useMemo(() => {
    const agenda = buildCrossProjectAgenda(projects);
    return agenda.overdue.length + agenda.today.length;
  }, [projects]);

  const neededShoppingCount = useMemo(
    () => projects.reduce((sum, p) => sum + (p.materials || []).filter((m) => !m.purchased).length, 0),
    [projects]
  );

  const updateProjectById = useCallback(
    (projectId: string, updater: (prev: Project) => Project) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const updated = updater(target);
      if (projectId === activeProjectId) {
        void handleUpdateProject(updated);
      } else {
        setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
        void saveProjectToSQLite(updated)
          .then(() => scheduleAutoBackup())
          .catch((err) => console.error('Failed to update project in SQLite:', err));
      }
    },
    [projects, activeProjectId, handleUpdateProject, scheduleAutoBackup]
  );

  const handleCompleteAgendaItem = useCallback(
    (item: AgendaItem) => {
      updateProjectById(item.projectId, (proj) => {
        const nowIso = new Date().toISOString();
        if (item.kind === 'guide') {
          const stepIdx = Number(item.refId);
          return Number.isInteger(stepIdx) ? toggleGuideStepWithTimeline(proj, stepIdx) : proj;
        }
        if (item.kind === 'task') {
          const nextTasks = (proj.maintenanceTasks || []).map((t) =>
            t.id === item.refId ? { ...t, status: 'completed' as const, completed: true } : t
          );
          const nextTimeline = proj.timeline
            ? {
                ...proj.timeline,
                items: proj.timeline.items.map((gi) =>
                  gi.linkedTaskId === item.refId ? { ...gi, progress: 100 } : gi
                ),
              }
            : undefined;
          return {
            ...proj,
            maintenanceTasks: nextTasks,
            ...(nextTimeline ? { timeline: nextTimeline } : {}),
            updatedAt: nowIso,
          };
        }
        if (item.kind === 'milestone') {
          if (!proj.timeline) return proj;
          const nextTimeline = {
            ...proj.timeline,
            items: proj.timeline.items.map((gi) =>
              gi.id === item.refId ? { ...gi, progress: 100, color: 'emerald' as const } : gi
            ),
          };
          const completedItem = proj.timeline.items.find((gi) => gi.id === item.refId);
          const nextComponents = (proj.components || proj.plants || []).map((comp) =>
            completedItem?.linkedComponentId === comp.id ? { ...comp, isReadyOrInstalled: true } : comp
          );
          const nextTasks = (proj.maintenanceTasks || []).map((t) =>
            completedItem?.linkedTaskId === t.id ? { ...t, status: 'completed' as const, completed: true } : t
          );
          const nextGuideSteps = deriveCompletedGuideStepsFromTimeline(proj, nextTimeline);
          return {
            ...proj,
            components: nextComponents,
            plants: nextComponents,
            maintenanceTasks: nextTasks,
            completedGuideSteps: nextGuideSteps,
            timeline: nextTimeline,
            updatedAt: nowIso,
          };
        }
        if (item.kind === 'risk') {
          const nextRisks = (proj.risks || []).map((r) =>
            r.id === item.refId ? { ...r, status: 'Resolved' as const, updatedAt: nowIso } : r
          );
          return { ...proj, risks: nextRisks, updatedAt: nowIso };
        }
        return proj;
      });
      notify(`Completed "${item.title}".`, 'success', 'Agenda Updated');
    },
    [updateProjectById, notify]
  );

  const handleToggleMaterialPurchasedFromList = useCallback(
    (projectId: string, materialId: string) => {
      updateProjectById(projectId, (proj) => ({
        ...proj,
        materials: (proj.materials || []).map((m) =>
          m.id === materialId ? { ...m, purchased: !m.purchased } : m
        ),
        updatedAt: new Date().toISOString(),
      }));
    },
    [updateProjectById]
  );

  const handleApplyRefinement = useCallback(
    (updates: {
      newGuideSteps: string[];
      newTips: string[];
      newComponents: Project['components'];
      newMaterials: Project['materials'];
      newTasks: Project['maintenanceTasks'];
      newRisks: NonNullable<Project['risks']>;
    }) => {
      if (!activeProject) return;
      const mergedComponents = [...(activeProject.components || activeProject.plants || []), ...updates.newComponents];
      const next: Project = {
        ...activeProject,
        constructionGuide: [...(activeProject.constructionGuide || []), ...updates.newGuideSteps],
        tipsAndPitfalls: [...(activeProject.tipsAndPitfalls || []), ...updates.newTips],
        components: mergedComponents,
        plants: mergedComponents,
        materials: [...(activeProject.materials || []), ...updates.newMaterials],
        maintenanceTasks: [...(activeProject.maintenanceTasks || []), ...updates.newTasks],
        risks: [...(activeProject.risks || []), ...updates.newRisks],
        updatedAt: new Date().toISOString(),
      };
      void handleUpdateProject(next);
      const addedTotal =
        updates.newGuideSteps.length +
        updates.newTips.length +
        updates.newComponents.length +
        updates.newMaterials.length +
        updates.newTasks.length +
        updates.newRisks.length;
      notify(`Added ${addedTotal} AI-suggested item${addedTotal === 1 ? '' : 's'} (Ctrl/Cmd+Z to undo).`, 'success', 'Plan Refined');
    },
    [activeProject, handleUpdateProject, notify]
  );

  const activeProjectBudgetConfig = activeProject ? normalizeBudgetConfig(activeProject.budgetConfig) : null;
  const overriddenProjectCount = useMemo(
    () => projects.filter((p) => !normalizeBudgetConfig(p.budgetConfig).useAppCurrency).length,
    [projects]
  );

  const handleResetActiveProjectCurrency = () => {
    if (!activeProject || !activeProjectBudgetConfig) return;
    void handleUpdateProject({
      ...activeProject,
      budgetConfig: {
        ...activeProjectBudgetConfig,
        useAppCurrency: true,
        displayCurrency: resolvedRegion.currency,
      },
    });
  };

  const handleResetAllProjectsCurrency = () => {
    const toUpdate = projects.filter((p) => !normalizeBudgetConfig(p.budgetConfig).useAppCurrency);
    if (toUpdate.length === 0) return;
    const updatedList = projects.map((p) => {
      const cfg = normalizeBudgetConfig(p.budgetConfig);
      if (cfg.useAppCurrency) return p;
      return {
        ...p,
        budgetConfig: {
          ...cfg,
          useAppCurrency: true,
          displayCurrency: resolvedRegion.currency,
        },
      };
    });
    setProjects(updatedList);
    for (const proj of updatedList) {
      if (toUpdate.some((orig) => orig.id === proj.id)) {
        void saveProjectToSQLite(proj).catch((err) => {
          console.error('Failed to reset project currency in SQLite:', err);
        });
      }
    }
  };

  // Delete Project from SQLite and React state
  const handleDeleteProject = async (id: string) => {
    try {
      await deleteProjectFromSQLite(id);
      const remaining = projects.filter(p => p.id !== id);
      setProjects(remaining);
      setActiveProjectId(remaining.length > 0 ? remaining[0].id : null);
    } catch (err) {
      console.error('Failed to delete project from SQLite:', err);
    }
  };

  // Google Sign-In
  const handleSignIn = async () => {
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setToken(res.accessToken);
        setDriveSyncSuccess(`Connected as ${res.user.email}. Google Drive sync is active.`);
        setTimeout(() => setDriveSyncSuccess(null), 5000);
      }
    } catch (err) {
      console.error('Sign-in failed:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Google Sign-Out
  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setToken(null);
  };

  // Quick Sync Database to Google Drive
  const handleQuickSyncDrive = async () => {
    if (!user) {
      setIsDriveModalOpen(true);
      return;
    }
    const confirmed = await confirmAction({
      title: 'Sync Database to Google Drive?',
      message: 'This will update the SQLite backup stored in your "PlanTerra Projects" Google Drive folder.',
      confirmLabel: 'Sync Now',
      cancelLabel: 'Cancel',
    });
    if (!confirmed) return;

    setIsSyncingDrive(true);
    try {
      const res = await uploadSQLiteToGoogleDrive();
      setDriveSyncSuccess(`Successfully synced database "${res.name}" to Google Drive at ${new Date().toLocaleTimeString()}!`);
      notify(`Synced "${res.name}" to Google Drive.`, 'success', 'Drive Sync Complete');
      setTimeout(() => setDriveSyncSuccess(null), 6000);
    } catch (err: any) {
      notify(`Google Drive sync error: ${err.message}`, 'error', 'Drive Sync Failed', 7000);
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleReloadDatabaseProjects = useCallback(async () => {
    const saved = await getAllProjectsFromSQLite();
    setProjects(saved);
    setActiveProjectId(saved.length > 0 ? saved[0].id : null);
    const savedSkills = await getGlobalSkillsFromSQLite();
    setGlobalSkills(savedSkills);
    const savedProfiles = await getInstructionProfilesFromSQLite();
    if (savedProfiles.profiles.length > 0) {
      setInstructionProfiles(savedProfiles.profiles);
      saveInstructionProfilesToStorage(savedProfiles.profiles);
      const nextActive =
        savedProfiles.activeProfileId && savedProfiles.profiles.some((p) => p.id === savedProfiles.activeProfileId)
          ? savedProfiles.activeProfileId
          : savedProfiles.profiles[0].id;
      setActiveInstructionProfileId(nextActive);
      saveActiveInstructionProfileId(nextActive);
    }
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-paper-100 text-stone-900 dark:bg-stone-900 dark:text-stone-100 flex flex-col items-center justify-center p-4 transition-colors duration-150">
        <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30 animate-pulse mb-3">
          <Sparkles className="w-6 h-6 animate-bounce" />
        </div>
        <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">Initializing PlanTerra Engine...</p>
        <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">Mounting SQLite Database, Rig.rs Provider & MCP server</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper-100 text-stone-900 dark:bg-stone-900 dark:text-stone-100 flex flex-col font-sans selection:bg-emerald-500/25 selection:text-emerald-900 dark:selection:bg-emerald-500/30 dark:selection:text-emerald-300 transition-colors duration-150">
      {/* Top Header */}
      <Header
        projects={projects}
        activeProject={activeProject}
        onSelectProject={(id) => setActiveProjectId(id)}
        onOpenNewProjectModal={() => setIsNewProjectOpen(true)}
        onOpenSQLModal={() => setIsSQLModalOpen(true)}
        onOpenMCPModal={() => setIsMCPModalOpen(true)}
        onOpenRigModal={() => setIsRigModalOpen(true)}
        onOpenTauriModal={() => setIsTauriModalOpen(true)}
        onOpenDriveModal={() => setIsDriveModalOpen(true)}
        onOpenPortfolioModal={() => setIsPortfolioModalOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onDuplicateActiveProject={handleDuplicateActiveProject}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        user={user}
        isLoggingIn={isLoggingIn}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        isSyncingDrive={isSyncingDrive}
        driveSyncSuccess={driveSyncSuccess}
        onQuickSyncDrive={handleQuickSyncDrive}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettingsModal={() => openSettingsTo('region')}
        onOpenAgendaModal={() => setIsAgendaModalOpen(true)}
        urgentAgendaCount={urgentAgendaCount}
        onOpenShoppingListModal={() => setIsShoppingListOpen(true)}
        neededShoppingCount={neededShoppingCount}
      />

      {availableUpdate && dismissedUpdateTag !== availableUpdate.tagName && (
        <div
          role="status"
          className="bg-emerald-50 dark:bg-emerald-950/70 border-b border-emerald-200 dark:border-emerald-800/80 px-4 py-2 pt-slide-down"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 flex-wrap text-xs">
            <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 min-w-0">
              <GitBranch className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold">
                Update available: {availableUpdate.tagName}
              </span>
              <span className="text-emerald-800/80 dark:text-emerald-300/80">
                (you are on v{APP_VERSION})
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {recommendedUpdateAsset ? (
                <a
                  href={recommendedUpdateAsset.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] transition-colors"
                >
                  <Download className="w-3 h-3" />
                  <span>Download {recommendedUpdateAsset.name}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => openSettingsTo('github')}
                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] transition-colors"
                >
                  View Downloads
                </button>
              )}
              <button
                type="button"
                onClick={() => openSettingsTo('github')}
                className="px-2 py-1 rounded-md border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-[11px] font-medium transition-colors"
              >
                All Assets
              </button>
              <a
                href={availableUpdate.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-[11px] font-medium transition-colors"
              >
                <span>Release Notes</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                aria-label="Dismiss update banner"
                onClick={() => handleDismissUpdate(availableUpdate.tagName)}
                className="p-1 text-emerald-700 dark:text-emerald-400 hover:text-emerald-950 dark:hover:text-emerald-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1">
        {activeProject ? (
          <ProjectTabs
            project={activeProject}
            allProjects={projects}
            globalSkills={globalSkills}
            instructionProfiles={instructionProfiles}
            activeInstructionProfileId={activeInstructionProfileId}
            onSaveInstructionProfiles={handleSaveInstructionProfiles}
            onToggleGlobalSkill={handleToggleGlobalSkill}
            onOpenRefineWithSkill={handleOpenRefineWithSkill}
            theme={theme}
            resolvedRegion={resolvedRegion}
            ollamaConfig={ollamaConfig}
            ollamaModels={ollamaModels}
            onUpdateOllamaConfig={handleUpdateOllamaConfig}
            onUpdateOllamaModels={setOllamaModels}
            onOpenOllamaSettings={() => openSettingsTo('ollama')}
            onUpdateProject={handleUpdateProject}
            onDeleteProject={handleDeleteProject}
            onOpenDriveModal={() => setIsDriveModalOpen(true)}
            onOpenRigModal={() => setIsRigModalOpen(true)}
            onOpenExportModal={() => setIsExportModalOpen(true)}
            onOpenSettingsModal={() => openSettingsTo('region')}
            onOpenRefineModal={() => {
              setRefineInitialPrompt(undefined);
              setRefineInitialSkillIds(undefined);
              setIsRefineModalOpen(true);
            }}
            onOpenRefineWithIdea={handleOpenRefineWithIdea}
            onDuplicateProject={handleDuplicateActiveProject}
            onOpenShoppingList={() => setIsShoppingListOpen(true)}
            requestedTab={requestedTab}
            onNotify={notify}
            onConfirm={confirmAction}
          />
        ) : (
          <div className="max-w-xl mx-auto my-20 p-8 text-center bg-paper-50 dark:bg-stone-850/80 rounded-2xl border border-paper-300 dark:border-stone-800 shadow-sm dark:shadow-none space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-200 dark:border-emerald-800/80">
              <Sparkles className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">No Projects Found</h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 max-w-sm mx-auto">
              Create your first project across any domain (woodworking, solar, shed, pond, greenhouse, maker electronics, or garden).
            </p>
            <button
              onClick={() => setIsNewProjectOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl shadow-md shadow-emerald-600/20 dark:shadow-emerald-950/40 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Project</span>
            </button>
          </div>
        )}
      </main>

      {/* Footer Info */}
      <footer className="bg-paper-50 dark:bg-stone-900 border-t border-paper-300 dark:border-stone-800/80 py-4 px-4 text-center text-[11px] text-stone-600 dark:text-stone-400 transition-colors duration-150">
        <div className="max-w-7xl mx-auto flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <span className="font-semibold text-stone-800 dark:text-stone-300">PlanTerra</span>
              <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400">v{APP_VERSION}</span>
              <span>• Powered by <a href="https://rig.rs/" target="_blank" rel="noopener noreferrer" className="text-amber-700 dark:text-amber-400 hover:underline">Rig.rs (rig-core 0.47)</a></span>
              <span>• MCP Multi-Engine Grounding</span>
              <span>• SQLite Engine</span>
              <span>• Tauri Desktop</span>
            </div>
            <div className="flex items-center gap-3 flex-wrap justify-center">
              <button onClick={() => setIsRigModalOpen(true)} className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">
                Rig.rs Providers
              </button>
              <button onClick={() => setIsMCPModalOpen(true)} className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors">
                MCP Tools
              </button>
              <button onClick={() => setIsTauriModalOpen(true)} className="hover:text-cyan-700 dark:hover:text-cyan-400 transition-colors">
                Tauri Desktop
              </button>
              <button onClick={() => setIsDriveModalOpen(true)} className="hover:text-sky-700 dark:hover:text-sky-400 transition-colors">
                Google Drive Cloud
              </button>
              <button onClick={() => openSettingsTo('region')} className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors">
                Settings
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-paper-200 dark:border-stone-800/70 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap justify-center">
              {githubUrls ? (
                <>
                  <a
                    href={githubUrls.releaseWorkflowUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center hover:opacity-90 transition-opacity"
                    title="View Release & Package workflow on GitHub Actions"
                  >
                    {footerBadgeFailed ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 font-mono text-[10px] text-stone-700 dark:text-stone-300">
                        <GitBranch className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                        <span>Release &amp; Package Workflow</span>
                      </span>
                    ) : (
                      <img
                        src={githubUrls.releaseBadgeUrl}
                        alt="Release & Package workflow status"
                        className="h-5"
                        onError={() => setFooterBadgeFailed(true)}
                      />
                    )}
                  </a>
                  <span className="text-stone-400 dark:text-stone-600">•</span>
                  <a
                    href={githubUrls.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[10px] text-stone-600 dark:text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline"
                  >
                    {githubUrls.repo}
                  </a>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => openSettingsTo('github')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-300 transition-colors"
                >
                  <GitBranch className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                  <span>Connect GitHub Repo for Workflow Badge &amp; Releases</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 flex-wrap justify-center">
              {githubUrls ? (
                <>
                  <a
                    href={githubUrls.latestReleaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download Latest Release</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                  <a
                    href={githubUrls.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-stone-900 dark:hover:text-stone-200 hover:underline"
                  >
                    All Releases
                  </a>
                  <button
                    type="button"
                    onClick={() => void checkForUpdates(true)}
                    disabled={isCheckingUpdates}
                    className="inline-flex items-center gap-1 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
                    <span>{isCheckingUpdates ? 'Checking…' : 'Check Updates'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSettingsTo('github')}
                    className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                  >
                    Manage Repo
                  </button>
                </>
              ) : (
                <span className="text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                  Downloads: .msi · .exe · .dmg · .AppImage · .deb · .rpm · web.tar.gz
                </span>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <NewProjectModal
        isOpen={isNewProjectOpen}
        onClose={() => setIsNewProjectOpen(false)}
        onSubmit={handleCreateProject}
        onCreateFromTemplate={handleCreateFromTemplate}
        isGenerating={isGenerating}
        ollamaConfig={ollamaConfig}
        onUpdateOllamaConfig={handleUpdateOllamaConfig}
        onOpenOllamaSettings={() => {
          setIsNewProjectOpen(false);
          openSettingsTo('ollama');
        }}
      />

      <GoogleDriveModal
        isOpen={isDriveModalOpen}
        onClose={() => setIsDriveModalOpen(false)}
        user={user}
        activeProject={activeProject}
        localProjects={projects}
        resolvedRegion={resolvedRegion}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        isLoggingIn={isLoggingIn}
        autoBackupEnabled={autoBackupEnabled}
        onToggleAutoBackup={handleToggleAutoBackup}
        lastBackupAt={lastBackupAt}
        onBackupCompleted={(iso) => setLastBackupAt(iso)}
        onProjectsMerged={handleProjectsMerged}
        onGlobalDataMerged={handleGlobalDataMerged}
      />

      <MCPModal
        isOpen={isMCPModalOpen}
        onClose={() => setIsMCPModalOpen(false)}
      />

      <RigModal
        isOpen={isRigModalOpen}
        onClose={() => setIsRigModalOpen(false)}
        ollamaConfig={ollamaConfig}
        onUpdateOllamaConfig={handleUpdateOllamaConfig}
        ollamaModels={ollamaModels}
        onOllamaModelsLoaded={setOllamaModels}
        onOpenOllamaSettings={() => openSettingsTo('ollama')}
      />

      <TauriModal
        isOpen={isTauriModalOpen}
        onClose={() => setIsTauriModalOpen(false)}
      />

      {activeProject && (
        <ExportReportModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          project={activeProject}
          resolvedRegion={resolvedRegion}
          githubRepo={githubRepo}
          onOpenGitHubSettings={() => openSettingsTo('github')}
        />
      )}

      <SQLiteModal
        isOpen={isSQLModalOpen}
        onClose={() => setIsSQLModalOpen(false)}
        activeProjectName={activeProject?.name}
        onNotify={notify}
        onConfirm={confirmAction}
        onDatabaseImported={handleReloadDatabaseProjects}
      />

      <PortfolioOverviewModal
        isOpen={isPortfolioModalOpen}
        onClose={() => setIsPortfolioModalOpen(false)}
        projects={projects}
        activeProjectId={activeProjectId}
        resolvedRegion={resolvedRegion}
        onSelectProject={(id) => setActiveProjectId(id)}
        onSelectProjectTab={handleSelectProjectAndTab}
        onOpenNewProjectModal={() => setIsNewProjectOpen(true)}
        globalSkillsCount={globalSkills.length}
        profilesCount={instructionProfiles.length}
      />

      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        projects={projects}
        activeProject={activeProject}
        canUndo={canUndo}
        canRedo={canRedo}
        theme={theme}
        onSelectProjectAndTab={handleSelectProjectAndTab}
        onOpenNewProject={() => setIsNewProjectOpen(true)}
        onDuplicateActive={handleDuplicateActiveProject}
        onOpenRefine={() => {
          setRefineInitialPrompt(undefined);
          setIsRefineModalOpen(true);
        }}
        onExportIcs={handleExportIcs}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        onOpenPortfolio={() => setIsPortfolioModalOpen(true)}
        onOpenSQLModal={() => setIsSQLModalOpen(true)}
        onOpenSettings={() => openSettingsTo('region')}
        onToggleTheme={handleToggleTheme}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenAgenda={() => setIsAgendaModalOpen(true)}
        onOpenShoppingList={() => setIsShoppingListOpen(true)}
      />

      {activeProject && (
        <AIRefineModal
          isOpen={isRefineModalOpen}
          onClose={() => {
            setIsRefineModalOpen(false);
            setRefineInitialPrompt(undefined);
            setRefineInitialSkillIds(undefined);
          }}
          project={activeProject}
          globalSkills={globalSkills}
          initialSkillIds={refineInitialSkillIds}
          onApplyRefinement={handleApplyRefinement}
          ollamaConfig={ollamaConfig}
          onUpdateOllamaConfig={handleUpdateOllamaConfig}
          onOpenOllamaSettings={() => {
            setIsRefineModalOpen(false);
            openSettingsTo('ollama');
          }}
          initialInstruction={refineInitialPrompt}
        />
      )}

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        regionPrefs={regionPrefs}
        resolvedRegion={resolvedRegion}
        onUpdateRegionPrefs={handleUpdateRegionPrefs}
        onRedetectRegion={handleRedetectRegion}
        isRedetectingRegion={isRedetectingRegion}
        activeProjectName={activeProject?.name}
        activeProjectDisplayCurrency={activeProjectBudgetConfig?.displayCurrency}
        activeProjectUsesAppCurrency={activeProjectBudgetConfig?.useAppCurrency ?? true}
        overriddenProjectCount={overriddenProjectCount}
        onResetActiveProjectCurrency={handleResetActiveProjectCurrency}
        onResetAllProjectsCurrency={handleResetAllProjectsCurrency}
        theme={theme}
        onSetTheme={setTheme}
        githubRepo={githubRepo}
        onUpdateGitHubRepo={handleUpdateGitHubRepo}
        ollamaConfig={ollamaConfig}
        onUpdateOllamaConfig={handleUpdateOllamaConfig}
        ollamaModels={ollamaModels}
        onOllamaModelsLoaded={setOllamaModels}
        initialSection={settingsSection}
      />

      <TodayAgendaModal
        isOpen={isAgendaModalOpen}
        onClose={() => setIsAgendaModalOpen(false)}
        projects={projects}
        activeProjectId={activeProjectId}
        onJumpToProjectTab={handleSelectProjectAndTab}
        onCompleteAgendaItem={handleCompleteAgendaItem}
      />

      <ShoppingListModal
        isOpen={isShoppingListOpen}
        onClose={() => setIsShoppingListOpen(false)}
        projects={projects}
        activeProject={activeProject}
        onToggleMaterialPurchased={handleToggleMaterialPurchasedFromList}
        onNotify={notify}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.options.title || ''}
        message={confirmState?.options.message || ''}
        confirmLabel={confirmState?.options.confirmLabel}
        cancelLabel={confirmState?.options.cancelLabel}
        tone={confirmState?.options.tone}
        onConfirm={() => resolveConfirm(true)}
        onCancel={() => resolveConfirm(false)}
      />
    </div>
  );
}

// Initial project seed demonstrating multi-disciplinary ambiguous capabilities
function createInitialProject(): Project {
  const seed: Project = {
    id: 'proj_timber_solar_workshop',
    name: 'Timber-Frame Workshop & Solar Microgrid Station',
    category: 'Carpentry & Renewable Energy',
    description: 'A 14x20 ft timber-framed insulated workshop featuring mortise-and-tenon structural joints, a roof-mounted 3.2kW solar array with 48V LiFePO4 battery bank, gravity rainwater collection, and an integrated passive solar greenhouse bench.',
    location: 'Temperate Region',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    hemisphere: 'Northern',
    hardinessZoneOrClimate: 'Temperate (Zone 7b - 8a)',
    dimensions: '14 ft x 20 ft (280 sq ft footprint, 12 ft peak)',
    environmentConditions: 'Outdoor gravel tamped pad / South-facing solar exposure',
    primaryMedium: 'Rough-sawn Douglas Fir, anodized aluminum PV racking, LiFePO4 cells',
    isSeasonal: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    summary: `This Timber-Frame Workshop and Solar Station is an engineered hybrid structure combining traditional heavy timber construction with an independent renewable energy microgrid. 

The structural skeleton utilizes 6x6 Douglas Fir posts secured to concrete pier footings with galvanized standoff brackets to eliminate moisture wicking. A roof pitch of 35 degrees optimizes solar incidence while promoting rapid rainwater runoff into a 500-gallon catchment system. The 3.2kW photovoltaic array feeds an MPPT charge controller that maintains a 10kWh lithium iron phosphate battery bank, providing 240V split-phase power for woodworking machinery and climate control.`,
    constructionGuide: [
      'Step 1: Stake foundation grid, excavate 12" diameter frost-depth pier holes, pour concrete piers with galvanized standoff post bases.',
      'Step 2: Mill and layout heavy timber 6x6 posts and 4x8 tie-beams with traditional lap and mortise-tenon joinery; raise bents and secure with temporary diagonal bracing.',
      'Step 3: Sheathe roof deck with 5/8" tongue-and-groove CDX plywood, apply self-adhered synthetic underlayment, and install standing-seam metal roofing.',
      'Step 4: Mount anodized aluminum solar rail mounts into structural rafters; wire 8x 400W bifacial panels in series-parallel to MPPT inverter enclosure.',
      'Step 5: Install R-15 rockwool wall insulation, vapor barrier, interior plywood skin, and commission 48V battery safety disconnect breakers.'
    ],
    tipsAndPitfalls: [
      'Never mount wood posts in direct contact with concrete—always use 1-inch elevated metal standoff brackets to prevent capillary moisture rot.',
      'Ensure DC solar disconnect switches are positioned within arm\'s reach of the main inverter and clearly labeled for emergency shutoff.',
      'Calculate thermal expansion tolerances when installing long metal roof panels and aluminum PV racking to prevent fastener fatigue.'
    ],
    components: [
      {
        id: 'c-1',
        name: 'Heavy Timber 6x6 Douglas Fir Posts & Beams',
        type: 'structural',
        primaryWindowOrPhase: 'Phase 1 - Framing',
        secondaryWindowOrPhase: 'Phase 2 - Joinery',
        maintenanceWindow: 'Annual inspection',
        specifications: '#1 Dense Kiln-Dried structural timber, oil sealed',
        spacingOrQuantity: '8 primary columns (8 ft O.C.)',
        notes: 'Pre-check for straightness and seal end-grain with wax emulsion to avoid checking.',
        isReadyOrInstalled: true
      },
      {
        id: 'c-2',
        name: '400W Monocrystalline Bifacial Solar Modules',
        type: 'electrical',
        primaryWindowOrPhase: 'Phase 3 - Roofing',
        secondaryWindowOrPhase: 'Phase 4 - Wiring',
        maintenanceWindow: 'Bi-annual panel cleaning',
        specifications: 'Voc 49.5V, Isc 10.2A, IP68 junction box',
        spacingOrQuantity: '8 panels (3.2 kW total array)',
        notes: 'Wire in 2 strings of 4 panels to stay safely within MPPT 250V maximum input voltage.',
        isReadyOrInstalled: true
      },
      {
        id: 'c-3',
        name: '48V 200Ah LiFePO4 Server-Rack Battery Bank',
        type: 'electrical',
        primaryWindowOrPhase: 'Phase 4 - Commissioning',
        secondaryWindowOrPhase: 'Phase 4 - Testing',
        maintenanceWindow: 'Quarterly state-of-health audit',
        specifications: '10.24 kWh capacity, built-in 100A smart BMS',
        spacingOrQuantity: '2x 48V 100Ah modules in parallel',
        notes: 'Install inside insulated, vented enclosure maintained between 10°C and 30°C.',
        isReadyOrInstalled: false
      },
      {
        id: 'c-4',
        name: 'Rainwater First-Flush Vortex Diverter',
        type: 'hardware',
        primaryWindowOrPhase: 'Phase 3 - Plumbing',
        secondaryWindowOrPhase: 'Phase 4 - Testing',
        maintenanceWindow: 'Monthly debris cleanout',
        specifications: '4-inch PVC dual chamber, 20-gallon initial diversion',
        spacingOrQuantity: '1 unit per gutter downspout',
        notes: 'Prevents roof sediment and pollen from contaminating main holding reservoir.',
        isReadyOrInstalled: false
      }
    ],
    materials: [
      { id: 'm-1', item: 'Rough Sawn 6x6x12\' Structural Timbers', category: 'Lumber & Timber', quantity: '10 timbers', estimatedCost: 480, purchased: true, supplierOrSource: 'Local Sawmill' },
      { id: 'm-2', item: '400W Tier-1 Bifacial Solar Panels', category: 'Electrical & Solar', quantity: '8 panels', estimatedCost: 1120, purchased: true, supplierOrSource: 'Solar Wholesale' },
      { id: 'm-3', item: '5kW Hybrid MPPT Inverter / Charger (48V)', category: 'Electrical & Solar', quantity: '1 unit', estimatedCost: 890, purchased: false, supplierOrSource: 'Renewable Power Store' },
      { id: 'm-4', item: '48V 100Ah Lithium Iron Phosphate Batteries', category: 'Electrical & Solar', quantity: '2 units', estimatedCost: 1600, purchased: false, supplierOrSource: 'Battery Depot' },
      { id: 'm-5', item: 'Heavy Galvanized Timber Screws & Post Anchors', category: 'Hardware & Fasteners', quantity: '4 boxes', estimatedCost: 140, purchased: true, supplierOrSource: 'Fastener Specialty' },
      { id: 'm-6', item: 'Standing Seam Metal Roofing (26 Gauge)', category: 'Lumber & Timber', quantity: '350 sq ft', estimatedCost: 650, purchased: false, supplierOrSource: 'Metal Supply' },
      { id: 'm-7', item: 'First-Flush Vortex Diverter & 4" PVC Piping', category: 'Plumbing & Piping', quantity: '1 kit', estimatedCost: 185, purchased: false, supplierOrSource: 'Irrigation Supply' },
      { id: 'm-8', item: 'Exterior Timber Oil & End-Grain Sealer', category: 'Finishes & Sealants', quantity: '2 gal', estimatedCost: 95, purchased: false, supplierOrSource: 'Woodcraft Hardware' }
    ],
    layout: {
      cols: 20,
      rows: 14,
      cellSize: 1,
      unit: 'ft',
      showLabels: true,
      showCoordinates: true,
      markers: [
        { id: 'lm-post-nw', componentId: 'c-1', label: 'NW 6×6 Post', category: 'structural', x: 1, y: 1, width: 1, height: 1, shape: 'circle', color: 'amber', notes: 'Pier footing with standoff base' },
        { id: 'lm-post-ne', componentId: 'c-1', label: 'NE 6×6 Post', category: 'structural', x: 18, y: 1, width: 1, height: 1, shape: 'circle', color: 'amber', notes: 'Pier footing with standoff base' },
        { id: 'lm-post-sw', componentId: 'c-1', label: 'SW 6×6 Post', category: 'structural', x: 1, y: 12, width: 1, height: 1, shape: 'circle', color: 'amber', notes: 'Pier footing with standoff base' },
        { id: 'lm-post-se', componentId: 'c-1', label: 'SE 6×6 Post', category: 'structural', x: 18, y: 12, width: 1, height: 1, shape: 'circle', color: 'amber', notes: 'Pier footing with standoff base' },
        { id: 'lm-solar-a', componentId: 'c-2', label: 'Solar Array String A', category: 'electrical', x: 4, y: 8, width: 6, height: 3, shape: 'square', color: 'sky', notes: '4× 400W panels (south roof slope)' },
        { id: 'lm-solar-b', componentId: 'c-2', label: 'Solar Array String B', category: 'electrical', x: 11, y: 8, width: 6, height: 3, shape: 'square', color: 'sky', notes: '4× 400W panels (south roof slope)' },
        { id: 'lm-battery', componentId: 'c-3', label: '48V Battery & MPPT', category: 'electrical', x: 2, y: 3, width: 3, height: 2, shape: 'square', color: 'emerald', notes: 'Insulated enclosure, 10–30°C' },
        { id: 'lm-rain', componentId: 'c-4', label: 'Rainwater Diverter', category: 'hardware', x: 16, y: 3, width: 2, height: 2, shape: 'square', color: 'teal', notes: 'Downspout vortex + 20 gal flush' },
      ],
    },
    maintenanceTasks: [
      {
        id: 't-1',
        title: 'Spring Solar Array Cleaning & Timber Joinery Inspection',
        season: 'Spring',
        frequency: 'Seasonal startup',
        instructions: 'Wash pollen and winter dust off solar glass; inspect timber joints for seasonal moisture expansion; check foundation anchor torque.',
        completed: true,
        status: 'completed',
        priority: 'High',
        targetMonth: 'April'
      },
      {
        id: 't-2',
        title: 'Summer Peak Generation & Ventilation Fan Audit',
        season: 'Summer',
        frequency: 'Monthly',
        instructions: 'Inspect inverter exhaust fans, verify thermal dissipation around battery bank, and check gutter downspout screens before summer storms.',
        completed: false,
        status: 'in_progress',
        priority: 'Medium',
        targetMonth: 'July'
      },
      {
        id: 't-3',
        title: 'Autumn Rainwater Winterization & Roof Clearance',
        season: 'Autumn',
        frequency: 'Once',
        instructions: 'Drain external rainwater diversion pipes to prevent freeze ruptures; clear fallen leaves from roof valleys and solar racking.',
        completed: false,
        status: 'todo',
        priority: 'High',
        targetMonth: 'October'
      },
      {
        id: 't-4',
        title: 'Winter Snow Clearing & Battery Temperature Monitoring',
        season: 'Winter',
        frequency: 'Monthly',
        instructions: 'Safely sweep heavy snow accumulation from lower panel edges; verify battery internal heating pads keep cell temperature above 5°C.',
        completed: false,
        status: 'todo',
        priority: 'High',
        targetMonth: 'January'
      }
    ],
    citations: [
      {
        title: 'Timber Framers Guild - Heavy Timber Structural Standards',
        url: 'https://www.tfguild.org',
        snippet: 'Engineering specifications for traditional mortise and tenon joinery and wind load calculations.',
        sourceEngine: 'Timber Engineering'
      },
      {
        title: 'National Renewable Energy Laboratory - Photovoltaic Sizing',
        url: 'https://www.nrel.gov/research/re-photovoltaics.html',
        snippet: 'Optimal panel tilt angles by latitude and battery storage round-trip efficiency models.',
        sourceEngine: 'Renewable Standards'
      },
      {
        title: 'Fine Homebuilding - Frost Footing and Structural Anchors',
        url: 'https://www.finehomebuilding.com',
        snippet: 'Best practices for isolated pier pads, moisture standoff brackets, and shear wall bracing.',
        sourceEngine: 'Building Science'
      }
    ],
    ideas: [
      {
        id: 'idea-1',
        title: 'Timber Frame Shed & Pergola Joinery',
        description: 'Mortise and tenon jointed cedar framing on gravel tamped footers with weather-resistant natural oil finish.',
        imageUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1000&q=80',
        tags: ['Timber Frame', 'Joinery', 'Cedar', 'Structural']
      },
      {
        id: 'idea-2',
        title: 'Off-Grid Photovoltaic Array & Battery Storage',
        description: 'Roof-mounted bifacial solar panels paired with high-efficiency MPPT charge controller and 48V LiFePO4 battery rack.',
        imageUrl: 'https://images.unsplash.com/photo-1508873696983-2df5293cb32b?auto=format&fit=crop&w=1000&q=80',
        tags: ['Photovoltaic', 'LiFePO4', 'MPPT', 'Clean Energy']
      },
      {
        id: 'idea-3',
        title: 'Modular Custom Workshop Tool Wall & Workbench',
        description: 'French cleat modular storage system maximizing vertical wall space for hand tools and power equipment.',
        imageUrl: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=1000&q=80',
        tags: ['Workbench', 'Modular', 'Organization', 'Craftsmanship']
      }
    ]
  };
  const todayIso = toLocalIsoDate(new Date());
  const nowIso = new Date().toISOString();
  const timeline = createDefaultTimeline(seed, { leadOffsetDays: -14 });
  const phase3Id = timeline.items.find((i) => i.id === 'gi-phase-3')?.id || timeline.items[0]?.id;
  const batteryMsId = timeline.items.find((i) => i.id === 'gi-ms-c-3')?.id || timeline.items[0]?.id;
  const phase4Id = timeline.items.find((i) => i.id === 'gi-phase-4')?.id || timeline.items[0]?.id;

  return {
    ...seed,
    timeline,
    budgetConfig: createDefaultBudgetConfig(),
    risks: [
      {
        id: 'risk-1',
        title: '48V LiFePO4 battery bank shipment lead time',
        description: 'Backordered rack modules could slip commissioning window by 1–2 weeks if not ordered ahead of roof close-in.',
        severity: 'High',
        status: 'Open',
        category: 'Supply Chain',
        mitigation: 'Confirm stock with alternate regional distributor and reserve backup freight slot.',
        owner: 'Procurement',
        dueDate: addDaysIso(todayIso, 14),
        linkedMilestoneId: batteryMsId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'risk-2',
        title: 'High wind / wet weather during standing-seam roof install',
        description: 'Slippery 26-gauge metal panels increase fall hazard and delay solar rail layout.',
        severity: 'Medium',
        status: 'Mitigating',
        category: 'Weather',
        mitigation: 'Monitor 7-day construction weather brief and schedule lift work on calm, dry mornings.',
        owner: 'Site Lead',
        dueDate: addDaysIso(todayIso, 21),
        linkedMilestoneId: phase3Id,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'risk-3',
        title: 'MPPT DC disconnect labeling & torque verification',
        description: 'Code compliance check requires labeled rapid-shutoff access and calibrated busbar torque before live power.',
        severity: 'Critical',
        status: 'Open',
        category: 'Safety',
        mitigation: 'Complete two-person pre-energization checklist and document torque marks with work photos.',
        owner: 'Electrical',
        dueDate: addDaysIso(todayIso, 30),
        linkedMilestoneId: phase4Id,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        materialId: 'm-1',
        title: 'Douglas Fir 6x6 timbers + kiln-dry milling',
        category: 'Lumber & Timber',
        amount: 548.5,
        currency: 'USD',
        exchangeRateToBase: 1,
        date: addDaysIso(todayIso, -12),
        vendor: 'Local Sawmill',
        receiptRef: 'INV-4082',
        paymentMethod: 'Bank Transfer',
        notes: 'Select structural grade carried a lumber surcharge over initial quote.',
      },
      {
        id: 'exp-2',
        materialId: 'm-5',
        title: 'Galvanized timber screws & standoff post anchors',
        category: 'Hardware & Fasteners',
        amount: 136.2,
        currency: 'USD',
        exchangeRateToBase: 1,
        date: addDaysIso(todayIso, -10),
        vendor: 'Fastener Specialty',
        receiptRef: 'FS-1194',
        paymentMethod: 'Card',
      },
      {
        id: 'exp-3',
        materialId: 'm-2',
        title: '8x 400W bifacial solar modules (pallet)',
        category: 'Electrical & Solar',
        amount: 1045.0,
        currency: 'USD',
        exchangeRateToBase: 1,
        date: addDaysIso(todayIso, -6),
        vendor: 'Solar Wholesale',
        receiptRef: 'SW-88210',
        paymentMethod: 'Bank Transfer',
        notes: 'Applied 6.7% seasonal pallet discount.',
      },
      {
        id: 'exp-4',
        title: 'Flatbed lumber delivery & crane offload',
        category: 'Lumber & Timber',
        amount: 65.0,
        currency: 'USD',
        exchangeRateToBase: 1,
        date: addDaysIso(todayIso, -11),
        vendor: 'Valley Freight',
        receiptRef: 'VF-309',
        paymentMethod: 'Card',
        notes: 'Unbudgeted delivery fee for 12 ft timber lengths.',
      },
    ],
  };
}
