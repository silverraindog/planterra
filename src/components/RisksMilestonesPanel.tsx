import React, { useMemo, useState } from 'react';
import {
  Project,
  ProjectRisk,
  RiskSeverity,
  RiskStatus,
  GanttItem,
} from '../types/project';
import {
  ShieldAlert,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Link2,
  X,
  Calendar,
  Flag,
  Filter,
} from 'lucide-react';
import { ConfirmDialogOptions, ToastTone } from './FeedbackUI';

interface RisksMilestonesPanelProps {
  project: Project;
  onUpdateProject: (updated: Project) => void;
  onNotify: (message: string, tone?: ToastTone, title?: string) => void;
  onConfirm: (options: ConfirmDialogOptions) => Promise<boolean>;
  onOpenGanttTab?: () => void;
}

const SEVERITY_ORDER: Record<RiskSeverity, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

const SEVERITY_STYLES: Record<RiskSeverity, string> = {
  Critical: 'bg-rose-50 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  High: 'bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  Medium: 'bg-sky-50 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  Low: 'bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-paper-300 dark:border-stone-700',
};

const STATUS_STYLES: Record<RiskStatus, string> = {
  Open: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/80',
  Mitigating: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80',
  Resolved: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80',
};

const NEXT_STATUS: Record<RiskStatus, RiskStatus> = {
  Open: 'Mitigating',
  Mitigating: 'Resolved',
  Resolved: 'Open',
};

const EMPTY_FORM: Omit<ProjectRisk, 'id' | 'createdAt' | 'updatedAt'> = {
  title: '',
  description: '',
  severity: 'Medium',
  status: 'Open',
  category: 'Schedule',
  mitigation: '',
  owner: '',
  dueDate: '',
  linkedMilestoneId: '',
};

const RISK_CATEGORIES = [
  'Schedule',
  'Budget',
  'Structural',
  'Safety',
  'Supply Chain',
  'Weather',
  'Electrical',
  'Compliance',
  'Other',
];

