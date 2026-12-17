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
  Cpu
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
}) => {
  const [showProjectsDropdown, setShowProjectsDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-stone-900 border-b border-stone-800 text-stone-100 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Logo and Project Switcher */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center shadow-inner shadow-emerald-400/20 text-white font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-200 bg-clip-text text-transparent">
                  PlanTerra
                </span>
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800/60">
                  Rig.rs + MCP
                </span>
              </div>
              <p className="text-[11px] text-stone-400 hidden sm:block">
                Universal Project & Engineering Architect
              </p>
            </div>
          </div>

          {/* Project Switcher */}
          <div className="relative">
            <button
              onClick={() => setShowProjectsDropdown(!showProjectsDropdown)}
              className="flex items-center gap-2 bg-stone-800/90 hover:bg-stone-700/90 border border-stone-700 rounded-lg px-3 py-1.5 text-xs font-medium text-stone-200 transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span className="max-w-[140px] sm:max-w-[200px] truncate">
                {activeProject ? activeProject.name : 'Select Project'}
              </span>
              <ChevronDown className="w-3 h-3 text-stone-400 ml-1" />
            </button>

            {showProjectsDropdown && (
              <div
                className="absolute left-0 mt-1.5 w-64 rounded-xl shadow-2xl border border-stone-700 py-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
                style={{ backgroundColor: '#1c1917' }}
              >
                <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Saved Projects ({projects.length})
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-stone-800">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        onSelectProject(p.id);
                        setShowProjectsDropdown(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-stone-800/80 transition-colors ${
                        activeProject?.id === p.id ? 'bg-emerald-950/40 text-emerald-300 font-medium' : 'text-stone-300'
                      }`}
                    >
                      <div className="truncate mr-2">
                        <div className="truncate font-medium">{p.name}</div>
                        <div className="text-[10px] text-stone-400">{p.category} • {p.location || 'Local'}</div>
                      </div>
                      {activeProject?.id === p.id && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                    </button>
                  ))}
                  {projects.length === 0 && (
                    <div className="px-3 py-3 text-xs text-stone-400 italic text-center">
                      No projects saved yet
                    </div>
                  )}
                </div>
                <div className="p-1.5 border-t border-stone-800">
                  <button
                    onClick={() => {
                      setShowProjectsDropdown(false);
                      onOpenNewProjectModal();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs font-medium text-emerald-400 hover:bg-emerald-950/40 rounded-lg flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create New Project
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center/Right Action Badges & Hub Controls */}
        <div className="flex items-center gap-2">
          {/* Create Project Button */}
          <button
            onClick={onOpenNewProjectModal}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-3 py-2 rounded-lg shadow-sm shadow-emerald-900/40 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Project</span>
          </button>

          {/* Rig.rs AI Provider Hub */}
          <button
            onClick={onOpenRigModal}
            title="Rig.rs Rust LLM Provider Framework"
            className="hidden md:flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700/80 border border-stone-700 text-amber-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors"
          >
            <Cpu className="w-3.5 h-3.5 text-amber-400" />
            <span>Rig.rs</span>
          </button>

          {/* MCP Server Badge */}
          <button
            onClick={onOpenMCPModal}
            title="Inspect Model Context Protocol (MCP) Server"
            className="hidden sm:flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700/80 border border-stone-700 text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            <span>MCP</span>
          </button>

          {/* SQLite DB Hub */}
          <button
            onClick={onOpenSQLModal}
            title="Open SQLite Database & SQL Console"
            className="hidden lg:flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700/80 border border-stone-700 text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors"
          >
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            <span>SQLite</span>
          </button>

          {/* Tauri & Rust Hub */}
          <button
            onClick={onOpenTauriModal}
            title="Tauri Desktop & Rust Backend Packager"
            className="hidden lg:flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700/80 border border-stone-700 text-stone-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors"
          >
            <Monitor className="w-3.5 h-3.5 text-cyan-400" />
            <span>Tauri</span>
          </button>

          {/* Google Drive Integration Button */}
          {user ? (
            <div className="relative">
              <div className="flex items-center gap-1 bg-stone-800/90 border border-stone-700 rounded-lg p-0.5">
                <button
                  onClick={onQuickSyncDrive}
                  disabled={isSyncingDrive}
                  title="Sync database and project to Google Drive"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-sky-400 hover:bg-stone-700 rounded-md transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDrive ? 'animate-spin text-sky-400' : ''}`} />
                  <span className="hidden sm:inline">Drive Sync</span>
                </button>
                <button
                  onClick={onOpenDriveModal}
                  title="View Google Drive backups"
                  className="p-1.5 hover:bg-stone-700 rounded-md text-stone-300 transition-colors"
                >
                  <Cloud className="w-3.5 h-3.5 text-sky-400" />
                </button>
                <button
                  onClick={() => setShowUserDropdown(!showUserDropdown)}
                  className="p-1 hover:bg-stone-700 rounded-md transition-colors"
                >
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="User" className="w-5 h-5 rounded-full" />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-sky-700 text-[10px] flex items-center justify-center font-bold text-white">
                      {user.email ? user.email.charAt(0).toUpperCase() : 'G'}
                    </div>
                  )}
                </button>
              </div>

              {showUserDropdown && (
                <div
                  className="absolute right-0 mt-1.5 w-56 rounded-xl shadow-xl border border-stone-700 py-2 z-50 text-xs"
                  style={{ backgroundColor: '#1c1917' }}
                >
                  <div className="px-3 py-1.5 border-b border-stone-800">
                    <p className="text-stone-200 font-medium truncate">{user.displayName || 'Google Account'}</p>
                    <p className="text-[11px] text-stone-400 truncate">{user.email}</p>
                  </div>
                  <div className="py-1">
                    <button
                      onClick={() => {
                        setShowUserDropdown(false);
                        onOpenDriveModal();
                      }}
                      className="w-full text-left px-3 py-1.5 text-stone-300 hover:bg-stone-800 flex items-center gap-2"
                    >
                      <FolderSync className="w-3.5 h-3.5 text-sky-400" />
                      Manage Drive Backups
                    </button>
                    <button
                      onClick={() => {
                        setShowUserDropdown(false);
                        onSignOut();
                      }}
                      className="w-full text-left px-3 py-1.5 text-rose-400 hover:bg-stone-800"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={onSignIn}
              disabled={isLoggingIn}
              className="flex items-center gap-2 bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shadow-sm"
            >
              {isLoggingIn ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
              ) : (
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"/>
                  <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.03 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                </svg>
              )}
              <span className="hidden sm:inline">Connect Drive</span>
            </button>
          )}
        </div>
      </div>

      {driveSyncSuccess && (
        <div className="bg-emerald-950/90 border-t border-b border-emerald-800/80 px-4 py-1.5 text-[11px] text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{driveSyncSuccess}</span>
          </div>
        </div>
      )}
    </header>
  );
};
