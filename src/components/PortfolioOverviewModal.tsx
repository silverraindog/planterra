import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Briefcase,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Plus,
  ShieldAlert,
  BookOpen,
  Lightbulb,
} from 'lucide-react';
import {
  Project,
  CurrencyCode,
  ExchangeRateSnapshot,
  computeBudgetSummaryAndAlerts,
  getTaskStatus,
  isBudgetEnabled,
} from '../types/project';
import {
  fetchExchangeRates,
  formatMoney,
  getCachedExchangeRates,
  isSnapshotFresh,
  resolveConversionRate,
} from '../services/currencyService';
import { ResolvedRegion } from '../services/regionService';

interface PortfolioOverviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  activeProjectId: string | null;
  resolvedRegion: ResolvedRegion;
  onSelectProject: (id: string) => void;
  onSelectProjectTab?: (id: string, tab: 'research' | 'ideas' | 'tables' | 'maintenance') => void;
  onOpenNewProjectModal: () => void;
  globalSkillsCount?: number;
  profilesCount?: number;
}

export const PortfolioOverviewModal: React.FC<PortfolioOverviewModalProps> = ({
  isOpen,
  onClose,
  projects,
  activeProjectId,
  resolvedRegion,
  onSelectProject,
  onSelectProjectTab,
  onOpenNewProjectModal,
  globalSkillsCount = 0,
  profilesCount = 0,
}) => {
  const targetCurrency: CurrencyCode = resolvedRegion.currency;
  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRateSnapshot | null>(() =>
    getCachedExchangeRates(targetCurrency)
  );

  useEffect(() => {
    if (!isOpen) return;
    const cached = getCachedExchangeRates(targetCurrency);
    if (cached) setFxSnapshot(cached);
    if (!isSnapshotFresh(cached)) {
      fetchExchangeRates(targetCurrency)
        .then(setFxSnapshot)
        .catch(() => {
          // Non-fatal: fallback gracefully to project base currency if FX unreachable
        });
    }
  }, [isOpen, targetCurrency]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const rows = useMemo(() => {
    return projects.map((project) => {
      const budget = computeBudgetSummaryAndAlerts(
        project.materials || [],
        project.expenses || [],
        project.budgetConfig
      );
      const baseCurrency = budget.config.baseCurrency;
      const rateInfo = resolveConversionRate(
        baseCurrency,
        targetCurrency,
        baseCurrency,
        fxSnapshot,
        budget.config.customRates
      );
      const displayCurrency: CurrencyCode = rateInfo ? targetCurrency : baseCurrency;
      const rate = rateInfo ? rateInfo.rate : 1;

      const components = project.components || project.plants || [];
      const readyComponents = components.filter((c) => c.isReadyOrInstalled).length;
      const componentPct = components.length > 0 ? Math.round((readyComponents / components.length) * 100) : 0;

      const materials = project.materials || [];
      const acquiredMaterials = materials.filter((m) => m.purchased).length;
      const materialPct = materials.length > 0 ? Math.round((acquiredMaterials / materials.length) * 100) : 0;

      const tasks = project.maintenanceTasks || [];
      const completedTasks = tasks.filter((t) => getTaskStatus(t) === 'completed').length;
      const taskPct = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

      const risks = project.risks || [];
      const openRisks = risks.filter((r) => r.status !== 'Resolved').length;
      const criticalHighRisks = risks.filter(
        (r) => r.status !== 'Resolved' && (r.severity === 'High' || r.severity === 'Critical')
      ).length;

      const budgetEnabled = isBudgetEnabled(project);
      const hasExpenses = budgetEnabled && (project.expenses || []).length > 0;
      const budgetAlerts = budgetEnabled
        ? budget.activeAlerts.filter((a) => a.severity === 'critical' || a.severity === 'warning').length
        : 0;

      const timelineItems = project.timeline?.items || [];
      const timelineAvgProgress =
        timelineItems.length > 0
          ? Math.round(timelineItems.reduce((sum, item) => sum + (item.progress || 0), 0) / timelineItems.length)
          : 0;

      return {
        project,
        budgetEnabled,
        baseCurrency,
        displayCurrency,
        convertedToTarget: Boolean(rateInfo),
        plannedBase: budgetEnabled ? budget.effectiveBudgetBase : 0,
        actualBase: budgetEnabled ? budget.totalActualBase : 0,
        plannedDisplay: budgetEnabled ? budget.effectiveBudgetBase * rate : 0,
        actualDisplay: budgetEnabled ? budget.totalActualBase * rate : 0,
        plannedInTarget: budgetEnabled && rateInfo ? budget.effectiveBudgetBase * rateInfo.rate : null,
        actualInTarget: budgetEnabled && rateInfo ? budget.totalActualBase * rateInfo.rate : null,
        spentPct: budgetEnabled ? budget.spentPct : 0,
        hasExpenses,
        readyComponents,
        totalComponents: components.length,
        componentPct,
        acquiredMaterials,
        totalMaterials: materials.length,
        materialPct,
        completedTasks,
        totalTasks: tasks.length,
        taskPct,
        timelineAvgProgress,
        openRisks,
        criticalHighRisks,
        budgetAlerts,
        skillsCount: (project.researchDocs || []).length,
        ideasCount: (project.ideas || []).length,
      };
    });
  }, [projects, fxSnapshot, targetCurrency]);

  const totals = useMemo(() => {
    const budgetedRows = rows.filter((r) => r.budgetEnabled);
    const convertibleCount = budgetedRows.filter((r) => r.convertedToTarget).length;
    const totalPlanned = budgetedRows.reduce((sum, r) => sum + (r.plannedInTarget ?? 0), 0);
    const totalActual = budgetedRows.reduce((sum, r) => sum + (r.actualInTarget ?? 0), 0);
    const totalMaterials = rows.reduce((sum, r) => sum + r.totalMaterials, 0);
    const acquiredMaterials = rows.reduce((sum, r) => sum + r.acquiredMaterials, 0);
    const totalTasks = rows.reduce((sum, r) => sum + r.totalTasks, 0);
    const completedTasks = rows.reduce((sum, r) => sum + r.completedTasks, 0);
    const totalHighRisks = rows.reduce((sum, r) => sum + r.criticalHighRisks, 0);
    const totalOpenRisks = rows.reduce((sum, r) => sum + r.openRisks, 0);
    const totalSkills = rows.reduce((sum, r) => sum + r.skillsCount, 0);
    const totalIdeas = rows.reduce((sum, r) => sum + r.ideasCount, 0);
    return {
      budgetedCount: budgetedRows.length,
      convertibleCount,
      allConverted: convertibleCount === budgetedRows.length,
      totalPlanned,
      totalActual,
      materialPct: totalMaterials > 0 ? Math.round((acquiredMaterials / totalMaterials) * 100) : 0,
      taskPct: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      totalHighRisks,
      totalOpenRisks,
      totalSkills,
      totalIdeas,
    };
  }, [rows]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30 shrink-0">
              <Briefcase className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="portfolio-modal-title" className="text-base font-bold text-stone-900 dark:text-stone-100">
                Cross-Project Portfolio Overview
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Compare budgets, spend, completion progress, and active risks across all {projects.length} saved project{projects.length === 1 ? '' : 's'} ({targetCurrency})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewProjectModal();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Project</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close portfolio overview"
              className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Aggregate Portfolio KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-paper-100/80 dark:bg-stone-850 border border-paper-300 dark:border-stone-800">
              <span className="text-[11px] text-stone-500 dark:text-stone-400 block">Combined Planned Budget</span>
              <span className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-1 block">
                {totals.budgetedCount === 0
                  ? 'No costing'
                  : totals.convertibleCount > 0
                    ? formatMoney(totals.totalPlanned, targetCurrency, { whole: true, locale: resolvedRegion.locale })
                    : '—'}
              </span>
              {!totals.allConverted && totals.budgetedCount > 0 && (
                <span className="text-[10px] text-amber-700 dark:text-amber-400">
                  {totals.convertibleCount}/{totals.budgetedCount} converted to {targetCurrency}
                </span>
              )}
            </div>
            <div className="p-4 rounded-xl bg-paper-100/80 dark:bg-stone-850 border border-paper-300 dark:border-stone-800">
              <span className="text-[11px] text-stone-500 dark:text-stone-400 block">Combined Recorded Spend</span>
              <span className="text-xl font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1 block">
                {totals.budgetedCount === 0
                  ? 'No costing'
                  : totals.convertibleCount > 0
                    ? formatMoney(totals.totalActual, targetCurrency, { whole: true, locale: resolvedRegion.locale })
                    : '—'}
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                {totals.budgetedCount === 0
                  ? 'Optional cost tracking off'
                  : totals.totalPlanned > 0
                    ? `${Math.round((totals.totalActual / totals.totalPlanned) * 100)}% of planned`
                    : 'No budget set'}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-paper-100/80 dark:bg-stone-850 border border-paper-300 dark:border-stone-800">
              <span className="text-[11px] text-stone-500 dark:text-stone-400 block">Overall Materials / Tasks</span>
              <span className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-1 block">
                {totals.materialPct}% <span className="text-sm font-normal text-stone-400">/</span> {totals.taskPct}%
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400">
                Acquired materials · Completed tasks
              </span>
            </div>
            <div className="p-4 rounded-xl bg-paper-100/80 dark:bg-stone-850 border border-paper-300 dark:border-stone-800">
              <span className="text-[11px] text-stone-500 dark:text-stone-400 block">Open Risks / Knowledge</span>
              <span className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-1 flex items-center gap-2">
                <span>{totals.totalOpenRisks}</span>
                {totals.totalHighRisks > 0 && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                    {totals.totalHighRisks} high/crit
                  </span>
                )}
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400 block mt-0.5">
                {totals.totalSkills} skills ({globalSkillsCount} global) · {totals.totalIdeas} ideas{profilesCount > 0 ? ` · ${profilesCount} profiles` : ''}
              </span>
            </div>
          </div>

          {/* Per-Project Comparison Cards */}
          {rows.length === 0 ? (
            <div className="py-12 text-center bg-paper-100/50 dark:bg-stone-850/40 rounded-2xl border border-dashed border-paper-300 dark:border-stone-700 space-y-2">
              <p className="text-sm font-semibold text-stone-700 dark:text-stone-300">No projects in portfolio yet</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewProjectModal();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Project</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rows.map((r) => {
                const isActive = r.project.id === activeProjectId;
                const locale = r.displayCurrency === resolvedRegion.currency ? resolvedRegion.locale : undefined;
                const spendBarPct = Math.min(100, Math.max(0, Math.round(r.spentPct)));
                const isOverBudget = r.spentPct > 100.5;
                return (
                  <button
                    key={r.project.id}
                    type="button"
                    onClick={() => {
                      onSelectProject(r.project.id);
                      onClose();
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all space-y-3 group ${
                      isActive
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-700 shadow-xs'
                        : 'bg-white dark:bg-stone-850/80 border-paper-300 dark:border-stone-800 hover:border-emerald-500/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                            {r.project.category}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              Active
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 mt-1.5 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors truncate">
                          {r.project.name}
                        </h3>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                          {r.project.location} · {r.project.dimensions}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                    </div>

                    {/* Budget vs Spend */}
                    {r.budgetEnabled ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-stone-600 dark:text-stone-400">
                            {r.hasExpenses ? 'Actual Spend / Budget' : 'Planned Budget (no expenses yet)'}
                          </span>
                          <span className={`font-mono font-bold tabular-nums ${isOverBudget ? 'text-rose-700 dark:text-rose-400' : 'text-stone-900 dark:text-stone-100'}`}>
                            {formatMoney(r.actualDisplay, r.displayCurrency, { whole: true, locale })} /{' '}
                            {formatMoney(r.plannedDisplay, r.displayCurrency, { whole: true, locale })}
                          </span>
                        </div>
                        <div
                          className="h-2 rounded-full bg-paper-200 dark:bg-stone-800 overflow-hidden"
                          role="progressbar"
                          aria-label={`${r.project.name} budget spend`}
                          aria-valuenow={Math.round(spendBarPct)}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className={`h-full rounded-full pt-progress-fill ${
                              isOverBudget ? 'bg-rose-500' : r.spentPct >= 85 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${spendBarPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] py-1 px-2.5 rounded-lg bg-paper-100/80 dark:bg-stone-800/70 text-stone-600 dark:text-stone-400">
                        <span>Cost Tracking</span>
                        <span className="font-medium">No costing (BOM &amp; schedule only)</span>
                      </div>
                    )}

                    {/* Progress Bars */}
                    <div className="grid grid-cols-3 gap-2.5 pt-1">
                      {[
                        { label: 'Components', pct: r.componentPct, sub: `${r.readyComponents}/${r.totalComponents}`, color: 'bg-teal-500', delayClass: 'pt-delay-1' },
                        { label: 'Materials', pct: r.materialPct, sub: `${r.acquiredMaterials}/${r.totalMaterials}`, color: 'bg-sky-500', delayClass: 'pt-delay-2' },
                        { label: 'Tasks', pct: r.taskPct, sub: `${r.completedTasks}/${r.totalTasks}`, color: 'bg-emerald-500', delayClass: 'pt-delay-3' },
                      ].map((bar) => (
                        <div key={bar.label} className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-stone-500 dark:text-stone-400">{bar.label}</span>
                            <span className="font-mono font-semibold text-stone-800 dark:text-stone-200">{bar.pct}%</span>
                          </div>
                          <div
                            className="h-1.5 rounded-full bg-paper-200 dark:bg-stone-800 overflow-hidden"
                            role="progressbar"
                            aria-label={`${r.project.name} ${bar.label} progress`}
                            aria-valuenow={bar.pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className={`h-full rounded-full pt-progress-fill ${bar.delayClass} ${bar.pct >= 100 ? 'pt-progress-fill-complete' : ''} ${bar.color}`}
                              style={{ width: `${bar.pct}%` }}
                            />
                          </div>
                          <span className="block text-[9px] font-mono text-stone-400 dark:text-stone-500">{bar.sub}</span>
                        </div>
                      ))}
                    </div>

                    {/* Alerts Footer */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-paper-200 dark:border-stone-800 text-[10px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        {r.budgetAlerts > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                            <AlertTriangle className="w-3 h-3" />
                            {r.budgetAlerts} budget alert{r.budgetAlerts === 1 ? '' : 's'}
                          </span>
                        )}
                        {r.openRisks > 0 && (
                          <span className={`inline-flex items-center gap-1 font-semibold ${r.criticalHighRisks > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-stone-600 dark:text-stone-400'}`}>
                            <ShieldAlert className="w-3 h-3" />
                            {r.openRisks} open risk{r.openRisks === 1 ? '' : 's'}
                          </span>
                        )}
                        {r.budgetAlerts === 0 && r.openRisks === 0 && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">On track</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        {(r.skillsCount > 0 || onSelectProjectTab) && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelectProjectTab) {
                                onSelectProjectTab(r.project.id, 'research');
                                onClose();
                              }
                            }}
                            onKeyDown={(e) => {
                              if ((e.key === 'Enter' || e.key === ' ') && onSelectProjectTab) {
                                e.preventDefault();
                                e.stopPropagation();
                                onSelectProjectTab(r.project.id, 'research');
                                onClose();
                              }
                            }}
                            className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 font-medium"
                          >
                            <BookOpen className="w-3 h-3" />
                            {r.skillsCount} skills
                          </span>
                        )}
                        {r.ideasCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-stone-500 dark:text-stone-400">
                            <Lightbulb className="w-3 h-3" />
                            {r.ideasCount}
                          </span>
                        )}
                        <span className="font-mono text-stone-500 dark:text-stone-400">
                          Timeline {r.timelineAvgProgress}%
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
