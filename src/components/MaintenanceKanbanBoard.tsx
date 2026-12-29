import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Filter,
  GripVertical,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { MaintenanceTask, TaskStatus, getTaskStatus } from '../types/project';

interface MaintenanceKanbanBoardProps {
  tasks: MaintenanceTask[];
  onMoveTask: (taskId: string, targetStatus: TaskStatus, beforeTaskId?: string) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddTaskInStatus: (status: TaskStatus) => void;
}

interface ColumnConfig {
  id: TaskStatus;
  label: string;
  emptyHint: string;
  icon: React.FC<{ className?: string }>;
  iconClass: string;
  accentBarClass: string;
  countClass: string;
  dropRingClass: string;
  dropBgClass: string;
  indicatorClass: string;
}

const COLUMNS: ColumnConfig[] = [
  {
    id: 'todo',
    label: 'To Do',
    emptyHint: 'Drop a task here or add a new reminder',
    icon: Circle,
    iconClass: 'text-sky-600 dark:text-sky-400',
    accentBarClass: 'bg-sky-600/80 dark:bg-sky-500/80',
    countClass: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/80 dark:text-sky-300 dark:border-sky-800/70',
    dropRingClass: 'border-sky-500/80 ring-1 ring-sky-500/30 dark:border-sky-500/70',
    dropBgClass: 'bg-sky-50/70 dark:bg-sky-950/20',
    indicatorClass: 'bg-sky-500 dark:bg-sky-400',
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    emptyHint: 'Drag active inspections or builds here',
    icon: Clock,
    iconClass: 'text-amber-600 dark:text-amber-400',
    accentBarClass: 'bg-amber-500/90 dark:bg-amber-500/80',
    countClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-800/70',
    dropRingClass: 'border-amber-500/80 ring-1 ring-amber-500/30 dark:border-amber-500/70',
    dropBgClass: 'bg-amber-50/70 dark:bg-amber-950/20',
    indicatorClass: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    id: 'completed',
    label: 'Completed',
    emptyHint: 'Drop finished tasks here to mark done',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    accentBarClass: 'bg-emerald-600/85 dark:bg-emerald-500/80',
    countClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-800/70',
    dropRingClass: 'border-emerald-500/80 ring-1 ring-emerald-500/30 dark:border-emerald-500/70',
    dropBgClass: 'bg-emerald-50/70 dark:bg-emerald-950/20',
    indicatorClass: 'bg-emerald-500 dark:bg-emerald-400',
  },
];

const SEASON_OPTIONS: Array<'All' | MaintenanceTask['season']> = [
  'All',
  'Spring',
  'Summer',
  'Autumn',
  'Winter',
  'Year-round',
];

const PRIORITY_OPTIONS: Array<'All' | MaintenanceTask['priority']> = [
  'All',
  'High',
  'Medium',
  'Low',
];

function getSeasonDotClass(season: MaintenanceTask['season']): string {
  switch (season) {
    case 'Spring':
      return 'bg-emerald-500 dark:bg-emerald-400';
    case 'Summer':
      return 'bg-amber-500 dark:bg-amber-400';
    case 'Autumn':
      return 'bg-orange-500 dark:bg-orange-400';
    case 'Winter':
      return 'bg-cyan-500 dark:bg-cyan-400';
    case 'Year-round':
    default:
      return 'bg-violet-500 dark:bg-violet-400';
  }
}

function getPriorityTextClass(priority: MaintenanceTask['priority']): string {
  switch (priority) {
    case 'High':
      return 'text-rose-700 dark:text-rose-400';
    case 'Medium':
      return 'text-amber-700 dark:text-amber-400';
    case 'Low':
    default:
      return 'text-stone-600 dark:text-stone-400';
  }
}

interface DropTarget {
  column: TaskStatus;
  beforeTaskId: string | null;
}