export const RisksMilestonesPanel: React.FC<RisksMilestonesPanelProps> = ({
  project,
  onUpdateProject,
  onNotify,
  onConfirm,
  onOpenGanttTab,
}) => {
  const risks = project.risks || [];
  const timelineItems: GanttItem[] = project.timeline?.items || [];

  const milestoneMap = useMemo(() => {
    const map = new Map<string, GanttItem>();
    for (const item of timelineItems) {
      map.set(item.id, item);
    }
    return map;
  }, [timelineItems]);

  const [statusFilter, setStatusFilter] = useState<'all' | RiskStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | RiskSeverity>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRiskId, setEditingRiskId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const openRisksCount = risks.filter((r) => r.status === 'Open').length;
  const mitigatingCount = risks.filter((r) => r.status === 'Mitigating').length;
  const resolvedCount = risks.filter((r) => r.status === 'Resolved').length;
  const highCriticalActiveCount = risks.filter(
    (r) => r.status !== 'Resolved' && (r.severity === 'High' || r.severity === 'Critical')
  ).length;
  const linkedCount = risks.filter((r) => r.linkedMilestoneId && milestoneMap.has(r.linkedMilestoneId)).length;

  const filteredRisks = useMemo(() => {
    return risks
      .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
      .filter((r) => (severityFilter === 'all' ? true : r.severity === severityFilter))
      .slice()
      .sort((a, b) => {
        const aResolved = a.status === 'Resolved' ? 1 : 0;
        const bResolved = b.status === 'Resolved' ? 1 : 0;
        if (aResolved !== bResolved) return aResolved - bResolved;
        return SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
      });
  }, [risks, statusFilter, severityFilter]);

  const milestonesSummary = useMemo(() => {
    return timelineItems
      .slice()
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 8)
      .map((item) => ({
        item,
        activeRisks: risks.filter((r) => r.linkedMilestoneId === item.id && r.status !== 'Resolved').length,
        totalRisks: risks.filter((r) => r.linkedMilestoneId === item.id).length,
      }));
  }, [timelineItems, risks]);

  const openCreateModal = (presetMilestoneId?: string) => {
    setEditingRiskId(null);
    setForm({
      ...EMPTY_FORM,
      linkedMilestoneId: presetMilestoneId || '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (risk: ProjectRisk) => {
    setEditingRiskId(risk.id);
    setForm({
      title: risk.title,
      description: risk.description || '',
      severity: risk.severity,
      status: risk.status,
      category: risk.category || 'Schedule',
      mitigation: risk.mitigation || '',
      owner: risk.owner || '',
      dueDate: risk.dueDate || '',
      linkedMilestoneId: risk.linkedMilestoneId || '',
    });
    setIsModalOpen(true);
  };

  const handleSaveRisk = (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) return;

    const now = new Date().toISOString();
    let updatedRisks: ProjectRisk[];

    if (editingRiskId) {
      updatedRisks = risks.map((r) =>
        r.id === editingRiskId
          ? {
              ...r,
              title,
              description: form.description?.trim() || undefined,
              severity: form.severity,
              status: form.status,
              category: form.category?.trim() || undefined,
              mitigation: form.mitigation?.trim() || undefined,
              owner: form.owner?.trim() || undefined,
              dueDate: form.dueDate || undefined,
              linkedMilestoneId: form.linkedMilestoneId || undefined,
              updatedAt: now,
            }
          : r
      );
      onNotify(`Updated risk "${title}".`, 'success');
    } else {
      const created: ProjectRisk = {
        id: `risk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        description: form.description?.trim() || undefined,
        severity: form.severity,
        status: form.status,
        category: form.category?.trim() || undefined,
        mitigation: form.mitigation?.trim() || undefined,
        owner: form.owner?.trim() || undefined,
        dueDate: form.dueDate || undefined,
        linkedMilestoneId: form.linkedMilestoneId || undefined,
        createdAt: now,
        updatedAt: now,
      };
      updatedRisks = [created, ...risks];
      onNotify(`Logged new ${created.severity.toLowerCase()} risk "${title}".`, 'success');
    }

    onUpdateProject({
      ...project,
      risks: updatedRisks,
      updatedAt: now,
    });
    setIsModalOpen(false);
    setEditingRiskId(null);
  };

  const handleCycleStatus = (risk: ProjectRisk) => {
    const nextStatus = NEXT_STATUS[risk.status];
    const now = new Date().toISOString();
    onUpdateProject({
      ...project,
      risks: risks.map((r) =>
        r.id === risk.id ? { ...r, status: nextStatus, updatedAt: now } : r
      ),
      updatedAt: now,
    });
    onNotify(`"${risk.title}" marked as ${nextStatus}.`, 'info');
  };

  const handleDeleteRisk = async (risk: ProjectRisk) => {
    const confirmed = await onConfirm({
      title: 'Delete Risk Entry?',
      message: `Remove "${risk.title}" from this project's risk and issue log?`,
      confirmLabel: 'Delete Risk',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    onUpdateProject({
      ...project,
      risks: risks.filter((r) => r.id !== risk.id),
      updatedAt: new Date().toISOString(),
    });
    onNotify(`Deleted risk "${risk.title}".`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary KPIs */}
      <div className="bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <ShieldAlert className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400" />
              <span>Linked Milestones &amp; Risk / Issue Log</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
              Track structural, budget, schedule, and weather blockers directly linked to your project timeline.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenGanttTab && (
              <button
                type="button"
                onClick={onOpenGanttTab}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-stone-800 hover:bg-paper-200/70 dark:hover:bg-stone-750 border border-paper-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-300 transition-colors"
              >
                <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Open Gantt</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Risk / Issue</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800">
            <span className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              Open / Active
            </span>
            <p className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
              {openRisksCount}
              <span className="text-xs font-normal text-stone-500 dark:text-stone-400 ml-1.5">
                ({highCriticalActiveCount} high/crit)
              </span>
            </p>
          </div>
          <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800">
            <span className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Mitigating
            </span>
            <p className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
              {mitigatingCount}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800">
            <span className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Resolved
            </span>
            <p className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
              {resolvedCount}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800">
            <span className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1">
              <Link2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Linked to Timeline
            </span>
            <p className="text-xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
              {linkedCount}
              <span className="text-xs font-normal text-stone-500 dark:text-stone-400 ml-1">
                / {risks.length}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Linked Milestones Overview Strip */}
      {milestonesSummary.length > 0 && (
        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Timeline Milestones &amp; Exposure
            </h3>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Click + on any milestone to attach a risk
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {milestonesSummary.map(({ item, activeRisks, totalRisks }) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 line-clamp-2 leading-snug">
                      {item.title}
                    </p>
                    <button
                      type="button"
                      onClick={() => openCreateModal(item.id)}
                      title={`Log a risk linked to ${item.title}`}
                      className="p-1 rounded-md text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-paper-200 dark:hover:bg-stone-800 shrink-0 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-stone-500 dark:text-stone-400">
                    <span>{item.endDate}</span>
                    <span>{item.progress}%</span>
                  </div>
                  <div
                    className="h-1.5 rounded-full bg-paper-200 dark:bg-stone-800 overflow-hidden"
                    role="progressbar"
                    aria-label={`${item.title} progress`}
                    aria-valuenow={Math.min(100, Math.max(0, item.progress))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={`h-full rounded-full pt-progress-fill ${
                        item.progress >= 100
                          ? 'bg-emerald-500 pt-progress-fill-complete'
                          : activeRisks > 0
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, item.progress))}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="capitalize text-stone-500 dark:text-stone-400">{item.kind}</span>
                  {activeRisks > 0 ? (
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      {activeRisks} active risk{activeRisks === 1 ? '' : 's'}
                    </span>
                  ) : totalRisks > 0 ? (
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {totalRisks} resolved
                    </span>
                  ) : (
                    <span className="text-stone-400 dark:text-stone-500">Clear</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar + Risk List */}
      <div className="bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-paper-300 dark:border-stone-800">
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" />
            {(['all', 'Open', 'Mitigating', 'Resolved'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors border ${
                  statusFilter === status
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                    : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {status === 'all' ? `All (${risks.length})` : status}
              </button>
            ))}
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | RiskSeverity)}
            aria-label="Filter by severity"
            className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <option value="all">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>

        {filteredRisks.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 text-stone-400 dark:text-stone-600 mx-auto" />
            <p className="text-sm font-semibold text-stone-700 dark:text-stone-300">
              {risks.length === 0 ? 'No risks or issues logged yet' : 'No entries match your current filters'}
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
              {risks.length === 0
                ? 'Capture supply delays, structural tolerances, weather hazards, or budget risks and link them to milestones.'
                : 'Try switching the status or severity filter back to All.'}
            </p>
            {risks.length === 0 && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 mt-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log First Risk</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRisks.map((risk) => {
              const linkedMilestone = risk.linkedMilestoneId ? milestoneMap.get(risk.linkedMilestoneId) : undefined;
              return (
                <div
                  key={risk.id}
                  className={`p-4 rounded-xl border pt-task-card bg-white dark:bg-stone-900 ${
                    risk.status === 'Resolved'
                      ? 'border-paper-300 dark:border-stone-800 opacity-80 pt-task-card-done'
                      : 'border-paper-300 dark:border-stone-700/80 shadow-2xs'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${SEVERITY_STYLES[risk.severity]}`}>
                          {risk.severity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCycleStatus(risk)}
                          title="Click to cycle status (Open → Mitigating → Resolved)"
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border cursor-pointer hover:opacity-85 pt-check-btn ${STATUS_STYLES[risk.status]}`}
                        >
                          {risk.status}
                        </button>
                        {risk.category && (
                          <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                            {risk.category}
                          </span>
                        )}
                        {risk.dueDate && (
                          <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                            Due {risk.dueDate}
                          </span>
                        )}
                        {risk.owner && (
                          <span className="text-[10px] text-stone-500 dark:text-stone-400">
                            Owner: <strong className="text-stone-700 dark:text-stone-300">{risk.owner}</strong>
                          </span>
                        )}
                      </div>

                      <h4 className={`text-sm font-bold pt-task-title ${risk.status === 'Resolved' ? 'pt-task-title-done text-stone-500 dark:text-stone-400' : 'text-stone-900 dark:text-stone-100'}`}>
                        {risk.title}
                      </h4>

                      {risk.description && (
                        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                          {risk.description}
                        </p>
                      )}

                      {risk.mitigation && (
                        <div className="mt-1.5 p-2.5 rounded-lg bg-paper-100/80 dark:bg-stone-850 border border-paper-200 dark:border-stone-800 text-xs text-stone-700 dark:text-stone-300">
                          <span className="font-semibold text-emerald-800 dark:text-emerald-400">Mitigation: </span>
                          {risk.mitigation}
                        </div>
                      )}

                      {linkedMilestone && (
                        <div className="flex items-center gap-1.5 pt-1 text-[11px] text-sky-700 dark:text-sky-400">
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-medium truncate">
                            Milestone: {linkedMilestone.title}
                          </span>
                          <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400 shrink-0">
                            ({linkedMilestone.endDate} · {linkedMilestone.progress}%)
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(risk)}
                        aria-label={`Edit ${risk.title}`}
                        className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-paper-200 dark:hover:bg-stone-800 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteRisk(risk)}
                        aria-label={`Delete ${risk.title}`}
                        className="p-2 rounded-lg text-stone-500 hover:text-rose-700 dark:text-stone-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Risk Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/50 dark:bg-black/75 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveRisk}
            className="w-full max-w-lg bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl overflow-hidden text-stone-900 dark:text-stone-100 my-6"
          >
            <div className="px-5 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/60">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                {editingRiskId ? 'Edit Risk / Issue' : 'Log New Risk / Issue'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-200 rounded-lg hover:bg-paper-200 dark:hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g., Inverter lead-time delay may push commissioning"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Severity</label>
                  <select
                    value={form.severity}
                    onChange={(e) => setForm((prev) => ({ ...prev, severity: e.target.value as RiskSeverity }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value as RiskStatus }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
                  >
                    <option value="Open">Open</option>
                    <option value="Mitigating">Mitigating</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
                  >
                    {RISK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Linked Timeline Milestone
                </label>
                <select
                  value={form.linkedMilestoneId || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, linkedMilestoneId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
                >
                  <option value="">None (general project risk)</option>
                  {timelineItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      [{item.kind}] {item.title} ({item.endDate})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Description / Impact
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe what could happen and which build stage is affected..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 resize-y"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Mitigation / Action Plan
                </label>
                <textarea
                  rows={2}
                  value={form.mitigation}
                  onChange={(e) => setForm((prev) => ({ ...prev, mitigation: e.target.value }))}
                  placeholder="Steps to prevent, monitor, or resolve this issue..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 resize-y"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Owner</label>
                  <input
                    type="text"
                    value={form.owner}
                    onChange={(e) => setForm((prev) => ({ ...prev, owner: e.target.value }))}
                    placeholder="e.g., Site Lead"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Target Date</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm((prev) => ({ ...prev, dueDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-paper-300 dark:border-stone-800 bg-paper-100/70 dark:bg-stone-850/50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-300 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/70 dark:hover:bg-stone-750"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-colors"
              >
                {editingRiskId ? 'Save Changes' : 'Log Risk'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
