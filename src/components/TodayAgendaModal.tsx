import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Wrench,
  ArrowUpRight,
  X,
  Clock,
  CheckSquare,
  Layers,
} from 'lucide-react';
import { Project } from '../types/project';
import { AgendaItem, buildCrossProjectAgenda } from '../services/plannerToolsService';
import { JumpTab } from './CommandPaletteModal';

interface TodayAgendaModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  activeProjectId: string | null;
  onJumpToProjectTab: (projectId: string, tab: JumpTab) => void;
  onCompleteAgendaItem: (item: AgendaItem) => void;
}

type AgendaFilterTab = 'all' | 'overdue' | 'today' | 'week' | 'steps';

export const TodayAgendaModal: React.FC<TodayAgendaModalProps> = ({
  isOpen,
  onClose,
  projects,
  activeProjectId,
  onJumpToProjectTab,
  onCompleteAgendaItem,
}) => {
  const [filterTab, setFilterTab] = useState<AgendaFilterTab>('all');
  const [activeOnly, setActiveOnly] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const scopedProjects = useMemo(
    () => (activeOnly && activeProjectId ? projects.filter((p) => p.id === activeProjectId) : projects),
    [projects, activeOnly, activeProjectId]
  );

  const agenda = useMemo(() => buildCrossProjectAgenda(scopedProjects), [scopedProjects]);

  if (!isOpen) return null;

  const sections: Array<{
    key: string;
    title: string;
    tone: 'rose' | 'emerald' | 'sky' | 'amber';
    items: AgendaItem[];
  }> = [];

  if (filterTab === 'all' || filterTab === 'overdue') {
    if (agenda.overdue.length > 0 || filterTab === 'overdue') {
      sections.push({
        key: 'overdue',
        title: `Overdue (${agenda.overdue.length})`,
        tone: 'rose',
        items: agenda.overdue,
      });
    }
  }
  if (filterTab === 'all' || filterTab === 'today') {
    if (agenda.today.length > 0 || filterTab === 'today') {
      sections.push({
        key: 'today',
        title: `Due Today & Active (${agenda.today.length})`,
        tone: 'emerald',
        items: agenda.today,
      });
    }
  }
  if (filterTab === 'all' || filterTab === 'week') {
    if (agenda.thisWeek.length > 0 || filterTab === 'week') {
      sections.push({
        key: 'week',
        title: `Next 7 Days (${agenda.thisWeek.length})`,
        tone: 'sky',
        items: agenda.thisWeek,
      });
    }
  }
  if (filterTab === 'all' || filterTab === 'steps') {
    if (agenda.nextSteps.length > 0 || filterTab === 'steps') {
      sections.push({
        key: 'steps',
        title: `Next Implementation Guide Steps (${agenda.nextSteps.length})`,
        tone: 'amber',
        items: agenda.nextSteps,
      });
    }
  }

  const kindIcon = (kind: AgendaItem['kind']) => {
    switch (kind) {
      case 'risk':
        return AlertTriangle;
      case 'milestone':
        return Flag;
      case 'guide':
        return Wrench;
      default:
        return CheckSquare;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="today-agenda-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-6 flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between gap-3 bg-paper-100/80 dark:bg-stone-850/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30 shrink-0">
              <CalendarClock className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="today-agenda-title" className="text-base font-bold text-stone-900 dark:text-stone-100">
                  Today &amp; This Week Agenda
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                  {agenda.todayIso} → {agenda.endOfWeekIso}
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
                Unified action queue across {scopedProjects.length} project{scopedProjects.length === 1 ? '' : 's'} · Milestones, maintenance tasks, urgent risks, and next guide steps
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Today & This Week agenda"
            className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Strip & Filters */}
        <div className="px-6 py-3 border-b border-paper-200 dark:border-stone-800 bg-paper-50 dark:bg-stone-900 flex flex-wrap items-center justify-between gap-2.5 shrink-0 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Agenda timeframe filter">
            {[
              { id: 'all', label: `All (${agenda.overdue.length + agenda.today.length + agenda.thisWeek.length + agenda.nextSteps.length})` },
              { id: 'overdue', label: `Overdue (${agenda.overdue.length})` },
              { id: 'today', label: `Today (${agenda.today.length})` },
              { id: 'week', label: `This Week (${agenda.thisWeek.length})` },
              { id: 'steps', label: `Next Steps (${agenda.nextSteps.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filterTab === tab.id}
                onClick={() => setFilterTab(tab.id as AgendaFilterTab)}
                className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                  filterTab === tab.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/70 dark:hover:bg-stone-750'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeProjectId && projects.length > 1 && (
            <label className="inline-flex items-center gap-2 text-[11px] text-stone-600 dark:text-stone-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="accent-emerald-600 rounded"
              />
              <span>Active project only</span>
            </label>
          )}
        </div>

        {/* Agenda Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {sections.every((s) => s.items.length === 0) ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto opacity-80" />
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Nothing urgent due in this view
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                All overdue, today, and 7-day items are clear across the selected projects.
              </p>
            </div>
          ) : (
            sections.map((section) => {
              if (section.items.length === 0) return null;
              const headerDot =
                section.tone === 'rose'
                  ? 'bg-rose-500'
                  : section.tone === 'emerald'
                    ? 'bg-emerald-500'
                    : section.tone === 'amber'
                      ? 'bg-amber-500'
                      : 'bg-sky-500';
              const badgeCls =
                section.tone === 'rose'
                  ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  : section.tone === 'emerald'
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : section.tone === 'amber'
                      ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-sky-50 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800';

              return (
                <section key={section.key} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${headerDot}`} />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                      {section.title}
                    </h3>
                  </div>

                  <div className="space-y-2">
                    {section.items.map((item) => {
                      const Icon = kindIcon(item.kind);
                      return (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-xl bg-white dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-emerald-400/60 dark:hover:border-emerald-700/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-paper-100 dark:bg-stone-800 border border-paper-300 dark:border-stone-700 flex items-center justify-center text-stone-700 dark:text-stone-300 shrink-0 mt-0.5">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100">
                                  {item.title}
                                </span>
                                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${badgeCls}`}>
                                  {item.badge}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 flex-wrap text-[11px] text-stone-600 dark:text-stone-400">
                                <span className="inline-flex items-center gap-1 font-medium text-stone-800 dark:text-stone-300">
                                  <Layers className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  {item.projectName}
                                </span>
                                <span>·</span>
                                <span>{item.subtitle}</span>
                                {item.dueDate && (
                                  <>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-1 font-mono">
                                      <Clock className="w-3 h-3" />
                                      {item.dueDate}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => onCompleteAgendaItem(item)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold transition-colors pt-check-btn"
                              title="Mark done and save to SQLite"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{item.kind === 'risk' ? 'Resolve' : 'Done'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onJumpToProjectTab(item.projectId, item.targetTab);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-xs font-medium transition-colors"
                              title={`Open ${item.projectName}`}
                            >
                              <span>Open</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
