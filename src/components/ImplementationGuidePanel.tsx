import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  GanttChartSquare,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { Project } from '../types/project';
import { normalizeCompletedGuideSteps } from '../services/plannerToolsService';

interface ImplementationGuidePanelProps {
  project: Project;
  onToggleStep: (stepIndex: number) => void;
  onSetAllSteps: (completeAll: boolean) => void;
  onJumpToGantt?: () => void;
}

export const ImplementationGuidePanel: React.FC<ImplementationGuidePanelProps> = ({
  project,
  onToggleStep,
  onSetAllSteps,
  onJumpToGantt,
}) => {
  const [filter, setFilter] = useState<'all' | 'remaining' | 'completed'>('all');

  const steps = project.constructionGuide || [];
  const completedSet = useMemo(
    () => new Set(normalizeCompletedGuideSteps(project.completedGuideSteps, steps.length)),
    [project.completedGuideSteps, steps.length]
  );

  const completedCount = completedSet.size;
  const totalCount = steps.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const hasLinkedTimelinePhases = useMemo(
    () => Boolean(project.timeline?.items.some((item) => /^gi-phase-\d+$/.test(item.id))),
    [project.timeline]
  );

  const visibleSteps = useMemo(
    () =>
      steps
        .map((text, idx) => ({ text, idx, done: completedSet.has(idx) }))
        .filter((s) => {
          if (filter === 'remaining') return !s.done;
          if (filter === 'completed') return s.done;
          return true;
        }),
    [steps, completedSet, filter]
  );

  return (
    <div className="space-y-6">
      <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Phased Execution &amp; Assembly Guide</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
              Interactive build checklist — checking off steps automatically updates matching Gantt phases.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {hasLinkedTimelinePhases && onJumpToGantt && (
              <button
                type="button"
                onClick={onJumpToGantt}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-xs font-medium text-sky-700 dark:text-sky-400 transition-colors"
              >
                <GanttChartSquare className="w-3.5 h-3.5" />
                <span>Synced with Gantt</span>
              </button>
            )}

            {totalCount > 0 && (
              <button
                type="button"
                onClick={() => onSetAllSteps(completedCount < totalCount)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-200 transition-colors"
              >
                {completedCount < totalCount ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Complete All</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 text-stone-500" />
                    <span>Reset All</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Animated Progress Strip + Filter Pills */}
        <div className="p-4 rounded-xl bg-paper-100/80 dark:bg-stone-900/70 border border-paper-300 dark:border-stone-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className="font-semibold text-stone-900 dark:text-stone-100">
              Execution Progress:{' '}
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                {completedCount}/{totalCount} steps ({progressPct}%)
              </span>
            </span>
            <div className="flex items-center gap-1">
              {(['all', 'remaining', 'completed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize transition-colors ${
                    filter === f
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-paper-200 dark:hover:bg-stone-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div
            className="w-full h-2 rounded-full bg-paper-200 dark:bg-stone-800 overflow-hidden"
            role="progressbar"
            aria-label="Implementation guide completion progress"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full bg-emerald-600 dark:bg-emerald-500 rounded-full pt-progress-fill ${
                progressPct >= 100 ? 'pt-progress-fill-complete' : ''
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Interactive Checklist */}
        <div className="space-y-2.5">
          {visibleSteps.map(({ text, idx, done }) => (
            <button
              key={idx}
              type="button"
              onClick={() => onToggleStep(idx)}
              aria-pressed={done}
              className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border pt-task-card ${
                done
                  ? 'bg-paper-100/70 dark:bg-stone-900/50 border-emerald-200 dark:border-emerald-900/60 opacity-75 pt-task-card-done'
                  : 'bg-white dark:bg-stone-800/70 border-paper-300 dark:border-stone-750 hover:border-emerald-500/60'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 pt-check-btn ${
                  done
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                }`}
              >
                {done ? <CheckCircle2 className="w-4 h-4 pt-check-pop" /> : idx + 1}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[10px] font-mono uppercase text-stone-500 dark:text-stone-400">
                    Phase {idx + 1}
                  </span>
                  {done && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      Completed
                    </span>
                  )}
                </div>
                <div
                  className={`text-xs sm:text-sm leading-relaxed pt-task-title ${
                    done ? 'pt-task-title-done text-stone-500 dark:text-stone-400' : 'text-stone-800 dark:text-stone-200'
                  }`}
                >
                  {text}
                </div>
              </div>
            </button>
          ))}

          {visibleSteps.length === 0 && (
            <div className="text-center py-6 text-xs text-stone-500 dark:text-stone-400 italic">
              {totalCount === 0
                ? 'No build guide steps recorded yet. Use AI Refine to generate a phased build plan.'
                : 'No steps match the current filter.'}
            </div>
          )}
        </div>
      </div>

      {/* Technical Warnings & Pitfalls */}
      <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/50 rounded-2xl p-6 shadow-sm dark:shadow-md">
        <h2 className="text-base font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2 mb-3">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          Technical Warnings &amp; Pitfalls to Avoid
        </h2>
        <div className="space-y-2.5">
          {project.tipsAndPitfalls.map((tip, idx) => (
            <div key={idx} className="flex items-start gap-2.5 text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
              <span className="text-amber-700 dark:text-amber-400 font-bold">•</span>
              <span>{tip}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
