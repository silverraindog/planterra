import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Project, getTaskStatus, isBudgetEnabled } from '../types/project';
import {
  Search,
  X,
  Layers,
  Plus,
  Copy,
  Sparkles,
  Calendar,
  FileDown,
  Undo2,
  Redo2,
  Briefcase,
  Database,
  ShieldAlert,
  CheckSquare,
  Wallet,
  Wrench,
  Package,
  GanttChartSquare,
  Sun,
  Moon,
  Settings,
  ArrowRight,
  CornerDownLeft,
  Lightbulb,
  BookOpen,
  CalendarClock,
  ShoppingCart,
} from 'lucide-react';

export type JumpTab =
  | 'overview'
  | 'ideas'
  | 'research'
  | 'tables'
  | 'budget'
  | 'photos'
  | 'layout'
  | 'gantt'
  | 'schedule'
  | 'maintenance'
  | 'risks'
  | 'guide'
  | 'analytics'
  | 'walkthrough'
  | 'telemetry'
  | 'sqlite'
  | 'mcp'
  | 'rig'
  | 'tauri';

interface SearchEntry {
  id: string;
  group: 'Actions' | 'Projects' | 'Ideas & Visuals' | 'Research & Guides' | 'Components & Materials' | 'Tasks & Schedule' | 'Risks & Expenses';
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.FC<{ className?: string }>;
  badge?: string;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  activeProject: Project | null;
  canUndo: boolean;
  canRedo: boolean;
  theme: 'dark' | 'light';
  onSelectProjectAndTab: (projectId: string, tab?: JumpTab) => void;
  onOpenNewProject: () => void;
  onDuplicateActive: () => void;
  onOpenRefine: () => void;
  onExportIcs: () => void;
  onOpenExportModal: () => void;
  onOpenPortfolio: () => void;
  onOpenSQLModal: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenAgenda?: () => void;
  onOpenShoppingList?: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  projects,
  activeProject,
  canUndo,
  canRedo,
  theme,
  onSelectProjectAndTab,
  onOpenNewProject,
  onDuplicateActive,
  onOpenRefine,
  onExportIcs,
  onOpenExportModal,
  onOpenPortfolio,
  onOpenSQLModal,
  onOpenSettings,
  onToggleTheme,
  onUndo,
  onRedo,
  onOpenAgenda,
  onOpenShoppingList,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const allEntries = useMemo<SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];

    // Quick Actions
    if (onOpenAgenda) {
      entries.push({
        id: 'act-agenda',
        group: 'Actions',
        title: 'Open Today & This Week Agenda',
        subtitle: `Overdue, due today, and 7-day tasks across ${projects.length} projects`,
        keywords: 'agenda today this week overdue schedule queue tasks due',
        icon: CalendarClock,
        onSelect: onOpenAgenda,
      });
    }
    if (onOpenShoppingList) {
      entries.push({
        id: 'act-shopping-list',
        group: 'Actions',
        title: 'Open Printable Store Shopping List',
        subtitle: 'Group unpurchased BOM materials by supplier or category and print',
        keywords: 'shopping list bom store supplier hardware print checklist buy',
        icon: ShoppingCart,
        onSelect: onOpenShoppingList,
      });
    }
    entries.push({
      id: 'act-new',
      group: 'Actions',
      title: 'Create New Project or Use Template',
      subtitle: 'Launch an AI blueprint or start from a curated template',
      keywords: 'create new project template add blueprint',
      icon: Plus,
      onSelect: onOpenNewProject,
    });

    if (activeProject) {
      entries.push(
        {
          id: 'act-ideas',
          group: 'Actions',
          title: 'Open Ideas & Web Images Studio',
          subtitle: `Brainstorm concepts and pull internet photos for ${activeProject.name}`,
          keywords: 'ideas images photos inspiration web internet moodboard ai',
          icon: Lightbulb,
          badge: `${activeProject.ideas?.length || 0}`,
          onSelect: () => onSelectProjectAndTab(activeProject.id, 'ideas'),
        },
        {
          id: 'act-research',
          group: 'Actions',
          title: 'Open Ollama Research & Skills Manager',
          subtitle: `Manage local instructions, crawl URLs into SKILL.md, and distill knowledge for ${activeProject.name}`,
          keywords: 'ollama research skills manager crawl url wiki skill.md distillation modelfile tags',
          icon: BookOpen,
          badge: `${activeProject.researchDocs?.length || 0}`,
          onSelect: () => onSelectProjectAndTab(activeProject.id, 'research'),
        },
        {
          id: 'act-refine',
          group: 'Actions',
          title: 'Refine Active Project with AI',
          subtitle: `Expand steps, materials, tasks or risks for ${activeProject.name}`,
          keywords: 'ai refine expand improve suggestions gemini',
          icon: Sparkles,
          badge: 'AI',
          onSelect: onOpenRefine,
        },
        {
          id: 'act-duplicate',
          group: 'Actions',
          title: 'Duplicate Active Project',
          subtitle: `Create a fresh copy of "${activeProject.name}"`,
          keywords: 'duplicate clone copy project',
          icon: Copy,
          onSelect: onDuplicateActive,
        },
        {
          id: 'act-ics',
          group: 'Actions',
          title: 'Export Schedule to Calendar (.ics)',
          subtitle: 'Download milestones, phases, and maintenance tasks',
          keywords: 'export calendar ics ical google apple outlook schedule',
          icon: Calendar,
          badge: '.ics',
          onSelect: onExportIcs,
        },
        {
          id: 'act-export',
          group: 'Actions',
          title: 'Export Report (PDF / Markdown / Release Notes)',
          subtitle: `Export blueprints and release notes for ${activeProject.name}`,
          keywords: 'export pdf markdown report release notes github',
          icon: FileDown,
          onSelect: onOpenExportModal,
        }
      );
    }

    if (canUndo) {
      entries.push({
        id: 'act-undo',
        group: 'Actions',
        title: 'Undo Last Project Edit',
        subtitle: 'Revert the most recent change to the active project',
        keywords: 'undo revert back history ctrl+z',
        icon: Undo2,
        badge: '⌘Z',
        onSelect: onUndo,
      });
    }
    if (canRedo) {
      entries.push({
        id: 'act-redo',
        group: 'Actions',
        title: 'Redo Project Edit',
        subtitle: 'Re-apply the last undone change',
        keywords: 'redo forward history ctrl+shift+z',
        icon: Redo2,
        badge: '⇧⌘Z',
        onSelect: onRedo,
      });
    }

    entries.push(
      {
        id: 'act-portfolio',
        group: 'Actions',
        title: 'Open Portfolio Overview',
        subtitle: `Compare budgets, progress, and risks across ${projects.length} projects`,
        keywords: 'portfolio overview compare cross project dashboard',
        icon: Briefcase,
        onSelect: onOpenPortfolio,
      },
      {
        id: 'act-sqlite',
        group: 'Actions',
        title: 'Open SQLite Database Console',
        subtitle: 'Inspect IndexedDB quota, row counts, and run SQL queries',
        keywords: 'sqlite database sql console backup import export',
        icon: Database,
        onSelect: onOpenSQLModal,
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: `Switch to ${theme === 'dark' ? 'Light Paper' : 'Dark Slate'} Theme`,
        subtitle: 'Toggle display appearance',
        keywords: 'theme dark light appearance mode',
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: onToggleTheme,
      },
      {
        id: 'act-settings',
        group: 'Actions',
        title: 'Open Settings (Region, Currency & GitHub)',
        subtitle: 'Manage preferences and repository connection',
        keywords: 'settings preferences currency region country github',
        icon: Settings,
        onSelect: onOpenSettings,
      }
    );

    // Cross-project search index
    for (const p of projects) {
      entries.push({
        id: `proj-${p.id}`,
        group: 'Projects',
        title: p.name,
        subtitle: `${p.category} · ${p.location || 'Local'} · ${p.dimensions}`,
        keywords: `${p.name} ${p.category} ${p.description} ${p.location} ${p.primaryMedium}`,
        icon: Layers,
        badge: activeProject?.id === p.id ? 'Active' : undefined,
        onSelect: () => onSelectProjectAndTab(p.id, 'overview'),
      });

      for (const idea of p.ideas || []) {
        entries.push({
          id: `idea-${p.id}-${idea.id}`,
          group: 'Ideas & Visuals',
          title: idea.title,
          subtitle: `${p.name} · ${idea.description}`,
          keywords: `${idea.title} ${idea.description} ${(idea.tags || []).join(' ')} ${p.name}`,
          icon: Lightbulb,
          badge: idea.imageUrl ? 'Photo' : 'Idea',
          onSelect: () => onSelectProjectAndTab(p.id, 'ideas'),
        });
      }

      for (const doc of p.researchDocs || []) {
        entries.push({
          id: `res-${p.id}-${doc.id}`,
          group: 'Research & Guides',
          title: doc.title,
          subtitle: `${p.name} · ${doc.url || 'Pasted reference'}`,
          keywords: `${doc.title} ${doc.overview} ${doc.url} ${(doc.tags || []).join(' ')} ${p.name}`,
          icon: BookOpen,
          badge: doc.engineUsed === 'ollama' ? 'Ollama' : 'Guide',
          onSelect: () => onSelectProjectAndTab(p.id, 'research'),
        });
      }

      for (const comp of p.components || p.plants || []) {
        entries.push({
          id: `comp-${p.id}-${comp.id}`,
          group: 'Components & Materials',
          title: comp.name,
          subtitle: `${p.name} · ${comp.type} · ${comp.primaryWindowOrPhase}`,
          keywords: `${comp.name} ${comp.type} ${comp.specifications} ${comp.notes} ${p.name}`,
          icon: Wrench,
          badge: comp.isReadyOrInstalled ? 'Ready' : undefined,
          onSelect: () => onSelectProjectAndTab(p.id, 'tables'),
        });
      }

      for (const mat of p.materials || []) {
        entries.push({
          id: `mat-${p.id}-${mat.id}`,
          group: 'Components & Materials',
          title: mat.item,
          subtitle: `${p.name} · ${mat.category} · ${mat.quantity}${mat.supplierOrSource ? ` · ${mat.supplierOrSource}` : ''}`,
          keywords: `${mat.item} ${mat.category} ${mat.supplierOrSource || ''} ${p.name}`,
          icon: Package,
          badge: mat.purchased ? 'Bought' : 'Needed',
          onSelect: () => onSelectProjectAndTab(p.id, 'tables'),
        });
      }

      for (const task of p.maintenanceTasks || []) {
        const status = getTaskStatus(task);
        entries.push({
          id: `task-${p.id}-${task.id}`,
          group: 'Tasks & Schedule',
          title: task.title,
          subtitle: `${p.name} · ${task.season} · ${task.targetMonth || task.frequency}`,
          keywords: `${task.title} ${task.season} ${task.instructions} ${task.targetMonth || ''} ${p.name}`,
          icon: CheckSquare,
          badge: status === 'completed' ? 'Done' : status === 'in_progress' ? 'Active' : task.priority,
          onSelect: () => onSelectProjectAndTab(p.id, 'maintenance'),
        });
      }

      for (const item of p.timeline?.items || []) {
        entries.push({
          id: `gantt-${p.id}-${item.id}`,
          group: 'Tasks & Schedule',
          title: item.title,
          subtitle: `${p.name} · ${item.kind} · ${item.startDate}`,
          keywords: `${item.title} ${item.kind} ${item.notes || ''} ${p.name}`,
          icon: GanttChartSquare,
          badge: item.kind,
          onSelect: () => onSelectProjectAndTab(p.id, 'gantt'),
        });
      }

      for (const risk of p.risks || []) {
        entries.push({
          id: `risk-${p.id}-${risk.id}`,
          group: 'Risks & Expenses',
          title: risk.title,
          subtitle: `${p.name} · ${risk.severity} risk · ${risk.status}`,
          keywords: `${risk.title} ${risk.description || ''} ${risk.mitigation || ''} ${risk.category || ''} ${p.name}`,
          icon: ShieldAlert,
          badge: risk.severity,
          onSelect: () => onSelectProjectAndTab(p.id, 'risks'),
        });
      }

      if (isBudgetEnabled(p)) {
        for (const exp of p.expenses || []) {
          entries.push({
            id: `exp-${p.id}-${exp.id}`,
            group: 'Risks & Expenses',
            title: exp.title,
            subtitle: `${p.name} · ${exp.date} · ${exp.vendor || exp.category}`,
            keywords: `${exp.title} ${exp.vendor || ''} ${exp.receiptRef || ''} ${exp.category} ${p.name}`,
            icon: Wallet,
            badge: `${exp.currency} ${exp.amount}`,
            onSelect: () => onSelectProjectAndTab(p.id, 'budget'),
          });
        }
      }
    }

    return entries;
  }, [
    projects,
    activeProject,
    canUndo,
    canRedo,
    theme,
    onSelectProjectAndTab,
    onOpenNewProject,
    onDuplicateActive,
    onOpenRefine,
    onExportIcs,
    onOpenExportModal,
    onOpenPortfolio,
    onOpenSQLModal,
    onOpenSettings,
    onToggleTheme,
    onUndo,
    onRedo,
    onOpenAgenda,
    onOpenShoppingList,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show actions + projects + up to 6 active items by default
      const actions = allEntries.filter((e) => e.group === 'Actions');
      const projs = allEntries.filter((e) => e.group === 'Projects');
      return [...actions, ...projs].slice(0, 24);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = allEntries
      .map((entry) => {
        const hay = `${entry.title} ${entry.subtitle} ${entry.keywords}`.toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return null;
        let score = 0;
        const titleLower = entry.title.toLowerCase();
        if (titleLower === q) score += 100;
        else if (titleLower.startsWith(q)) score += 60;
        else if (titleLower.includes(q)) score += 35;
        if (entry.group === 'Projects') score += 20;
        if (entry.group === 'Actions') score += 15;
        return { entry, score };
      })
      .filter((x): x is { entry: SearchEntry; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map((x) => x.entry);
    return scored;
  }, [allEntries, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      const target = filtered[selectedIndex];
      onClose();
      target.onSelect();
    }
  };

  let lastGroup = '';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] px-3 sm:px-4 bg-stone-950/50 dark:bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Cross-project search and command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-2xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl overflow-hidden text-stone-900 dark:text-stone-100">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-900">
          <Search className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects, materials, tasks, risks, expenses, or actions…"
            aria-label="Search across all projects and commands"
            className="flex-1 bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-paper-200 dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-600 dark:text-stone-400">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div role="listbox" aria-label="Search results" className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-stone-500 dark:text-stone-400">
              No matching projects, items, or commands found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((entry, idx) => {
              const Icon = entry.icon;
              const isSelected = idx === selectedIndex;
              const showGroup = entry.group !== lastGroup;
              lastGroup = entry.group;
              return (
                <React.Fragment key={entry.id}>
                  {showGroup && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      {entry.group}
                    </div>
                  )}
                  <button
                    ref={(el) => { itemRefs.current[idx] = el; }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => {
                      onClose();
                      entry.onSelect();
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 ring-1 ring-emerald-300 dark:ring-emerald-700/70'
                        : 'hover:bg-paper-200/60 dark:hover:bg-stone-800/70 text-stone-800 dark:text-stone-200'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                      isSelected
                        ? 'bg-emerald-100 dark:bg-emerald-900/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-stone-800 border-paper-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold truncate">{entry.title}</span>
                        {entry.badge && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-paper-200/90 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 shrink-0">
                            {entry.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                        {entry.subtitle}
                      </p>
                    </div>
                    <ArrowRight className={`w-3.5 h-3.5 shrink-0 transition-opacity ${isSelected ? 'opacity-80 text-emerald-700 dark:text-emerald-400' : 'opacity-0'}`} />
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 border-t border-paper-300 dark:border-stone-800 bg-paper-100/80 dark:bg-stone-850/60 flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1 rounded bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 font-mono">↑↓</kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1 rounded bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 font-mono inline-flex items-center">
                <CornerDownLeft className="w-2.5 h-2.5" />
              </kbd>
              Select
            </span>
          </div>
          <span>{projects.length} project{projects.length === 1 ? '' : 's'} indexed</span>
        </div>
      </div>
    </div>
  );
};
