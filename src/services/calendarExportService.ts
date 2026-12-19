import { Project, addDaysIso, createDefaultTimeline, getTaskStatus, isValidIsoDate, toLocalIsoDate } from '../types/project';

export interface CalendarExportOptions {
  includePhases: boolean;
  includeMilestones: boolean;
  includeMaintenanceTasks: boolean;
  includeReminders: boolean;
  reminderDaysBefore: number;
}

export const defaultCalendarExportOptions: CalendarExportOptions = {
  includePhases: true,
  includeMilestones: true,
  includeMaintenanceTasks: true,
  includeReminders: true,
  reminderDaysBefore: 1,
};

function escapeIcsText(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function toIcsTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

// RFC 5545 line folding at 75 octets/chars for reliable calendar import
function foldIcsLine(line: string): string {
  if (line.length <= 73) return line;
  const parts: string[] = [];
  let cursor = 0;
  let limit = 73;
  while (cursor < line.length) {
    parts.push(line.slice(cursor, cursor + limit));
    cursor += limit;
    limit = 72; // subsequent folded lines begin with a single space
  }
  return parts.join('\r\n ');
}

function sanitizeUidToken(value: string): string {
  return String(value || 'item').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'item';
}

export interface CalendarExportSummary {
  icsContent: string;
  eventCount: number;
  phaseCount: number;
  milestoneCount: number;
  taskCount: number;
}

export function generateProjectIcsCalendar(
  project: Project,
  options: CalendarExportOptions = defaultCalendarExportOptions
): CalendarExportSummary {
  const timeline = project.timeline?.items?.length
    ? project.timeline
    : createDefaultTimeline(project);
  const dtStamp = toIcsTimestamp(new Date());
  const todayIso = toLocalIsoDate(new Date());
  const projToken = sanitizeUidToken(project.id);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PlanTerra//Project & Engineering Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`PlanTerra — ${project.name}`)}`,
    `X-WR-CALDESC:${escapeIcsText(`${project.category} schedule for ${project.location}`)}`,
  ];

  let phaseCount = 0;
  let milestoneCount = 0;
  let taskCount = 0;
  const linkedTaskIds = new Set<string>();

  const pushEvent = (params: {
    uid: string;
    summary: string;
    description: string;
    startDate: string;
    endDateExclusive: string;
    category: string;
    status?: string;
    priority?: number;
  }) => {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${params.uid}@planterra.local`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${toIcsDate(params.startDate)}`);
    lines.push(`DTEND;VALUE=DATE:${toIcsDate(params.endDateExclusive)}`);
    lines.push(`SUMMARY:${escapeIcsText(params.summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(params.description)}`);
    if (project.location) {
      lines.push(`LOCATION:${escapeIcsText(project.location)}`);
    }
    lines.push(`CATEGORIES:${escapeIcsText(params.category)}`);
    if (params.status) lines.push(`STATUS:${params.status}`);
    if (params.priority) lines.push(`PRIORITY:${params.priority}`);
    if (options.includeReminders) {
      const days = Math.max(0, Math.min(30, Math.round(options.reminderDaysBefore)));
      lines.push('BEGIN:VALARM');
      lines.push(`TRIGGER:-P${days}D`);
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(`Upcoming: ${params.summary}`)}`);
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
  };

  for (const item of timeline.items) {
    const startIso = isValidIsoDate(item.startDate) ? item.startDate : todayIso;
    const endIsoRaw = isValidIsoDate(item.endDate) ? item.endDate : startIso;
    const endExclusive = addDaysIso(endIsoRaw < startIso ? startIso : endIsoRaw, 1);

    if (item.kind === 'phase' && options.includePhases) {
      phaseCount += 1;
      pushEvent({
        uid: `phase-${projToken}-${sanitizeUidToken(item.id)}`,
        summary: `[${project.name}] ${item.title}`,
        description: `Build Phase (${item.progress}% complete)\nProject: ${project.name}${item.notes ? `\nNotes: ${item.notes}` : ''}`,
        startDate: startIso,
        endDateExclusive: endExclusive,
        category: 'PlanTerra Phase',
        status: item.progress >= 100 ? 'COMPLETED' : 'CONFIRMED',
      });
    } else if (item.kind === 'milestone' && options.includeMilestones) {
      milestoneCount += 1;
      pushEvent({
        uid: `ms-${projToken}-${sanitizeUidToken(item.id)}`,
        summary: `◆ ${item.title} (${project.name})`,
        description: `Milestone (${item.progress >= 100 ? 'Complete' : 'Pending'})\nProject: ${project.name}${item.notes ? `\nNotes: ${item.notes}` : ''}`,
        startDate: startIso,
        endDateExclusive: addDaysIso(startIso, 1),
        category: 'PlanTerra Milestone',
        status: item.progress >= 100 ? 'COMPLETED' : 'CONFIRMED',
        priority: 3,
      });
    } else if (item.kind === 'maintenance' && options.includeMaintenanceTasks) {
      if (item.linkedTaskId) linkedTaskIds.add(item.linkedTaskId);
      const linkedTask = item.linkedTaskId
        ? project.maintenanceTasks.find((t) => t.id === item.linkedTaskId)
        : undefined;
      const priorityNum = linkedTask?.priority === 'High' ? 1 : linkedTask?.priority === 'Medium' ? 5 : 9;
      taskCount += 1;
      pushEvent({
        uid: `task-${projToken}-${sanitizeUidToken(item.id)}`,
        summary: `${item.title} (${project.name})`,
        description: [
          `Seasonal Maintenance Task`,
          linkedTask ? `Season: ${linkedTask.season} · Frequency: ${linkedTask.frequency} · Priority: ${linkedTask.priority}` : '',
          linkedTask?.instructions || item.notes || '',
        ]
          .filter(Boolean)
          .join('\n'),
        startDate: startIso,
        endDateExclusive: endExclusive,
        category: 'PlanTerra Maintenance',
        status: item.progress >= 100 ? 'COMPLETED' : 'CONFIRMED',
        priority: priorityNum,
      });
    }
  }

  // Export any maintenance tasks not already represented in the Gantt timeline
  if (options.includeMaintenanceTasks) {
    const year = new Date().getFullYear();
    const months: Record<string, number> = {
      jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
      may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
      sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
    };
    for (const task of project.maintenanceTasks || []) {
      if (linkedTaskIds.has(task.id)) continue;
      const raw = (task.targetMonth || '').toLowerCase();
      let monthIdx = 3;
      for (const [token, idx] of Object.entries(months)) {
        if (new RegExp(`\\b${token}\\b`).test(raw)) {
          monthIdx = idx;
          break;
        }
      }
      const startIso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-08`;
      const status = getTaskStatus(task);
      taskCount += 1;
      pushEvent({
        uid: `task-${projToken}-${sanitizeUidToken(task.id)}`,
        summary: `${task.title} (${project.name})`,
        description: `Season: ${task.season} · Frequency: ${task.frequency} · Priority: ${task.priority}\n${task.instructions}`,
        startDate: startIso,
        endDateExclusive: addDaysIso(startIso, 2),
        category: 'PlanTerra Maintenance',
        status: status === 'completed' ? 'COMPLETED' : 'CONFIRMED',
        priority: task.priority === 'High' ? 1 : task.priority === 'Medium' ? 5 : 9,
      });
    }
  }

  lines.push('END:VCALENDAR');

  return {
    icsContent: lines.map(foldIcsLine).join('\r\n') + '\r\n',
    eventCount: phaseCount + milestoneCount + taskCount,
    phaseCount,
    milestoneCount,
    taskCount,
  };
}

export function downloadProjectIcsCalendar(
  project: Project,
  options: CalendarExportOptions = defaultCalendarExportOptions
): CalendarExportSummary {
  const result = generateProjectIcsCalendar(project, options);
  const blob = new Blob([result.icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_') || 'planterra_project';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_schedule.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return result;
}
