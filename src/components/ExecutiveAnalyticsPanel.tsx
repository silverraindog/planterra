import React, { useMemo } from 'react';
import {
  TrendingUp,
  DollarSign,
  Calendar,
  ShieldAlert,
  BarChart3,
  Download,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Briefcase,
} from 'lucide-react';
import { Project, isBudgetEnabled, normalizeBudgetConfig } from '../types/project';
import { formatMoney } from '../services/currencyService';
import { ResolvedRegion } from '../services/regionService';
import { ToastTone } from './FeedbackUI';

interface ExecutiveAnalyticsPanelProps {
  project: Project;
  allProjects?: Project[];
  resolvedRegion: ResolvedRegion;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

export const ExecutiveAnalyticsPanel: React.FC<ExecutiveAnalyticsPanelProps> = ({
  project,
  allProjects = [],
  resolvedRegion,
  onNotify,
}) => {
  const budgetCfg = normalizeBudgetConfig(project.budgetConfig);
  const trackCosts = isBudgetEnabled(project);

  const totalEstimate = useMemo(
    () => project.materials.reduce((sum, m) => sum + (m.estimatedCost || 0), 0),
    [project.materials]
  );

  const totalSpent = useMemo(
    () => (project.expenses || []).reduce((sum, e) => sum + (e.amount || 0), 0),
    [project.expenses]
  );

  const variance = totalEstimate - totalSpent;
  const burnPct = totalEstimate > 0 ? Math.min(200, Math.round((totalSpent / totalEstimate) * 100)) : 0;

  const timelineItems = project.timeline?.items || [];
  const completedMilestones = timelineItems.filter((i) => i.progress >= 100).length;
  const totalMilestones = timelineItems.length;
  const progressPct = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;

  const openRisks = (project.risks || []).filter((r) => r.status !== 'Resolved');
  const criticalRisks = openRisks.filter((r) => r.severity === 'Critical' || r.severity === 'High');

  const forecastCompletionDate = useMemo(() => {
    if (timelineItems.length === 0) return 'Not scheduled';
    const dates = timelineItems.map((i) => i.endDate).filter(Boolean).sort();
    return dates[dates.length - 1] || 'TBD';
  }, [timelineItems]);

  const handleExportExecutiveReport = () => {
    const report = [
      `# Executive Analytics Report: ${project.name}`,
      `Generated: ${new Date().toISOString().slice(0, 10)}`,
      ``,
      `## Key Metrics`,
      `- Overall Progress: ${progressPct}% (${completedMilestones}/${totalMilestones} phases & milestones complete)`,
      `- Estimated Budget: ${formatMoney(totalEstimate, budgetCfg.baseCurrency)}`,
      `- Actual Expenses: ${formatMoney(totalSpent, budgetCfg.baseCurrency)}`,
      `- Variance / Buffer: ${formatMoney(variance, budgetCfg.baseCurrency)} (${burnPct}% burn rate)`,
      `- Target Completion Forecast: ${forecastCompletionDate}`,
      `- Active Risks: ${openRisks.length} open (${criticalRisks.length} high/critical)`,
      ``,
      `## Portfolio Context`,
      `Total projects in portfolio: ${allProjects.length}`,
    ].join('\n');

    navigator.clipboard.writeText(report);
    onNotify?.('Copied executive summary markdown to clipboard.', 'success', 'Report Exported');
  };

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Executive Forecasting & Cash Flow Analytics
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            Predictive completion velocity, burn rate variance, and portfolio risk telemetry for <span className="font-semibold text-stone-900 dark:text-stone-200">{project.name}</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportExecutiveReport}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Executive Report</span>
        </button>
      </div>

      {/* Grid of 4 Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 text-xs font-medium">
            <span>Schedule Velocity</span>
            <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-stone-900 dark:text-stone-100">
            {progressPct}%
          </div>
          <p className="text-[11px] text-stone-600 dark:text-stone-400">
            Forecast end: <span className="font-semibold text-stone-800 dark:text-stone-200">{forecastCompletionDate}</span>
          </p>
        </div>

        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 text-xs font-medium">
            <span>Total Burn Rate</span>
            <DollarSign className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-stone-900 dark:text-stone-100">
            {burnPct}%
          </div>
          <p className="text-[11px] text-stone-600 dark:text-stone-400">
            Spent: <span className="font-semibold text-stone-800 dark:text-stone-200">{formatMoney(totalSpent, budgetCfg.baseCurrency)}</span>
          </p>
        </div>

        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 text-xs font-medium">
            <span>Budget Variance</span>
            <BarChart3 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className={`text-2xl font-bold font-mono ${variance >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
            {formatMoney(variance, budgetCfg.baseCurrency)}
          </div>
          <p className="text-[11px] text-stone-600 dark:text-stone-400">
            {variance >= 0 ? 'Under estimate buffer' : 'Over estimated budget'}
          </p>
        </div>

        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 text-xs font-medium">
            <span>Risk Index</span>
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-stone-900 dark:text-stone-100">
            {openRisks.length} active
          </div>
          <p className="text-[11px] text-stone-600 dark:text-stone-400">
            {criticalRisks.length} critical / high severity
          </p>
        </div>
      </div>

      {/* Deep Dive Cash Flow & Risk Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Project Milestone Velocity & Forecast
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-600 dark:text-stone-400">Completed Phases</span>
              <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">{completedMilestones} of {totalMilestones}</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-paper-200 dark:bg-stone-800 overflow-hidden">
              <div className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed pt-2">
              Based on active Gantt dependency chains and task completion rates, this project is maintaining a steady cadence with {openRisks.length} tracked risk items.
            </p>
          </div>
        </div>

        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            Portfolio Health Summary ({allProjects.length} projects)
          </h3>
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {allProjects.map((p) => {
              const pEst = (p.materials || []).reduce((s, m) => s + (m.estimatedCost || 0), 0);
              const pSpent = (p.expenses || []).reduce((s, e) => s + (e.amount || 0), 0);
              const pActive = p.id === project.id;
              return (
                <div key={p.id} className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${pActive ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800' : 'bg-white dark:bg-stone-900 border-paper-300 dark:border-stone-800'}`}>
                  <div className="min-w-0">
                    <span className="font-bold text-stone-900 dark:text-stone-100 block truncate">{p.name}</span>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400">{p.category}</span>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <span className="font-bold text-stone-800 dark:text-stone-200">{formatMoney(pSpent, p.budgetConfig?.baseCurrency || 'USD')}</span>
                    <span className="text-stone-500 dark:text-stone-400 block text-[10px]">Est: {formatMoney(pEst, p.budgetConfig?.baseCurrency || 'USD')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
