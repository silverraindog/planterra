import React, { useEffect, useMemo, useState } from 'react';
import { Project } from '../types/project';
import {
  X,
  FileText,
  Download,
  Copy,
  Check,
  Printer,
  Layers,
  Settings,
  Eye,
  FileDown,
  Tag,
  History,
  RotateCcw,
  ExternalLink,
  AlertCircle,
  BookmarkCheck,
  Calendar,
} from 'lucide-react';
import {
  CalendarExportOptions,
  defaultCalendarExportOptions,
  generateProjectIcsCalendar,
  downloadProjectIcsCalendar,
} from '../services/calendarExportService';
import {
  generateMarkdownReport,
  downloadMarkdownReport,
  downloadPdfReport,
  ExportOptions,
  defaultExportOptions,
  ReleaseNotesOptions,
  createDefaultReleaseNotesOptions,
  ProjectReleaseSnapshot,
  loadProjectReleaseSnapshot,
  saveProjectReleaseSnapshot,
  clearProjectReleaseSnapshot,
  computeReleaseChanges,
  generateGitHubReleaseNotes,
  downloadReleaseNotesMarkdown,
} from '../services/reportExportService';
import {
  generateFieldPacketHtml,
  downloadFieldPacketHtml,
  printFieldPacket,
} from '../services/fieldPacketService';
import { bumpSemverTag, getGitHubUrls } from '../services/githubService';
import {
  formatMoney,
  getCachedExchangeRates,
  resolveConversionRate,
} from '../services/currencyService';
import { ResolvedRegion } from '../services/regionService';
import { computeBudgetSummaryAndAlerts, expenseAmountInBase, isBudgetEnabled, normalizeBudgetConfig } from '../types/project';

interface ExportReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  resolvedRegion?: ResolvedRegion;
  githubRepo?: string;
  onOpenGitHubSettings?: () => void;
}

type ExportFormat = 'pdf' | 'field-packet' | 'markdown' | 'release-notes' | 'calendar-ics';

