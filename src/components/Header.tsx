import React, { useState } from 'react';
import { Project } from '../types/project';
import {
  Sparkles,
  Plus,
  Cloud,
  Database,
  Terminal,
  Monitor,
  CheckCircle2,
  RefreshCw,
  ChevronDown,
  Layers,
  FolderSync,
  Cpu,
  Sun,
  Moon,
  Settings,
  Briefcase,
  Search,
  Undo2,
  Redo2,
  Menu,
  X,
  Copy,
  CalendarClock,
  ShoppingCart,
} from 'lucide-react';
import { User } from 'firebase/auth';

interface HeaderProps {
  projects: Project[];
  activeProject: Project | null;
  onSelectProject: (id: string) => void;
  onOpenNewProjectModal: () => void;
  onOpenSQLModal: () => void;
  onOpenMCPModal: () => void;
  onOpenRigModal: () => void;
  onOpenTauriModal: () => void;
  onOpenDriveModal: () => void;
  user: User | null;
  isLoggingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  isSyncingDrive: boolean;
  driveSyncSuccess: string | null;
  onQuickSyncDrive: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenSettingsModal: () => void;
  onOpenPortfolioModal?: () => void;
  onOpenCommandPalette?: () => void;
  onDuplicateActiveProject?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onOpenAgendaModal?: () => void;
  urgentAgendaCount?: number;
  onOpenShoppingListModal?: () => void;
  neededShoppingCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  projects,
  activeProject,
  onSelectProject,
  onOpenNewProjectModal,
  onOpenSQLModal,
  onOpenMCPModal,
  onOpenRigModal,
  onOpenTauriModal,
  onOpenDriveModal,
  user,
  isLoggingIn,
  onSignIn,
  onSignOut,
  isSyncingDrive,
  driveSyncSuccess,
  onQuickSyncDrive,
  theme,
  onToggleTheme,
  onOpenSettingsModal,
  onOpenPortfolioModal,
  onOpenCommandPalette,
  onDuplicateActiveProject,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onOpenAgendaModal,
  urgentAgendaCount = 0,
  onOpenShoppingListModal,
  neededShoppingCount = 0,
}) => {
  const [showProjectsDropdown, setShowProjectsDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const isDark = theme === 'dark';

  return (
    <header className="sticky top-0 z-40 bg-paper-50/95 dark:bg-stone-900 backdrop-blur-sm border-b border-paper-300 dark:border-stone-800 text-stone-900 dark:text-stone-100 shadow-xs dark:shadow-md transition-colors duration-150">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Logo and Project Switcher */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 dark:from-emerald-500 dark:to-teal-700 flex items-center justify-center shadow-inner shadow-emerald-400/20 text-white font-bold shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight whitespace-nowrap bg-gradient-to-r from-emerald-700 via-teal-700 to-amber-700 dark:from-emerald-400 dark:via-teal-300 dark:to-amber-200 bg-clip-text text-transparent">
                  PlanTerra
                </span>
                <span className="hidden xl:inline-block text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 whitespace-nowrap">
                  Rig.rs + MCP
                </span>
              </div>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 hidden sm:block whitespace-nowrap">
                Universal Project &amp; Engineering Architect
              </p>
            </div>
          </div>

          {/* Project Switcher */}
          <div className="relative min-w-0">
            <button
              type="button"
              onClick={() => {
                setShowUserDropdown(false);
                setShowProjectsDropdown(!showProjectsDropdown);
              }}
              className="flex items-center gap-2 bg-white hover:bg-paper-200/70 dark:bg-stone-800/90 dark:hover:bg-stone-700/90 border border-paper-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-xs font-medium text-stone-800 dark:text-stone-200 transition-colors whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="max-w-[110px] sm:max-w-[170px] lg:max-w-[200px] truncate">
                {activeProject ? activeProject.name : 'Select Project'}
              </span>
              <ChevronDown className="w-3 h-3 text-stone-500 dark:text-stone-400 ml-0.5 shrink-0" />
            </button>

            {showProjectsDropdown && (
              <div className="absolute left-0 mt-1.5 w-64 rounded-xl bg-paper-50 dark:bg-stone-900 shadow-xl dark:shadow-2xl border border-paper-300 dark:border-stone-700 py-1.5 z-50">
                <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Saved Projects ({projects.length})
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-paper-200 dark:divide-stone-800">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectProject(p.id);
                        setShowProjectsDropdown(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-paper-200/70 dark:hover:bg-stone-800/80 transition-colors ${
                        activeProject?.id === p.id
                          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium'
                          : 'text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <div className="truncate mr-2">
                        <div className="truncate font-medium">{p.name}</div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400">{p.category} • {p.location || 'Local'}</div>
                      </div>
                      {activeProject?.id === p.id && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                    </button>
                  ))}
                  {projects.length === 0 && (
                    <div className="px-3 py-3 text-xs text-stone-500 dark:text-stone-400 italic text-center">
                      No projects saved yet
                    </div>
                  )}
                </div>
                <div className="p-1.5 border-t border-paper-200 dark:border-stone-800 space-y-1">
                  {onOpenPortfolioModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowProjectsDropdown(false);
                        onOpenPortfolioModal();
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg flex items-center gap-1.5 transition-colors"
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      Portfolio Overview ({projects.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowProjectsDropdown(false);
                      onOpenNewProjectModal();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create New Project
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center/Right Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Quick Search / Command Palette */}
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Search projects and commands (Ctrl+K)"
              title="Search across all projects & commands (Ctrl/Cmd+K)"
              className="flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Search className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden xl:inline-block ml-0.5 px-1 py-0.2 rounded bg-paper-200 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-[10px] font-mono text-stone-500 dark:text-stone-400">
                ⌘K
              </kbd>
            </button>
          )}

          {/* Undo / Redo History */}
          {(onUndo || onRedo) && (
            <div className="hidden sm:flex items-center rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 overflow-hidden shrink-0">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                aria-label="Undo last project edit (Ctrl+Z)"
                title="Undo last project edit (Ctrl/Cmd+Z)"
                className="p-1.5 text-stone-700 dark:text-stone-300 hover:bg-paper-200/70 dark:hover:bg-stone-700 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-paper-300 dark:bg-stone-700" aria-hidden="true" />
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                aria-label="Redo project edit (Ctrl+Shift+Z)"
                title="Redo project edit (Ctrl/Cmd+Shift+Z)"
                className="p-1.5 text-stone-700 dark:text-stone-300 hover:bg-paper-200/70 dark:hover:bg-stone-700 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Today & This Week Agenda */}
          {onOpenAgendaModal && (
            <button
              type="button"
              onClick={onOpenAgendaModal}
              title="Today & This Week Cross-Project Agenda"
              className="hidden md:flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarClock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Agenda</span>
              {urgentAgendaCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-mono text-[10px] font-bold">
                  {urgentAgendaCount}
                </span>
              )}
            </button>
          )}

          {/* Store Shopping List */}
          {onOpenShoppingListModal && (
            <button
              type="button"
              onClick={onOpenShoppingListModal}
              title="Printable Store-Ready BOM Shopping List"
              className="hidden xl:flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Shop List</span>
              {neededShoppingCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-paper-200 dark:bg-stone-900 text-stone-700 dark:text-stone-300 font-mono text-[10px] font-bold">
                  {neededShoppingCount}
                </span>
              )}
            </button>
          )}

          {/* Portfolio Overview Button */}
          {onOpenPortfolioModal && (
            <button
              type="button"
              onClick={onOpenPortfolioModal}
              title="Cross-Project Portfolio Overview"
              className="hidden xl:flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Briefcase className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Portfolio</span>
            </button>
          )}

          {/* Create Project Button */}
          <button
            type="button"
            onClick={onOpenNewProjectModal}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-3 py-2 rounded-lg shadow-sm shadow-emerald-600/20 dark:shadow-emerald-900/40 transition-all hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Project</span>
          </button>

          {/* Rig.rs AI Provider Hub */}
          <button
            type="button"
            onClick={onOpenRigModal}
            title="Rig.rs Rust LLM Provider Framework"
            className="hidden md:flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-amber-800 dark:text-amber-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Cpu className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Rig.rs</span>
          </button>

          {/* MCP Server Badge */}
          <button
            type="button"
            onClick={onOpenMCPModal}
            title="Inspect Model Context Protocol (MCP) Server"
            className="hidden sm:flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
            <Terminal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>MCP</span>
          </button>

          {/* SQLite DB Hub */}
          <button
            type="button"
            onClick={onOpenSQLModal}
            title="Open SQLite Database & SQL Console"
            className="hidden lg:flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>SQLite</span>
          </button>

          {/* Tauri & Rust Hub */}
          <button
            type="button"
            onClick={onOpenTauriModal}
            title="Tauri Desktop & Rust Backend Packager"
            className="hidden lg:flex items-center gap-1.5 bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700/80 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Monitor className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
            <span>Tauri</span>
          </button>

          {/* Theme Toggle Switch (Light Paper / Dark Slate) */}
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-label={isDark ? 'Switch to light paper theme' : 'Switch to dark slate theme'}
            title={isDark ? 'Dark slate theme — switch to light paper' : 'Light paper theme — switch to dark slate'}
            onClick={onToggleTheme}
            className="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-paper-300 bg-paper-200 p-[3px] transition-colors duration-200 hover:border-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-stone-700 dark:bg-stone-800 dark:hover:border-stone-500 cursor-pointer"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-white shadow-xs ring-1 ring-stone-900/5 transition-transform duration-200 ease-out dark:bg-stone-950 dark:ring-white/10 ${
                isDark ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
            <span className="relative z-10 flex h-6 w-6 items-center justify-center">
              <Sun
                className={`h-3.5 w-3.5 transition-colors duration-150 ${
                  isDark ? 'text-stone-500' : 'text-amber-600'
                }`}
              />
            </span>
            <span className="relative z-10 flex h-6 w-6 items-center justify-center">
              <Moon
                className={`h-3.5 w-3.5 transition-colors duration-150 ${
                  isDark ? 'text-emerald-400' : 'text-stone-500'
                }`}
              />
            </span>
          </button>

          {/* Settings Button */}
          <button
            type="button"
            onClick={() => {
              setShowProjectsDropdown(false);
              setShowUserDropdown(false);
              onOpenSettingsModal();
            }}
            aria-label="Open settings"
            title="Settings — Country, currency & appearance"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-paper-300 bg-white text-stone-700 hover:bg-paper-200/70 hover:text-stone-900 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700/80 dark:hover:text-stone-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Google Drive Integration Button */}
          {user ? (
            <div className="relative shrink-0">
              <div className="flex items-center gap-1 bg-white dark:bg-stone-800/90 border border-paper-300 dark:border-stone-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={onQuickSyncDrive}
                  disabled={isSyncingDrive}
                  title="Sync database and project to Google Drive"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-sky-700 dark:text-sky-400 hover:bg-paper-200/70 dark:hover:bg-stone-700 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDrive ? 'animate-spin text-sky-600 dark:text-sky-400' : ''}`} />
                  <span className="hidden sm:inline">Drive Sync</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenDriveModal}
                  title="View Google Drive backups"
                  className="p-1.5 hover:bg-paper-200/70 dark:hover:bg-stone-700 rounded-md text-stone-700 dark:text-stone-300 transition-colors"
                >
                  <Cloud className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectsDropdown(false);
                    setShowUserDropdown(!showUserDropdown);
                  }}
                  className="p-1 hover:bg-paper-200/70 dark:hover:bg-stone-700 rounded-md transition-colors"
                >
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="User" referrerPolicy="no-referrer" className="w-5 h-5 rounded-full" />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-sky-700 text-[10px] flex items-center justify-center font-bold text-white">
                      {user.email ? user.email.charAt(0).toUpperCase() : 'G'}
                    </div>
                  )}
                </button>
              </div>

              {showUserDropdown && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-paper-50 dark:bg-stone-900 shadow-xl border border-paper-300 dark:border-stone-700 py-2 z-50 text-xs">
                  <div className="px-3 py-1.5 border-b border-paper-200 dark:border-stone-800">
                    <p className="text-stone-900 dark:text-stone-200 font-medium truncate">{user.displayName || 'Google Account'}</p>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">{user.email}</p>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserDropdown(false);
                        onOpenDriveModal();
                      }}
                      className="w-full text-left px-3 py-1.5 text-stone-700 dark:text-stone-300 hover:bg-paper-200/70 dark:hover:bg-stone-800 flex items-center gap-2"
                    >
                      <FolderSync className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      Manage Drive Backups
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserDropdown(false);
                        onOpenSettingsModal();
                      }}
                      className="w-full text-left px-3 py-1.5 text-stone-700 dark:text-stone-300 hover:bg-paper-200/70 dark:hover:bg-stone-800 flex items-center gap-2"
                    >
                      <Settings className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserDropdown(false);
                        onSignOut();
                      }}
                      className="w-full text-left px-3 py-1.5 text-rose-700 dark:text-rose-400 hover:bg-paper-200/70 dark:hover:bg-stone-800"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={isLoggingIn}
              className="flex items-center gap-2 bg-white hover:bg-paper-200/70 dark:bg-stone-850 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shadow-xs dark:shadow-sm whitespace-nowrap shrink-0"
            >
              {isLoggingIn ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600 dark:text-sky-400" />
              ) : (
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"/>
                  <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.03 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                </svg>
              )}
              <span className="hidden sm:inline">Connect Drive</span>
            </button>
          )}
          {/* Mobile Tools Menu Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowProjectsDropdown(false);
              setShowUserDropdown(false);
              setShowMobileMenu((v) => !v);
            }}
            aria-label={showMobileMenu ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={showMobileMenu}
            className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-paper-300 bg-white text-stone-700 hover:bg-paper-200/70 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 shrink-0"
          >
            {showMobileMenu ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Drawer Menu */}
      {showMobileMenu && (
        <div className="lg:hidden border-t border-paper-300 dark:border-stone-800 bg-paper-50 dark:bg-stone-900 px-4 py-3 space-y-2 shadow-lg">
          <div className="grid grid-cols-2 gap-2 text-xs">
            {onUndo && (
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => { onUndo(); setShowMobileMenu(false); }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
                <span>Undo</span>
              </button>
            )}
            {onRedo && (
              <button
                type="button"
                disabled={!canRedo}
                onClick={() => { onRedo(); setShowMobileMenu(false); }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 disabled:opacity-40"
              >
                <Redo2 className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
                <span>Redo</span>
              </button>
            )}
            {onOpenAgendaModal && (
              <button
                type="button"
                onClick={() => { onOpenAgendaModal(); setShowMobileMenu(false); }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
              >
                <span className="flex items-center gap-2">
                  <CalendarClock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>Today Agenda</span>
                </span>
                {urgentAgendaCount > 0 && (
                  <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300">{urgentAgendaCount}</span>
                )}
              </button>
            )}
            {onOpenShoppingListModal && (
              <button
                type="button"
                onClick={() => { onOpenShoppingListModal(); setShowMobileMenu(false); }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
              >
                <span className="flex items-center gap-2">
                  <ShoppingCart className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Shop List</span>
                </span>
                {neededShoppingCount > 0 && (
                  <span className="text-[10px] font-mono font-bold text-stone-600 dark:text-stone-300">{neededShoppingCount}</span>
                )}
              </button>
            )}
            {onOpenPortfolioModal && (
              <button
                type="button"
                onClick={() => { onOpenPortfolioModal(); setShowMobileMenu(false); }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
              >
                <Briefcase className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Portfolio</span>
              </button>
            )}
            {onDuplicateActiveProject && activeProject && (
              <button
                type="button"
                onClick={() => { onDuplicateActiveProject(); setShowMobileMenu(false); }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
              >
                <Copy className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>Duplicate</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => { onOpenSQLModal(); setShowMobileMenu(false); }}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
            >
              <Database className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>SQLite</span>
            </button>
            <button
              type="button"
              onClick={() => { onOpenMCPModal(); setShowMobileMenu(false); }}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
            >
              <Terminal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>MCP Tools</span>
            </button>
            <button
              type="button"
              onClick={() => { onOpenRigModal(); setShowMobileMenu(false); }}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
            >
              <Cpu className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Rig.rs</span>
            </button>
            <button
              type="button"
              onClick={() => { onOpenTauriModal(); setShowMobileMenu(false); }}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700"
            >
              <Monitor className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
              <span>Tauri Hub</span>
            </button>
          </div>
        </div>
      )}

      {driveSyncSuccess && (
        <div className="bg-emerald-50 dark:bg-emerald-950/90 border-t border-b border-emerald-200 dark:border-emerald-800/80 px-4 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{driveSyncSuccess}</span>
          </div>
        </div>
      )}
    </header>
  );
};