export const MaintenanceKanbanBoard: React.FC<MaintenanceKanbanBoardProps> = ({
  tasks,
  onMoveTask,
  onToggleTask,
  onDeleteTask,
  onAddTaskInStatus,
}) => {
  const [seasonFilter, setSeasonFilter] = useState<'All' | MaintenanceTask['season']>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | MaintenanceTask['priority']>('All');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const hasActiveFilters = seasonFilter !== 'All' || priorityFilter !== 'All';

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (seasonFilter !== 'All' && task.season !== seasonFilter) return false;
      if (priorityFilter !== 'All' && task.priority !== priorityFilter) return false;
      return true;
    });
  }, [tasks, seasonFilter, priorityFilter]);

  const tasksByColumn = useMemo(() => {
    const grouped: Record<TaskStatus, MaintenanceTask[]> = {
      todo: [],
      in_progress: [],
      completed: [],
    };
    for (const task of filteredTasks) {
      grouped[getTaskStatus(task)].push(task);
    }
    return grouped;
  }, [filteredTasks]);

  const totals = useMemo(() => {
    let todo = 0;
    let inProgress = 0;
    let completed = 0;
    for (const task of tasks) {
      const status = getTaskStatus(task);
      if (status === 'completed') completed += 1;
      else if (status === 'in_progress') inProgress += 1;
      else todo += 1;
    }
    const total = tasks.length;
    const completedPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const completedWidth = total > 0 ? (completed / total) * 100 : 0;
    const inProgressWidth = total > 0 ? (inProgress / total) * 100 : 0;
    return { todo, inProgress, completed, total, completedPct, completedWidth, inProgressWidth };
  }, [tasks]);

  const clearDragState = () => {
    setDraggedTaskId(null);
    setDropTarget(null);
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, taskId: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
    setDraggedTaskId(taskId);
  };

  const handleColumnDragOver = (e: React.DragEvent<HTMLElement>, columnId: TaskStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDropTarget((prev) => {
      if (prev && prev.column === columnId && prev.beforeTaskId === null) return prev;
      return { column: columnId, beforeTaskId: null };
    });
  };

  const handleCardDragOver = (
    e: React.DragEvent<HTMLElement>,
    columnId: TaskStatus,
    taskId: string,
    nextTaskId: string | null
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    const rect = e.currentTarget.getBoundingClientRect();
    const insertBefore = e.clientY < rect.top + rect.height / 2 ? taskId : nextTaskId;

    setDropTarget((prev) => {
      if (prev && prev.column === columnId && prev.beforeTaskId === insertBefore) return prev;
      return { column: columnId, beforeTaskId: insertBefore };
    });
  };

  const handleColumnDragLeave = (e: React.DragEvent<HTMLElement>, columnId: TaskStatus) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropTarget((prev) => (prev?.column === columnId ? null : prev));
    }
  };

  const handleColumnDrop = (e: React.DragEvent<HTMLElement>, columnId: TaskStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    if (taskId) {
      const beforeTaskId =
        dropTarget && dropTarget.column === columnId && dropTarget.beforeTaskId
          ? dropTarget.beforeTaskId
          : undefined;
      onMoveTask(taskId, columnId, beforeTaskId);
    }
    clearDragState();
  };

  const toggleExpanded = (taskId: string) => {
    setExpandedIds((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="space-y-4">
      {/* Progress Summary & Filter Toolbar */}
      <div className="bg-paper-50 dark:bg-stone-950/60 border border-paper-300 dark:border-stone-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs dark:shadow-none">
        <div className="space-y-2 min-w-0 lg:w-80">
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-3 text-stone-700 dark:text-stone-300 tabular-nums">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-500 dark:bg-sky-400" />
                <span>{totals.todo} To Do</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" />
                <span>{totals.inProgress} In Progress</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                <span>{totals.completed} Done</span>
              </span>
            </div>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {totals.completedPct}%
            </span>
          </div>

          <svg
            viewBox="0 0 100 6"
            preserveAspectRatio="none"
            className="w-full h-1.5 rounded-full overflow-hidden block"
            role="progressbar"
            aria-label="Maintenance task completion progress"
            aria-valuenow={totals.completedPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <rect x="0" y="0" width="100" height="6" className="fill-paper-200 dark:fill-stone-800" />
            {totals.completedWidth > 0 && (
              <rect
                x="0"
                y="0"
                width={totals.completedWidth}
                height="6"
                className="fill-emerald-600 dark:fill-emerald-500 pt-progress-svg-fill"
              />
            )}
            {totals.inProgressWidth > 0 && (
              <rect
                x={totals.completedWidth}
                y="0"
                width={totals.inProgressWidth}
                height="6"
                className="fill-amber-500 dark:fill-amber-400 pt-progress-svg-fill"
              />
            )}
          </svg>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-600 dark:text-stone-400 mr-1">
            <Filter className="w-3.5 h-3.5 text-stone-500" />
            Filter
          </span>

          <select
            aria-label="Filter tasks by season"
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value as 'All' | MaintenanceTask['season'])}
            className="px-2.5 py-1.5 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700/80 hover:border-stone-400 dark:hover:border-stone-600 rounded-lg text-xs text-stone-800 dark:text-stone-200 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 transition-colors"
          >
            {SEASON_OPTIONS.map((season) => (
              <option key={season} value={season}>
                {season === 'All' ? 'All Seasons' : season}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter tasks by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'All' | MaintenanceTask['priority'])}
            className="px-2.5 py-1.5 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700/80 hover:border-stone-400 dark:hover:border-stone-600 rounded-lg text-xs text-stone-800 dark:text-stone-200 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 transition-colors"
          >
            {PRIORITY_OPTIONS.map((priority) => (
              <option key={priority} value={priority}>
                {priority === 'All' ? 'All Priorities' : `${priority} Priority`}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSeasonFilter('All');
                setPriorityFilter('All');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 bg-paper-200 dark:bg-stone-800 hover:bg-paper-300 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Kanban Board */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {COLUMNS.map((column, colIndex) => {
          const Icon = column.icon;
          const columnTasks = tasksByColumn[column.id];
          const isColumnTarget = dropTarget?.column === column.id;
          const prevColumn = colIndex > 0 ? COLUMNS[colIndex - 1] : null;
          const nextColumn = colIndex < COLUMNS.length - 1 ? COLUMNS[colIndex + 1] : null;

          return (
            <section
              key={column.id}
              aria-label={`${column.label} column`}
              onDragOver={(e) => handleColumnDragOver(e, column.id)}
              onDragLeave={(e) => handleColumnDragLeave(e, column.id)}
              onDrop={(e) => handleColumnDrop(e, column.id)}
              className={`rounded-2xl border overflow-hidden transition-colors duration-150 flex flex-col min-h-[260px] ${
                isColumnTarget
                  ? `${column.dropRingClass} ${column.dropBgClass}`
                  : 'bg-paper-200/65 dark:bg-stone-950/65 border-paper-300 dark:border-stone-800'
              }`}
            >
              {/* Top Status Accent Line */}
              <div className={`h-0.5 w-full ${column.accentBarClass}`} />

              {/* Column Header */}
              <div className="px-4 py-3 border-b border-paper-300/80 dark:border-stone-800/80 flex items-center justify-between gap-2 bg-paper-50/70 dark:bg-transparent">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${column.iconClass}`} />
                  <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 tracking-wide truncate">
                    {column.label}
                  </h3>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold border tabular-nums ${column.countClass}`}
                  >
                    {columnTasks.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onAddTaskInStatus(column.id)}
                  title={`Add task to ${column.label}`}
                  aria-label={`Add task to ${column.label}`}
                  className="p-1 rounded-lg text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-paper-200 dark:hover:bg-stone-800 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Cards Container */}
              <div className="p-3 flex-1">
                {columnTasks.map((task, idx) => {
                  const isCompleted = getTaskStatus(task) === 'completed';
                  const isDragging = draggedTaskId === task.id;
                  const nextTaskId = columnTasks[idx + 1]?.id ?? null;
                  const showIndicatorBefore =
                    isColumnTarget &&
                    dropTarget?.beforeTaskId === task.id &&
                    draggedTaskId !== task.id;
                  const isLongInstructions = task.instructions.trim().length > 115;
                  const isExpanded = Boolean(expandedIds[task.id]);

                  return (
                    <div
                      key={task.id}
                      onDragOver={(e) => handleCardDragOver(e, column.id, task.id, nextTaskId)}
                      className="pb-2.5 last:pb-0"
                    >
                      {showIndicatorBefore && (
                        <div className={`h-0.5 rounded-full mx-1 mb-2 ${column.indicatorClass}`} />
                      )}

                      <div
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={clearDragState}
                        className={`group rounded-xl border pt-task-card cursor-grab active:cursor-grabbing ${
                          isDragging
                            ? 'opacity-40 scale-[0.98] border-dashed border-stone-400 dark:border-stone-600 bg-paper-50/70 dark:bg-stone-900/50'
                            : isCompleted
                              ? 'bg-paper-50/65 dark:bg-stone-900/55 border-paper-300/80 dark:border-stone-800/90 hover:border-stone-400/70 dark:hover:border-stone-700 pt-task-card-done'
                              : 'bg-white dark:bg-stone-900 border-paper-300 dark:border-stone-700/80 hover:border-stone-400 dark:hover:border-stone-500/80 shadow-xs dark:shadow-sm'
                        }`}
                      >
                        <div className="p-3 space-y-2">
                          {/* Card Header Row */}
                          <div className="flex items-start gap-2">
                            <GripVertical
                              className="w-3.5 h-3.5 mt-0.5 text-stone-400 dark:text-stone-600 group-hover:text-stone-600 dark:group-hover:text-stone-400 shrink-0 transition-colors"
                              aria-hidden="true"
                            />

                            <button
                              type="button"
                              onClick={() => onToggleTask(task.id)}
                              title={isCompleted ? 'Mark task as To Do' : 'Mark task as Completed'}
                              aria-label={isCompleted ? `Mark "${task.title}" as To Do` : `Mark "${task.title}" as Completed`}
                              className={`mt-0.5 shrink-0 pt-check-btn rounded-full ${
                                isCompleted
                                  ? 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                                  : 'text-stone-500 hover:text-emerald-600 dark:hover:text-emerald-400'
                              }`}
                            >
                              {isCompleted ? (
                                <CheckCircle2 className="w-4 h-4 pt-check-pop" />
                              ) : (
                                <Circle className="w-4 h-4" />
                              )}
                            </button>

                            <h4
                              className={`text-xs font-semibold leading-snug flex-1 min-w-0 pt-task-title ${
                                isCompleted
                                  ? 'pt-task-title-done text-stone-500 dark:text-stone-400'
                                  : 'text-stone-900 dark:text-stone-100'
                              }`}
                            >
                              {task.title}
                            </h4>

                            <button
                              type="button"
                              onClick={() => onDeleteTask(task.id)}
                              title="Delete task"
                              aria-label={`Delete "${task.title}"`}
                              className="p-0.5 rounded text-stone-500 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-paper-200 dark:hover:bg-stone-800 shrink-0 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Instructions */}
                          {task.instructions && (
                            <div className="pl-5">
                              <p
                                className={`text-[11px] leading-relaxed text-stone-600 dark:text-stone-400 ${
                                  !isExpanded ? 'line-clamp-3' : ''
                                }`}
                              >
                                {task.instructions}
                              </p>
                              {isLongInstructions && (
                                <button
                                  type="button"
                                  onClick={() => toggleExpanded(task.id)}
                                  className="mt-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
                                >
                                  {isExpanded ? 'Show less' : 'Show more'}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Metadata Line */}
                          <div className="pl-5 flex items-center gap-1.5 flex-wrap text-[10px] text-stone-600 dark:text-stone-400">
                            <span className="inline-flex items-center gap-1 text-stone-700 dark:text-stone-300 font-medium">
                              <span className={`w-1.5 h-1.5 rounded-full ${getSeasonDotClass(task.season)}`} />
                              {task.season}
                            </span>
                            <span className="text-stone-400 dark:text-stone-600" aria-hidden="true">·</span>
                            <span className="font-mono text-stone-600 dark:text-stone-400">{task.frequency}</span>
                            {task.targetMonth && (
                              <>
                                <span className="text-stone-400 dark:text-stone-600" aria-hidden="true">·</span>
                                <span className="text-sky-700 dark:text-sky-300/90">{task.targetMonth}</span>
                              </>
                            )}
                            <span
                              className={`ml-auto font-semibold ${getPriorityTextClass(task.priority)}`}
                            >
                              {task.priority}
                            </span>
                          </div>
                        </div>

                        {/* Accessible Column Transfer Controls */}
                        <div className="px-3 py-1.5 border-t border-paper-200 dark:border-stone-800/80 flex items-center justify-between gap-2 bg-paper-100/70 dark:bg-stone-950/35 rounded-b-xl">
                          {prevColumn ? (
                            <button
                              type="button"
                              onClick={() => onMoveTask(task.id, prevColumn.id)}
                              title={`Move to ${prevColumn.label}`}
                              aria-label={`Move "${task.title}" to ${prevColumn.label}`}
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
                            >
                              <ChevronLeft className="w-3 h-3" />
                              {prevColumn.label}
                            </button>
                          ) : (
                            <span />
                          )}

                          {nextColumn ? (
                            <button
                              type="button"
                              onClick={() => onMoveTask(task.id, nextColumn.id)}
                              title={`Move to ${nextColumn.label}`}
                              aria-label={`Move "${task.title}" to ${nextColumn.label}`}
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
                            >
                              {nextColumn.label}
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* End-of-column drop insertion line */}
                {isColumnTarget &&
                  dropTarget?.beforeTaskId === null &&
                  columnTasks.length > 0 && (
                    <div className={`h-0.5 rounded-full mx-1 mt-2 ${column.indicatorClass}`} />
                  )}

                {/* Empty Column Drop Zone */}
                {columnTasks.length === 0 && (
                  <div
                    className={`rounded-xl border border-dashed px-4 py-10 text-center transition-colors ${
                      isColumnTarget
                        ? 'border-stone-500 text-stone-800 dark:text-stone-200 bg-paper-50/80 dark:bg-stone-900/40'
                        : 'border-paper-300 dark:border-stone-800 text-stone-600 dark:text-stone-500'
                    }`}
                  >
                    <p className="text-xs font-medium">
                      {hasActiveFilters ? 'No matching tasks' : `No tasks in ${column.label}`}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-1">
                      {hasActiveFilters ? 'Adjust filters or drag a card here' : column.emptyHint}
                    </p>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