export const ExportReportModal: React.FC<ExportReportModalProps> = ({
  isOpen,
  onClose,
  project,
  resolvedRegion,
  githubRepo = '',
  onOpenGitHubSettings,
}) => {
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [options, setOptions] = useState<ExportOptions>(defaultExportOptions);
  const [calOptions, setCalOptions] = useState<CalendarExportOptions>(defaultCalendarExportOptions);
  const [baseline, setBaseline] = useState<ProjectReleaseSnapshot | null>(null);
  const [rnOptions, setRnOptions] = useState<ReleaseNotesOptions>(() =>
    createDefaultReleaseNotesOptions(project)
  );
  const [copied, setCopied] = useState(false);
  const [baselineFeedback, setBaselineFeedback] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [activeView, setActiveView] = useState<'preview' | 'raw'>('preview');

  useEffect(() => {
    if (!isOpen) return;
    const saved = loadProjectReleaseSnapshot(project.id);
    setBaseline(saved);
    setRnOptions((prev) => ({
      ...createDefaultReleaseNotesOptions(project, saved?.tag || prev.previousTag),
      highlights: prev.highlights,
      breakingChanges: prev.breakingChanges,
    }));
    setExportError(null);
    setBaselineFeedback(null);
  }, [isOpen, project.id, project.name]);

  const trackCosts = isBudgetEnabled(project);
  const budgetCfg = useMemo(() => normalizeBudgetConfig(project.budgetConfig), [project.budgetConfig]);
  const currencyCtx = useMemo(() => {
    const base = budgetCfg.baseCurrency;
    const desired = budgetCfg.useAppCurrency && resolvedRegion
      ? resolvedRegion.currency
      : budgetCfg.displayCurrency;
    const snap = getCachedExchangeRates(base);
    const rateInfo = resolveConversionRate(base, desired, base, snap, budgetCfg.customRates);
    const displayCurrency = rateInfo ? desired : base;
    const exchangeRate = rateInfo ? rateInfo.rate : 1;
    const locale = resolvedRegion && displayCurrency === resolvedRegion.currency
      ? resolvedRegion.locale
      : undefined;
    return { displayCurrency, exchangeRate, locale, baseCurrency: base };
  }, [budgetCfg, resolvedRegion]);

  const releaseChanges = useMemo(
    () => computeReleaseChanges(project, baseline),
    [project, baseline]
  );

  const reportMarkdown = useMemo(
    () => generateMarkdownReport(project, options, currencyCtx),
    [project, options, currencyCtx]
  );

  const releaseNotesMarkdown = useMemo(
    () => generateGitHubReleaseNotes(project, rnOptions, releaseChanges, githubRepo),
    [project, rnOptions, releaseChanges, githubRepo]
  );

  const budgetSummary = useMemo(
    () => computeBudgetSummaryAndAlerts(project.materials || [], project.expenses || [], project.budgetConfig),
    [project.materials, project.expenses, project.budgetConfig]
  );

  const calendarPreview = useMemo(
    () => generateProjectIcsCalendar(project, calOptions),
    [project, calOptions]
  );

  if (!isOpen) return null;

  const isReleaseNotes = format === 'release-notes';
  const isCalendarIcs = format === 'calendar-ics';
  const isFieldPacket = format === 'field-packet';
  const fieldPacketHtml = useMemo(
    () => (isFieldPacket ? generateFieldPacketHtml(project, currencyCtx) : ''),
    [isFieldPacket, project, currencyCtx],
  );
  const activeMarkdown = isReleaseNotes
    ? releaseNotesMarkdown
    : isCalendarIcs
      ? calendarPreview.icsContent
      : isFieldPacket
        ? fieldPacketHtml
        : reportMarkdown;
  const ghUrls = getGitHubUrls(githubRepo);

  const handleCopyMarkdown = () => {
    navigator.clipboard.writeText(activeMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      if (format === 'pdf') {
        await downloadPdfReport(project, options, currencyCtx);
      } else if (format === 'field-packet') {
        downloadFieldPacketHtml(project, currencyCtx);
      } else if (format === 'release-notes') {
        downloadReleaseNotesMarkdown(project, rnOptions, releaseChanges, githubRepo);
      } else if (format === 'calendar-ics') {
        downloadProjectIcsCalendar(project, calOptions);
      } else {
        downloadMarkdownReport(project, options, currencyCtx);
      }
    } catch (err: any) {
      setExportError(err?.message || 'Unable to generate export file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    if (format === 'field-packet') {
      printFieldPacket(project, currencyCtx);
      return;
    }
    window.print();
  };

  const toggleOption = (key: keyof ExportOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleRnOption = (
    key: 'includeChangeSummary' | 'includeProgressMetrics' | 'includeDownloads' | 'includeCompareLink' | 'includeChecklist' | 'isPrerelease'
  ) => {
    setRnOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleBumpTag = (level: 'patch' | 'minor' | 'major') => {
    const nextTag = bumpSemverTag(rnOptions.versionTag, level);
    setRnOptions((prev) => ({
      ...prev,
      previousTag: prev.previousTag || prev.versionTag,
      versionTag: nextTag,
      releaseTitle: `${project.name} ${nextTag}`,
      isPrerelease: nextTag.includes('-'),
    }));
  };

  const handleSaveBaseline = () => {
    const tag = rnOptions.versionTag.trim() || 'v0.1.0';
    const saved = saveProjectReleaseSnapshot(project, tag);
    setBaseline(saved);
    setRnOptions((prev) => ({ ...prev, previousTag: saved.tag }));
    setBaselineFeedback(`Saved baseline snapshot for ${saved.tag}`);
    setTimeout(() => setBaselineFeedback(null), 3500);
  };

  const handleClearBaseline = () => {
    clearProjectReleaseSnapshot(project.id);
    setBaseline(null);
    setBaselineFeedback('Baseline cleared — showing full release summary');
    setTimeout(() => setBaselineFeedback(null), 3500);
  };

  const formatBadgeLabel =
    format === 'pdf'
      ? 'PDF Ready'
      : format === 'field-packet'
        ? 'Print Ready'
        : format === 'release-notes'
          ? `${rnOptions.versionTag || 'v0.1.0'} Notes`
          : format === 'calendar-ics'
            ? `${calendarPreview.eventCount} Events`
            : 'MARKDOWN Ready';

  const downloadButtonLabel = isExporting
    ? 'Generating...'
    : format === 'pdf'
      ? 'Download PDF Report'
      : format === 'field-packet'
        ? 'Download Field Packet (.html)'
        : format === 'release-notes'
          ? 'Download Release Notes (.md)'
          : format === 'calendar-ics'
            ? 'Download Calendar (.ics)'
            : 'Download Markdown Report';

  const changeCount =
    releaseChanges.added.length +
    releaseChanges.completed.length +
    releaseChanges.changed.length +
    releaseChanges.removed.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-4xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/50 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30 shrink-0">
              {isReleaseNotes ? <Tag className="w-4 h-4" /> : <FileDown className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 truncate">
                  {isReleaseNotes ? 'Generate GitHub Release Notes' : 'Export Project Blueprint Report'}
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                  {formatBadgeLabel}
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                {isReleaseNotes
                  ? 'Summarize project changes, progress metrics, and package downloads for GitHub releases'
                  : 'Professionally formatted architectural report with summary, guides, materials, and seasonal schedules'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {exportError && (
            <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{exportError}</span>
            </div>
          )}

          {/* Format Selector + Contextual Section Options */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 space-y-2.5">
              <span className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Select Output Format
              </span>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setFormat('pdf')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    format === 'pdf'
                      ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800 shadow-xs'
                      : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 border border-paper-300 dark:border-stone-750'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>PDF Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('field-packet')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    format === 'field-packet'
                      ? 'bg-teal-50 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 border border-teal-300 dark:border-teal-800 shadow-xs'
                      : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 border border-paper-300 dark:border-stone-750'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>Field Packet (Print)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('markdown')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    format === 'markdown'
                      ? 'bg-sky-50 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800 shadow-xs'
                      : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 border border-paper-300 dark:border-stone-750'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('release-notes')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    format === 'release-notes'
                      ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shadow-xs'
                      : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 border border-paper-300 dark:border-stone-750'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  <span>GitHub Release Notes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('calendar-ics')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    format === 'calendar-ics'
                      ? 'bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shadow-xs'
                      : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 border border-paper-300 dark:border-stone-750'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>Calendar (.ics)</span>
                </button>
              </div>
            </div>

            {isReleaseNotes ? (
              <div className="md:col-span-2 p-4 bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                    <Settings className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    Release Metadata &amp; Sections
                  </span>
                  <div className="flex items-center gap-1 text-[10px]">
                    <span className="text-stone-500 dark:text-stone-400 mr-1">Bump:</span>
                    {(['patch', 'minor', 'major'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => handleBumpTag(lvl)}
                        className="px-2 py-0.5 rounded border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:border-emerald-500 capitalize font-mono transition-colors"
                      >
                        +{lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="space-y-1">
                    <label htmlFor="rn-tag" className="block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                      Release Tag
                    </label>
                    <input
                      id="rn-tag"
                      type="text"
                      value={rnOptions.versionTag}
                      onChange={(e) => {
                        const next = e.target.value;
                        setRnOptions((prev) => ({
                          ...prev,
                          versionTag: next,
                          isPrerelease: next.includes('-'),
                        }));
                      }}
                      placeholder="v0.1.0"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-xs font-mono text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="rn-prev-tag" className="block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                      Previous Tag (optional)
                    </label>
                    <input
                      id="rn-prev-tag"
                      type="text"
                      value={rnOptions.previousTag}
                      onChange={(e) => setRnOptions((prev) => ({ ...prev, previousTag: e.target.value }))}
                      placeholder="v0.0.9"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-xs font-mono text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="rn-title" className="block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                      Release Title
                    </label>
                    <input
                      id="rn-title"
                      type="text"
                      value={rnOptions.releaseTitle}
                      onChange={(e) => setRnOptions((prev) => ({ ...prev, releaseTitle: e.target.value }))}
                      placeholder={`${project.name} v0.1.0`}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
                  {[
                    { key: 'includeChangeSummary' as const, label: 'Change Summary' },
                    { key: 'includeProgressMetrics' as const, label: 'Project Snapshot' },
                    { key: 'includeDownloads' as const, label: 'Package Downloads' },
                    { key: 'includeCompareLink' as const, label: 'Changelog Link' },
                    { key: 'includeChecklist' as const, label: 'QA Checklist' },
                    { key: 'isPrerelease' as const, label: 'Pre-release Notice' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-paper-200/70 dark:hover:bg-stone-800 cursor-pointer text-stone-700 dark:text-stone-300"
                    >
                      <input
                        type="checkbox"
                        checked={rnOptions[item.key]}
                        onChange={() => toggleRnOption(item.key)}
                        className="rounded border-stone-400 dark:border-stone-700 bg-white dark:bg-stone-800 accent-emerald-600 focus:ring-0"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : isCalendarIcs ? (
              <div className="md:col-span-2 p-4 bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 space-y-3">
                <span className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Calendar Events &amp; Reminders (.ics)
                </span>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Import directly into Google Calendar, Apple Calendar, or Outlook. Exports RFC 5545 all-day events with optional advance reminders.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <label className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-paper-200/70 dark:hover:bg-stone-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calOptions.includePhases}
                      onChange={() => setCalOptions((p) => ({ ...p, includePhases: !p.includePhases }))}
                      className="accent-emerald-600"
                    />
                    <span>Build Phases ({calendarPreview.phaseCount})</span>
                  </label>
                  <label className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-paper-200/70 dark:hover:bg-stone-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calOptions.includeMilestones}
                      onChange={() => setCalOptions((p) => ({ ...p, includeMilestones: !p.includeMilestones }))}
                      className="accent-emerald-600"
                    />
                    <span>Milestones &amp; Deliveries ({calendarPreview.milestoneCount})</span>
                  </label>
                  <label className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-paper-200/70 dark:hover:bg-stone-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calOptions.includeMaintenanceTasks}
                      onChange={() => setCalOptions((p) => ({ ...p, includeMaintenanceTasks: !p.includeMaintenanceTasks }))}
                      className="accent-emerald-600"
                    />
                    <span>Maintenance Tasks ({calendarPreview.taskCount})</span>
                  </label>
                  <label className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-paper-200/70 dark:hover:bg-stone-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calOptions.includeReminders}
                      onChange={() => setCalOptions((p) => ({ ...p, includeReminders: !p.includeReminders }))}
                      className="accent-emerald-600"
                    />
                    <span>Reminder Alarms</span>
                  </label>
                </div>
                {calOptions.includeReminders && (
                  <div className="flex items-center gap-2 text-[11px] text-stone-700 dark:text-stone-300">
                    <label htmlFor="ics-reminder-days">Alert before event:</label>
                    <select
                      id="ics-reminder-days"
                      value={calOptions.reminderDaysBefore}
                      onChange={(e) => setCalOptions((p) => ({ ...p, reminderDaysBefore: Number(e.target.value) }))}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-xs"
                    >
                      <option value={0}>Same day</option>
                      <option value={1}>1 day before</option>
                      <option value={3}>3 days before</option>
                      <option value={7}>1 week before</option>
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <div className="md:col-span-2 p-4 bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 space-y-2.5">
                <span className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Customize Report Sections
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {[
                    { key: 'includeSummary', label: 'Executive Summary' },
                    { key: 'includeGuide', label: 'Construction Guide' },
                    { key: 'includeComponents', label: 'Components & Flora' },
                    { key: 'includeMaterials', label: trackCosts ? 'Materials & Budget' : 'Bill of Materials' },
                    ...(trackCosts ? [{ key: 'includeExpenses', label: 'Expenses Log' }] : []),
                    { key: 'includeMaintenance', label: 'Seasonal Tasks' },
                    { key: 'includeRisks', label: 'Risks & Milestones' },
                    { key: 'includePhotos', label: trackCosts ? 'Photos & Receipts' : 'Work Photos' },
                    { key: 'includeCitations', label: 'Research Citations' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-paper-200/70 dark:hover:bg-stone-800 cursor-pointer text-stone-700 dark:text-stone-300 text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={options[item.key as keyof ExportOptions]}
                        onChange={() => toggleOption(item.key as keyof ExportOptions)}
                        className="rounded border-stone-400 dark:border-stone-700 bg-white dark:bg-stone-800 text-emerald-600 dark:text-emerald-500 accent-emerald-600 focus:ring-0"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Release Notes Baseline & Authoring Controls */}
          {isReleaseNotes && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-paper-100/70 dark:bg-stone-850 border border-paper-300 dark:border-stone-800 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  <History className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    {baseline ? (
                      <p className="text-stone-800 dark:text-stone-200">
                        Comparing against baseline <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{baseline.tag}</span>
                        <span className="text-stone-500 dark:text-stone-400">
                          {' '}({new Date(baseline.savedAt).toLocaleDateString()}) · {changeCount} {changeCount === 1 ? 'change' : 'changes'} detected
                        </span>
                      </p>
                    ) : (
                      <p className="text-stone-700 dark:text-stone-300">
                        No baseline snapshot saved yet — summarizing full current project state. Save a baseline to track diffs for your next release.
                      </p>
                    )}
                    {baselineFeedback && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 font-medium">
                        {baselineFeedback}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveBaseline}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 transition-colors whitespace-nowrap"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>Save as Baseline</span>
                  </button>
                  {baseline && (
                    <button
                      type="button"
                      onClick={handleClearBaseline}
                      title="Clear saved baseline snapshot"
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="rn-highlights" className="block text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                    Highlights (one per line, optional)
                  </label>
                  <textarea
                    id="rn-highlights"
                    rows={2}
                    value={rnOptions.highlights}
                    onChange={(e) => setRnOptions((prev) => ({ ...prev, highlights: e.target.value }))}
                    placeholder="Added timber framing footing checklist&#10;Finalized solar panel supplier quote"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 resize-y"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="rn-breaking" className="block text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                    Breaking Changes / Notes (one per line, optional)
                  </label>
                  <textarea
                    id="rn-breaking"
                    rows={2}
                    value={rnOptions.breakingChanges}
                    onChange={(e) => setRnOptions((prev) => ({ ...prev, breakingChanges: e.target.value }))}
                    placeholder="Updated battery bank layout to 48V parallel rack"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 resize-y"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Live Document Preview Container */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
              <div className="flex items-center gap-2 font-semibold text-stone-800 dark:text-stone-300">
                <Eye className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{isReleaseNotes ? 'Release Notes Preview' : 'Live Document Preview'}</span>
              </div>
              <div className="flex items-center gap-2">
                {isReleaseNotes && (
                  ghUrls ? (
                    <a
                      href={`${ghUrls.releasesUrl}/new?tag=${encodeURIComponent(rnOptions.versionTag.trim())}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      <span>Draft on GitHub</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : onOpenGitHubSettings ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenGitHubSettings();
                      }}
                      className="text-[11px] font-medium text-stone-600 dark:text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-2"
                    >
                      Link GitHub repo for compare &amp; download URLs
                    </button>
                  ) : null
                )}
                <div className="flex items-center gap-1 bg-paper-200 dark:bg-stone-800 p-0.5 rounded-lg border border-paper-300 dark:border-stone-750 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setActiveView('preview')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      activeView === 'preview'
                        ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white font-medium shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    Formatted
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('raw')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      activeView === 'raw'
                        ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white font-medium shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    Raw Markdown
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-800 rounded-xl p-5 max-h-[380px] overflow-y-auto font-sans shadow-inner">
              {activeView === 'raw' ? (
                <pre className="font-mono text-xs text-stone-800 dark:text-stone-300 whitespace-pre-wrap leading-relaxed">
                  {activeMarkdown}
                </pre>
              ) : isFieldPacket ? (
                <div className="rounded-xl overflow-hidden border border-paper-300 dark:border-stone-700 bg-white">
                  <iframe
                    title="Printable Field Packet Preview"
                    srcDoc={fieldPacketHtml}
                    sandbox=""
                    className="w-full h-[520px] border-0 bg-white"
                  />
                </div>
              ) : isReleaseNotes ? (
                <div className="space-y-4 text-xs text-stone-700 dark:text-stone-300">
                  <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-xl flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 font-bold block">
                        GITHUB RELEASE NOTES {rnOptions.isPrerelease ? '· PRE-RELEASE' : ''}
                      </span>
                      <h1 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-0.5 truncate">
                        {rnOptions.releaseTitle.trim() || `${project.name} ${rnOptions.versionTag}`}
                      </h1>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-1">
                        {project.category} · {project.location} ({project.hemisphere} Hemisphere)
                        {releaseChanges.hasBaseline && releaseChanges.baselineTag
                          ? ` · Diff since ${releaseChanges.baselineTag}`
                          : ''}
                      </p>
                    </div>
                    <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-300 border border-paper-300 dark:border-stone-700 shrink-0">
                      {rnOptions.versionTag.trim() || 'v0.1.0'}
                    </span>
                  </div>

                  {rnOptions.isPrerelease && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 text-[11px] text-amber-900 dark:text-amber-300">
                      Pre-release preview build ({rnOptions.versionTag}). Verify checksums before installing.
                    </div>
                  )}

                  {rnOptions.highlights.trim() && (
                    <div className="space-y-1">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        Highlights
                      </h3>
                      <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                        {rnOptions.highlights.split(/\r?\n/).map((l) => l.trim().replace(/^[-*]\s*/, '')).filter(Boolean).map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rnOptions.breakingChanges.trim() && (
                    <div className="space-y-1">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-amber-700 dark:text-amber-400">
                        Breaking Changes &amp; Important Notes
                      </h3>
                      <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                        {rnOptions.breakingChanges.split(/\r?\n/).map((l) => l.trim().replace(/^[-*]\s*/, '')).filter(Boolean).map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rnOptions.includeChangeSummary && (
                    <div className="space-y-2.5">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        What&apos;s Changed
                      </h3>
                      {changeCount === 0 ? (
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          No project changes detected since baseline {releaseChanges.baselineTag || 'snapshot'}.
                        </p>
                      ) : (
                        <div className="space-y-2 text-[11px]">
                          {[
                            { title: 'Added', items: releaseChanges.added, color: 'text-emerald-700 dark:text-emerald-400' },
                            { title: 'Completed', items: releaseChanges.completed, color: 'text-sky-700 dark:text-sky-400' },
                            { title: 'Updated', items: releaseChanges.changed, color: 'text-amber-700 dark:text-amber-400' },
                            { title: 'Removed', items: releaseChanges.removed, color: 'text-rose-700 dark:text-rose-400' },
                          ]
                            .filter((g) => g.items.length > 0)
                            .map((group) => (
                              <div key={group.title}>
                                <span className={`font-bold ${group.color}`}>{group.title} ({group.items.length})</span>
                                <ul className="list-disc pl-5 mt-0.5 space-y-0.5 text-stone-700 dark:text-stone-300">
                                  {group.items.map((item, idx) => (
                                    <li key={idx}>{item.replace(/\*\*/g, '')}</li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}

                  {rnOptions.includeProgressMetrics && (
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        Project Snapshot
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                        <div className="p-2 rounded-lg bg-paper-100/80 dark:bg-stone-900 border border-paper-200 dark:border-stone-800">
                          <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-sans">Components Ready</span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {releaseChanges.metrics.componentsReady} / {releaseChanges.metrics.componentsTotal}
                          </span>
                        </div>
                        <div className="p-2 rounded-lg bg-paper-100/80 dark:bg-stone-900 border border-paper-200 dark:border-stone-800">
                          <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-sans">Materials Acquired</span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {releaseChanges.metrics.materialsAcquired} / {releaseChanges.metrics.materialsTotal}
                          </span>
                        </div>
                        <div className="p-2 rounded-lg bg-paper-100/80 dark:bg-stone-900 border border-paper-200 dark:border-stone-800">
                          <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-sans">Tasks Completed</span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {releaseChanges.metrics.tasksCompleted} / {releaseChanges.metrics.tasksTotal}
                          </span>
                        </div>
                        {releaseChanges.metrics.budgetEnabled && (
                          <>
                            <div className="p-2 rounded-lg bg-paper-100/80 dark:bg-stone-900 border border-paper-200 dark:border-stone-800">
                              <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-sans">Est. Budget</span>
                              <span className="font-bold text-stone-900 dark:text-stone-100">
                                {releaseChanges.metrics.estimatedBudget.toLocaleString(undefined, { maximumFractionDigits: 2 })} {releaseChanges.metrics.baseCurrency}
                              </span>
                            </div>
                            <div className="p-2 rounded-lg bg-paper-100/80 dark:bg-stone-900 border border-paper-200 dark:border-stone-800">
                              <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-sans">Actual Spend</span>
                              <span className="font-bold text-amber-700 dark:text-amber-400">
                                {releaseChanges.metrics.actualSpend.toLocaleString(undefined, { maximumFractionDigits: 2 })} {releaseChanges.metrics.baseCurrency}
                              </span>
                            </div>
                          </>
                        )}
                        <div className="p-2 rounded-lg bg-paper-100/80 dark:bg-stone-900 border border-paper-200 dark:border-stone-800">
                          <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-sans">Docs &amp; Sources</span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {releaseChanges.metrics.photoCount} photos · {releaseChanges.metrics.citationCount} refs
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {rnOptions.includeDownloads && (
                    <div className="space-y-1">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        Downloads &amp; Packages
                      </h3>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400 font-mono">
                        Windows (.msi, -setup.exe) · macOS Universal (.dmg, .app.tar.gz) · Linux (.AppImage, .deb, .rpm) · Web (.tar.gz) · SHA256SUMS.txt
                        {ghUrls ? ` · ${ghUrls.imageRef}` : ''}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4 text-xs text-stone-700 dark:text-stone-300">
                  <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-xl flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 font-bold block">
                        PLANTERRA ARCHITECTURAL REPORT
                      </span>
                      <h1 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-0.5">{project.name}</h1>
                      <div className="text-[11px] text-stone-600 dark:text-stone-400 mt-1 flex flex-wrap gap-2">
                        <span>Domain: {project.category}</span>
                        <span>• Location: {project.location}</span>
                        <span>• Scale: {project.dimensions}</span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-white dark:bg-stone-800 text-[10px] font-mono text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 shrink-0">
                      {project.hemisphere} Hemisphere
                    </span>
                  </div>

                  {options.includeSummary && (
                    <div className="space-y-1">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        1. Executive Summary &amp; Design Philosophy
                      </h3>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed whitespace-pre-line">
                        {project.summary}
                      </p>
                    </div>
                  )}

                  {options.includeGuide && project.constructionGuide?.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        2. Phased Execution &amp; Construction Guide
                      </h3>
                      <div className="space-y-1 pl-2">
                        {project.constructionGuide.map((step, idx) => (
                          <div key={idx} className="text-[11px] text-stone-700 dark:text-stone-300">
                            <span className="font-bold text-stone-900 dark:text-stone-400 mr-1.5">Phase {idx + 1}:</span>
                            {step}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {options.includeMaterials && project.materials?.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        3. Bill of Materials ({project.materials.length} items{trackCosts ? ` · ${currencyCtx.displayCurrency}` : ''})
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px] font-mono divide-y divide-paper-300 dark:divide-stone-800 tabular-nums">
                          <thead>
                            <tr className="text-stone-600 dark:text-stone-400">
                              <th className="py-1">Item</th>
                              <th className="py-1">Category</th>
                              <th className="py-1">Qty</th>
                              {trackCosts && <th className="py-1 text-right">Est. Cost</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-paper-200 dark:divide-stone-800/60 text-stone-800 dark:text-stone-300">
                            {project.materials.slice(0, 6).map((m) => (
                              <tr key={m.id}>
                                <td className="py-1">{m.item}</td>
                                <td className="py-1 text-stone-600 dark:text-stone-400">{m.category}</td>
                                <td className="py-1 text-stone-600 dark:text-stone-400">{m.quantity}</td>
                                {trackCosts && (
                                  <td className="py-1 text-right text-amber-700 dark:text-amber-400 font-bold">
                                    {formatMoney((m.estimatedCost || 0) * currencyCtx.exchangeRate, currencyCtx.displayCurrency, { locale: currencyCtx.locale })}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {trackCosts && options.includeExpenses && (project.expenses?.length || 0) > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        Expenses Log ({project.expenses!.length} entries · {formatMoney(budgetSummary.totalActualBase * currencyCtx.exchangeRate, currencyCtx.displayCurrency, { locale: currencyCtx.locale })} spent)
                      </h3>
                      <div className="space-y-1 text-[11px] font-mono tabular-nums">
                        {project.expenses!.slice(0, 4).map((e) => (
                          <div key={e.id} className="flex items-center justify-between gap-2">
                            <span className="truncate text-stone-700 dark:text-stone-300">{e.date} · {e.title}</span>
                            <span className="font-bold text-stone-900 dark:text-stone-100 shrink-0">
                              {formatMoney(expenseAmountInBase(e, currencyCtx.baseCurrency) * currencyCtx.exchangeRate, currencyCtx.displayCurrency, { locale: currencyCtx.locale })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {options.includeRisks && (project.risks?.length || 0) > 0 && (
                    <div className="space-y-1">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        Risks &amp; Issues ({project.risks!.length} logged)
                      </h3>
                      <div className="space-y-1 text-[11px]">
                        {project.risks!.slice(0, 4).map((r) => (
                          <div key={r.id} className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                            <span className="font-mono text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400">[{r.severity}]</span>
                            <span className="truncate">{r.title}</span>
                            <span className="text-[10px] text-stone-500 ml-auto shrink-0">{r.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {options.includePhotos && (
                    ((project.workPhotos?.length || 0) + (project.expenses?.filter((e) => e.workPhotoUrl || e.receiptImageUrl).length || 0)) > 0
                  ) && (
                    <div className="space-y-1">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        Photos &amp; Receipts
                      </h3>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400">
                        {project.workPhotos?.length || 0} work photo{(project.workPhotos?.length || 0) === 1 ? '' : 's'},{' '}
                        {project.expenses?.filter((e) => e.workPhotoUrl).length || 0} delivery photo{(project.expenses?.filter((e) => e.workPhotoUrl).length || 0) === 1 ? '' : 's'}, and{' '}
                        {project.expenses?.filter((e) => e.receiptImageUrl).length || 0} receipt scan{(project.expenses?.filter((e) => e.receiptImageUrl).length || 0) === 1 ? '' : 's'} will be embedded in the PDF.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-paper-300 dark:border-stone-800 bg-paper-100/80 dark:bg-stone-850/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-xl text-xs font-medium transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied to Clipboard' : isReleaseNotes ? 'Copy Release Notes' : 'Copy Markdown'}</span>
            </button>

            {!isReleaseNotes && (
              <button
                type="button"
                onClick={handlePrint}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-xl text-xs font-medium transition-colors"
              >
                <Printer className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
                <span>Print / System Dialog</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isExporting}
              className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-md shadow-emerald-600/20 dark:shadow-emerald-950/50 transition-all hover:scale-[1.01] disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{downloadButtonLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
