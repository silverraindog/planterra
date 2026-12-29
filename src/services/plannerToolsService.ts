import {
  CurrencyCode,
  GanttItem,
  MaintenanceTask,
  Project,
  ProjectRisk,
  ProjectTimeline,
  addDaysIso,
  diffDaysIso,
  getTaskStatus,
  isBudgetEnabled,
  isValidIsoDate,
  normalizeBudgetConfig,
  toLocalIsoDate,
} from '../types/project';

// ============================================================================
// 1. Bidirectional Implementation Guide <-> Gantt Timeline Sync
// ============================================================================

export function normalizeCompletedGuideSteps(
  steps: number[] | undefined,
  guideLength: number
): number[] {
  if (!Array.isArray(steps) || guideLength <= 0) return [];
  const seen = new Set<number>();
  for (const raw of steps) {
    const idx = Math.trunc(Number(raw));
    if (Number.isInteger(idx) && idx >= 0 && idx < guideLength) {
      seen.add(idx);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

export function toggleGuideStepWithTimeline(project: Project, stepIndex: number): Project {
  const guideLen = project.constructionGuide?.length || 0;
  if (stepIndex < 0 || stepIndex >= guideLen) return project;

  const current = new Set(normalizeCompletedGuideSteps(project.completedGuideSteps, guideLen));
  const willComplete = !current.has(stepIndex);
  if (willComplete) {
    current.add(stepIndex);
  } else {
    current.delete(stepIndex);
  }
  const nextCompleted = Array.from(current).sort((a, b) => a - b);

  const phaseId = `gi-phase-${stepIndex + 1}`;
  let nextTimeline = project.timeline;
  if (project.timeline) {
    const hasPhase = project.timeline.items.some((item) => item.id === phaseId);
    if (hasPhase) {
      nextTimeline = {
        ...project.timeline,
        items: project.timeline.items.map((item) =>
          item.id === phaseId
            ? {
                ...item,
                progress: willComplete ? 100 : 0,
              }
            : item
        ),
      };
    }
  }

  return {
    ...project,
    completedGuideSteps: nextCompleted,
    ...(nextTimeline ? { timeline: nextTimeline } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export function setAllGuideStepsWithTimeline(project: Project, completeAll: boolean): Project {
  const guide = project.constructionGuide || [];
  const nextCompleted = completeAll ? guide.map((_, idx) => idx) : [];
  const phaseIdSet = new Set(guide.map((_, idx) => `gi-phase-${idx + 1}`));

  let nextTimeline = project.timeline;
  if (project.timeline) {
    nextTimeline = {
      ...project.timeline,
      items: project.timeline.items.map((item) =>
        phaseIdSet.has(item.id)
          ? { ...item, progress: completeAll ? 100 : 0 }
          : item
      ),
    };
  }

  return {
    ...project,
    completedGuideSteps: nextCompleted,
    ...(nextTimeline ? { timeline: nextTimeline } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export function deriveCompletedGuideStepsFromTimeline(
  project: Project,
  nextTimeline: ProjectTimeline
): number[] {
  const guideLen = project.constructionGuide?.length || 0;
  if (guideLen === 0) return [];
  const currentSet = new Set(normalizeCompletedGuideSteps(project.completedGuideSteps, guideLen));
  const itemsById = new Map<string, GanttItem>(nextTimeline.items.map((item) => [item.id, item]));

  for (let i = 0; i < guideLen; i++) {
    const phase = itemsById.get(`gi-phase-${i + 1}`);
    if (!phase) continue;
    if (phase.progress >= 100) {
      currentSet.add(i);
    } else {
      currentSet.delete(i);
    }
  }

  return Array.from(currentSet).sort((a, b) => a - b);
}

// ============================================================================
// 2. Unified Cross-Project Today & This Week Agenda Aggregator
// ============================================================================

export type AgendaItemKind = 'milestone' | 'task' | 'risk' | 'guide';
export type AgendaUrgency = 'overdue' | 'today' | 'this_week' | 'upcoming';

export interface AgendaItem {
  id: string;
  projectId: string;
  projectName: string;
  projectCategory: string;
  kind: AgendaItemKind;
  urgency: AgendaUrgency;
  dueDate?: string;
  title: string;
  subtitle: string;
  badge: string;
  priorityScore: number;
  targetTab: 'gantt' | 'maintenance' | 'risks' | 'guide';
  refId: string;
}

export interface CrossProjectAgendaResult {
  todayIso: string;
  endOfWeekIso: string;
  overdue: AgendaItem[];
  today: AgendaItem[];
  thisWeek: AgendaItem[];
  upcoming: AgendaItem[];
  nextSteps: AgendaItem[];
  totalActionableCount: number;
}

const MONTH_NAMES_LOWER = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];
const MONTH_ABBR_LOWER = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function taskMatchesMonthIndex(task: MaintenanceTask, monthIdx: number): boolean {
  const target = (task.targetMonth || '').toLowerCase();
  if (!target) return false;
  return target.includes(MONTH_ABBR_LOWER[monthIdx]) || target.includes(MONTH_NAMES_LOWER[monthIdx]);
}

function currentSeasonForHemisphere(monthIdx: number, hemisphere: 'Northern' | 'Southern'): string {
  const northSeason =
    monthIdx >= 2 && monthIdx <= 4
      ? 'Spring'
      : monthIdx >= 5 && monthIdx <= 7
        ? 'Summer'
        : monthIdx >= 8 && monthIdx <= 10
          ? 'Autumn'
          : 'Winter';
  if (hemisphere !== 'Southern') return northSeason;
  switch (northSeason) {
    case 'Spring': return 'Autumn';
    case 'Summer': return 'Winter';
    case 'Autumn': return 'Spring';
    default: return 'Summer';
  }
}

export function buildCrossProjectAgenda(
  projects: Project[],
  todayIsoOverride?: string
): CrossProjectAgendaResult {
  const todayIso =
    todayIsoOverride && isValidIsoDate(todayIsoOverride)
      ? todayIsoOverride
      : toLocalIsoDate(new Date());
  const endOfWeekIso = addDaysIso(todayIso, 7);
  const currentMonthIdx = Number(todayIso.slice(5, 7)) - 1;

  const overdue: AgendaItem[] = [];
  const today: AgendaItem[] = [];
  const thisWeek: AgendaItem[] = [];
  const upcoming: AgendaItem[] = [];
  const nextSteps: AgendaItem[] = [];

  for (const project of projects) {
    // 1. Timeline phases, milestones, and dated items
    const items = project.timeline?.items || [];
    for (const item of items) {
      if (item.progress >= 100) continue;
      const start = isValidIsoDate(item.startDate) ? item.startDate : undefined;
      const end = isValidIsoDate(item.endDate) ? item.endDate : start;
      if (!end) continue;

      let urgency: AgendaUrgency | null = null;
      let priorityScore = 50;
      if (end < todayIso) {
        urgency = 'overdue';
        priorityScore = 100 + Math.min(30, Math.abs(diffDaysIso(end, todayIso)));
      } else if (end === todayIso || (start && start <= todayIso && end >= todayIso)) {
        urgency = 'today';
        priorityScore = item.kind === 'milestone' ? 92 : 84;
      } else if (end > todayIso && end <= endOfWeekIso) {
        urgency = 'this_week';
        priorityScore = item.kind === 'milestone' ? 76 : 68;
      } else if (item.kind === 'milestone' && diffDaysIso(todayIso, end) <= 21) {
        urgency = 'upcoming';
        priorityScore = 45;
      }

      if (!urgency) continue;
      const entry: AgendaItem = {
        id: `agenda-gantt-${project.id}-${item.id}`,
        projectId: project.id,
        projectName: project.name,
        projectCategory: project.category,
        kind: 'milestone',
        urgency,
        dueDate: end,
        title: item.title,
        subtitle:
          item.kind === 'milestone'
            ? `Milestone · ${item.progress}%`
            : `${item.kind === 'phase' ? 'Build Phase' : 'Scheduled Task'} · ${item.progress}%`,
        badge: end === todayIso ? 'Due Today' : end < todayIso ? `${Math.abs(diffDaysIso(end, todayIso))}d overdue` : end,
        priorityScore,
        targetTab: 'gantt',
        refId: item.id,
      };
      if (urgency === 'overdue') overdue.push(entry);
      else if (urgency === 'today') today.push(entry);
      else if (urgency === 'this_week') thisWeek.push(entry);
      else upcoming.push(entry);
    }

    // 2. Active / High-priority / Current-season maintenance tasks
    const activeSeason = currentSeasonForHemisphere(currentMonthIdx, project.hemisphere || 'Northern');
    const timelineTaskIds = new Set(items.map((i) => i.linkedTaskId).filter(Boolean));
    for (const task of project.maintenanceTasks || []) {
      const status = getTaskStatus(task);
      if (status === 'completed') continue;
      const isInProgress = status === 'in_progress';
      const isHigh = task.priority === 'High';
      const matchesNow =
        taskMatchesMonthIndex(task, currentMonthIdx) ||
        task.season === activeSeason ||
        task.season === 'Year-round';

      if (!isInProgress && !isHigh && !matchesNow) continue;
      // Avoid duplicating if already scheduled in this week's Gantt unless it is actively in progress
      if (timelineTaskIds.has(task.id) && !isInProgress && !isHigh) continue;

      const urgency: AgendaUrgency = isInProgress || (isHigh && matchesNow) ? 'today' : 'this_week';
      const entry: AgendaItem = {
        id: `agenda-task-${project.id}-${task.id}`,
        projectId: project.id,
        projectName: project.name,
        projectCategory: project.category,
        kind: 'task',
        urgency,
        title: task.title,
        subtitle: `${task.season}${task.targetMonth ? ` (${task.targetMonth})` : ''} · ${task.frequency}`,
        badge: isInProgress ? 'In Progress' : `${task.priority} Priority`,
        priorityScore: isInProgress ? 88 : isHigh ? 78 : 56,
        targetTab: 'maintenance',
        refId: task.id,
      };
      if (urgency === 'today') today.push(entry);
      else thisWeek.push(entry);
    }

    // 3. High / Critical or due-soon open risks
    for (const risk of project.risks || []) {
      if (risk.status === 'Resolved') continue;
      const due = risk.dueDate && isValidIsoDate(risk.dueDate) ? risk.dueDate : undefined;
      const isSevere = risk.severity === 'Critical' || risk.severity === 'High';

      let urgency: AgendaUrgency | null = null;
      let score = 60;
      if (due) {
        if (due < todayIso) {
          urgency = 'overdue';
          score = risk.severity === 'Critical' ? 120 : 105;
        } else if (due === todayIso) {
          urgency = 'today';
          score = 94;
        } else if (due <= endOfWeekIso) {
          urgency = 'this_week';
          score = 74;
        } else if (isSevere) {
          urgency = 'upcoming';
          score = risk.severity === 'Critical' ? 62 : 52;
        }
      } else if (isSevere) {
        urgency = 'today';
        score = risk.severity === 'Critical' ? 90 : 72;
      }

      if (!urgency) continue;
      const entry: AgendaItem = {
        id: `agenda-risk-${project.id}-${risk.id}`,
        projectId: project.id,
        projectName: project.name,
        projectCategory: project.category,
        kind: 'risk',
        urgency,
        dueDate: due,
        title: risk.title,
        subtitle: risk.mitigation ? `Mitigation: ${risk.mitigation}` : `${risk.category || 'Risk'} · ${risk.status}`,
        badge: `${risk.severity} Risk`,
        priorityScore: score,
        targetTab: 'risks',
        refId: risk.id,
      };
      if (urgency === 'overdue') overdue.push(entry);
      else if (urgency === 'today') today.push(entry);
      else if (urgency === 'this_week') thisWeek.push(entry);
      else upcoming.push(entry);
    }

    // 4. Next unchecked Implementation Guide step per project
    const guide = project.constructionGuide || [];
    if (guide.length > 0) {
      const doneSet = new Set(normalizeCompletedGuideSteps(project.completedGuideSteps, guide.length));
      const nextIdx = guide.findIndex((_, idx) => !doneSet.has(idx));
      if (nextIdx !== -1) {
        nextSteps.push({
          id: `agenda-guide-${project.id}-${nextIdx}`,
          projectId: project.id,
          projectName: project.name,
          projectCategory: project.category,
          kind: 'guide',
          urgency: 'today',
          title: `Step ${nextIdx + 1} of ${guide.length}: ${guide[nextIdx]}`,
          subtitle: `${doneSet.size}/${guide.length} guide steps complete`,
          badge: `Step ${nextIdx + 1}`,
          priorityScore: 65,
          targetTab: 'guide',
          refId: String(nextIdx),
        });
      }
    }
  }

  const byPriorityThenDate = (a: AgendaItem, b: AgendaItem) =>
    b.priorityScore - a.priorityScore ||
    (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') ||
    a.title.localeCompare(b.title);

  overdue.sort(byPriorityThenDate);
  today.sort(byPriorityThenDate);
  thisWeek.sort(byPriorityThenDate);
  upcoming.sort(byPriorityThenDate);

  return {
    todayIso,
    endOfWeekIso,
    overdue,
    today,
    thisWeek,
    upcoming,
    nextSteps,
    totalActionableCount: overdue.length + today.length + thisWeek.length,
  };
}

// ============================================================================
// 3. Printable Store-Ready BOM Shopping List Builder
// ============================================================================

export interface ShoppingListItem {
  materialId: string;
  projectId: string;
  projectName: string;
  item: string;
  category: string;
  quantity: string;
  estimatedCostBase: number;
  baseCurrency: CurrencyCode;
  trackCosts: boolean;
  supplier: string;
  purchased: boolean;
}

export interface ShoppingListGroup {
  groupKey: string;
  items: ShoppingListItem[];
  remainingCount: number;
  totalsByCurrency: Array<{ currency: CurrencyCode; amount: number }>;
}

export function buildShoppingListGroups(
  projects: Project[],
  options: {
    scope: 'active' | 'portfolio';
    activeProjectId?: string | null;
    groupBy: 'store' | 'category';
    includePurchased?: boolean;
  }
): ShoppingListGroup[] {
  const targetProjects =
    options.scope === 'active' && options.activeProjectId
      ? projects.filter((p) => p.id === options.activeProjectId)
      : projects;

  const groupMap = new Map<string, ShoppingListItem[]>();

  for (const project of targetProjects) {
    const budgetCfg = normalizeBudgetConfig(project.budgetConfig);
    const trackCosts = isBudgetEnabled(project);

    for (const mat of project.materials || []) {
      if (!options.includePurchased && mat.purchased) continue;
      const supplier = (mat.supplierOrSource || '').trim() || 'General Hardware / Unassigned';
      const category = (mat.category || '').trim() || 'Other';
      const groupKey = options.groupBy === 'store' ? supplier : category;

      const entry: ShoppingListItem = {
        materialId: mat.id,
        projectId: project.id,
        projectName: project.name,
        item: mat.item,
        category,
        quantity: mat.quantity || '1',
        estimatedCostBase: trackCosts ? Math.max(0, Number(mat.estimatedCost) || 0) : 0,
        baseCurrency: budgetCfg.baseCurrency,
        trackCosts,
        supplier,
        purchased: Boolean(mat.purchased),
      };

      const bucket = groupMap.get(groupKey) || [];
      bucket.push(entry);
      groupMap.set(groupKey, bucket);
    }
  }

  const groups: ShoppingListGroup[] = Array.from(groupMap.entries()).map(([groupKey, items]) => {
    items.sort((a, b) => Number(a.purchased) - Number(b.purchased) || a.item.localeCompare(b.item));
    const currencySums = new Map<CurrencyCode, number>();
    let remainingCount = 0;

    for (const it of items) {
      if (!it.purchased) remainingCount += 1;
      if (it.trackCosts && it.estimatedCostBase > 0 && !it.purchased) {
        currencySums.set(it.baseCurrency, (currencySums.get(it.baseCurrency) || 0) + it.estimatedCostBase);
      }
    }

    return {
      groupKey,
      items,
      remainingCount,
      totalsByCurrency: Array.from(currencySums.entries()).map(([currency, amount]) => ({
        currency,
        amount,
      })),
    };
  });

  groups.sort((a, b) => {
    const aUnassigned = a.groupKey.includes('Unassigned') || a.groupKey === 'Other';
    const bUnassigned = b.groupKey.includes('Unassigned') || b.groupKey === 'Other';
    if (aUnassigned !== bUnassigned) return aUnassigned ? 1 : -1;
    return a.groupKey.localeCompare(b.groupKey);
  });

  return groups;
}

export function formatShoppingListMarkdown(
  groups: ShoppingListGroup[],
  title: string
): string {
  const lines: string[] = [
    `# ${title}`,
    `Generated: ${toLocalIsoDate(new Date())}`,
    '',
  ];

  if (groups.length === 0) {
    lines.push('_All bill of materials items have already been acquired!_');
    return lines.join('\n');
  }

  for (const group of groups) {
    lines.push(`## ${group.groupKey} (${group.remainingCount} needed)`);
    for (const item of group.items) {
      const box = item.purchased ? '[x]' : '[ ]';
      const costStr =
        item.trackCosts && item.estimatedCostBase > 0
          ? ` — Est. ${item.baseCurrency} ${item.estimatedCostBase.toFixed(2)}`
          : '';
      const projStr = ` (${item.projectName})`;
      lines.push(`- ${box} **${item.item}** · Qty: ${item.quantity} · ${item.category}${costStr}${projStr}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
