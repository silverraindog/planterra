export interface Citation {
  title: string;
  url: string;
  snippet?: string;
  sourceEngine?: string;
}

export interface ProjectComponent {
  id: string;
  name: string;
  type: string; // e.g. 'structural', 'hardware', 'biological', 'vegetable', 'electrical', 'aquatic', 'tool', 'component'
  primaryWindowOrPhase: string; // Sowing window, assembly phase, or order time
  secondaryWindowOrPhase?: string; // Direct sow, installation, or testing
  maintenanceWindow?: string; // Harvest window, inspection interval, or operational period
  specifications: string; // Sunlight, voltage, dimensions, load rating, soil/water needs
  spacingOrQuantity: string; // Spacing, gauge, count, or dimensions
  notes: string;
  isReadyOrInstalled?: boolean;
}

// Retain PlantItem alias for backward compatibility
export type PlantItem = ProjectComponent;

export interface MaterialItem {
  id: string;
  item: string;
  category: string; // 'Hardware & Fasteners' | 'Lumber & Timber' | 'Electrical & Solar' | 'Piping & Plumbing' | 'Biological & Seeds' | 'Soil & Substrate' | 'Tools & Equipment' | 'Finishes & Sealants' | 'Other'
  quantity: string;
  estimatedCost: number;
  purchased: boolean;
  supplierOrSource?: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'completed';

export interface MaintenanceTask {
  id: string;
  title: string;
  season: 'Spring' | 'Summer' | 'Autumn' | 'Winter' | 'Year-round';
  frequency: string; // 'Once' | 'Weekly' | 'Monthly' | 'Seasonal startup' | 'Winterization' | 'Inspection'
  instructions: string;
  completed: boolean;
  status?: TaskStatus;
  priority: 'High' | 'Medium' | 'Low';
  targetMonth?: string;
}

export function getTaskStatus(task: Pick<MaintenanceTask, 'status' | 'completed'>): TaskStatus {
  if (task.status === 'todo' || task.status === 'in_progress' || task.status === 'completed') {
    return task.status;
  }
  return task.completed ? 'completed' : 'todo';
}

export type LayoutUnit = 'ft' | 'm' | 'in' | 'cm' | 'units';
export type MarkerShape = 'square' | 'circle' | 'diamond';
export type MarkerColor = 'emerald' | 'amber' | 'sky' | 'teal' | 'rose' | 'violet' | 'stone';

export interface LayoutMarker {
  id: string;
  componentId?: string;
  label: string;
  category: string;
  x: number;
  y: number;
  width: number;
  height: number;
  shape?: MarkerShape;
  color?: MarkerColor;
  notes?: string;
}

export interface ProjectLayout {
  cols: number;
  rows: number;
  cellSize: number;
  unit: LayoutUnit;
  showLabels: boolean;
  showCoordinates: boolean;
  markers: LayoutMarker[];
}

export const LAYOUT_MIN_COLS = 4;
export const LAYOUT_MAX_COLS = 32;
export const LAYOUT_MIN_ROWS = 4;
export const LAYOUT_MAX_ROWS = 24;

export function createDefaultLayout(dimensions?: string): ProjectLayout {
  let cols = 12;
  let rows = 8;
  let cellSize = 1;
  let unit: LayoutUnit = 'ft';

  if (dimensions) {
    const match = dimensions.match(/(\d+(?:\.\d+)?)\s*(ft|feet|'|m|meters|metres|in|inches|"|cm)?\s*[x×by]+\s*(\d+(?:\.\d+)?)\s*(ft|feet|'|m|meters|metres|in|inches|"|cm)?/i);
    if (match) {
      const a = Math.round(Number(match[1]));
      const b = Math.round(Number(match[3]));
      const rawUnit = (match[4] || match[2] || '').toLowerCase();
      if (rawUnit === 'm' || rawUnit.startsWith('met')) unit = 'm';
      else if (rawUnit === 'in' || rawUnit === 'inches' || rawUnit === '"') unit = 'in';
      else if (rawUnit === 'cm') unit = 'cm';
      else if (rawUnit === 'ft' || rawUnit === 'feet' || rawUnit === "'") unit = 'ft';

      const longer = Math.max(a, b);
      const shorter = Math.min(a, b);
      if (longer >= 4 && shorter >= 2) {
        if (longer > LAYOUT_MAX_COLS || shorter > LAYOUT_MAX_ROWS) {
          cellSize = longer > 64 ? 5 : 2;
        }
        cols = Math.min(LAYOUT_MAX_COLS, Math.max(LAYOUT_MIN_COLS, Math.ceil(longer / cellSize)));
        rows = Math.min(LAYOUT_MAX_ROWS, Math.max(LAYOUT_MIN_ROWS, Math.ceil(shorter / cellSize)));
      }
    }
  }

  return {
    cols,
    rows,
    cellSize,
    unit,
    showLabels: true,
    showCoordinates: true,
    markers: [],
  };
}

export type GanttItemKind = 'phase' | 'milestone' | 'maintenance';
export type GanttItemColor = 'emerald' | 'sky' | 'amber' | 'teal' | 'violet' | 'rose' | 'stone';

export interface GanttItem {
  id: string;
  title: string;
  kind: GanttItemKind;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD (equals startDate for milestones)
  progress: number;  // 0..100
  color?: GanttItemColor;
  dependencyIds?: string[];
  linkedComponentId?: string;
  linkedTaskId?: string;
  notes?: string;
}

export interface ProjectTimeline {
  anchorDate: string; // YYYY-MM-DD
  items: GanttItem[];
}

const MS_PER_DAY = 86_400_000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso);
  dt.setUTCDate(dt.getUTCDate() + Math.round(days));
  return formatUtcIsoDate(dt);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  return Math.round((parseIsoDateUtc(endIso).getTime() - parseIsoDateUtc(startIso).getTime()) / MS_PER_DAY);
}

const MONTH_NAME_TO_INDEX: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function resolveMonthIndexForTask(
  task: Pick<MaintenanceTask, 'targetMonth' | 'season'>,
  hemisphere: 'Northern' | 'Southern'
): number {
  const raw = (task.targetMonth || '').toLowerCase();
  for (const [token, idx] of Object.entries(MONTH_NAME_TO_INDEX)) {
    if (new RegExp(`\\b${token}\\b`).test(raw)) return idx;
  }
  const isSouth = hemisphere === 'Southern';
  switch (task.season) {
    case 'Spring': return isSouth ? 9 : 3;
    case 'Summer': return isSouth ? 0 : 6;
    case 'Autumn': return isSouth ? 3 : 9;
    case 'Winter': return isSouth ? 6 : 0;
    default: return 5;
  }
}

function summarizePhaseTitle(stepText: string, index: number): string {
  const cleaned = stepText.replace(/^(?:step|phase)\s*\d+\s*[:.-]\s*/i, '').trim();
  const clause = cleaned.split(/[.;]/)[0]?.trim() || cleaned;
  const shortened = clause.length > 48 ? `${clause.slice(0, 45).trimEnd()}…` : clause;
  return `Phase ${index + 1}: ${shortened || 'Build Stage'}`;
}

function shortenLabel(value: string, maxLen = 40): string {
  const trimmed = value.trim();
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1).trimEnd()}…` : trimmed;
}

export function createDefaultTimeline(
  project: Pick<Project, 'constructionGuide' | 'components' | 'maintenanceTasks' | 'hemisphere'>,
  options?: { anchorDate?: string; leadOffsetDays?: number }
): ProjectTimeline {
  const todayIso = toLocalIsoDate(new Date());
  const anchorDate =
    options?.anchorDate && isValidIsoDate(options.anchorDate)
      ? options.anchorDate
      : addDaysIso(todayIso, options?.leadOffsetDays ?? -10);

  const items: GanttItem[] = [];
  const guideSteps =
    project.constructionGuide && project.constructionGuide.length > 0
      ? project.constructionGuide
      : ['Phase 1: Site Preparation', 'Phase 2: Core Assembly', 'Phase 3: Finishing & Testing'];

  const phasePalette: GanttItemColor[] = ['emerald', 'teal', 'sky', 'amber', 'violet'];
  const phaseRanges: Array<{ id: string; startDate: string; endDate: string }> = [];

  let cursor = anchorDate;
  guideSteps.forEach((step, idx) => {
    const durationDays = idx === 0 ? 10 : idx === guideSteps.length - 1 ? 8 : 12;
    const startDate = cursor;
    const endDate = addDaysIso(startDate, durationDays - 1);
    const id = `gi-phase-${idx + 1}`;

    let progress = 0;
    if (diffDaysIso(endDate, todayIso) > 0) {
      progress = 100;
    } else if (diffDaysIso(startDate, todayIso) >= 0) {
      const elapsed = diffDaysIso(startDate, todayIso) + 1;
      progress = Math.min(90, Math.max(15, Math.round((elapsed / durationDays) * 100)));
    }

    items.push({
      id,
      title: summarizePhaseTitle(step, idx),
      kind: 'phase',
      startDate,
      endDate,
      progress,
      color: phasePalette[idx % phasePalette.length],
      dependencyIds: idx > 0 ? [`gi-phase-${idx}`] : [],
      notes: step,
    });

    phaseRanges.push({ id, startDate, endDate });
    cursor = addDaysIso(endDate, 2);
  });

  // Component delivery milestones
  const components = project.components || [];
  components.forEach((comp, idx) => {
    const phaseMatch = (comp.primaryWindowOrPhase || '').match(/phase\s*(\d+)/i);
    const phaseIdx = phaseMatch
      ? Math.min(phaseRanges.length - 1, Math.max(0, Number(phaseMatch[1]) - 1))
      : Math.min(phaseRanges.length - 1, idx % Math.max(1, phaseRanges.length));
    const targetPhase = phaseRanges[phaseIdx];
    const deliveryDate = targetPhase
      ? addDaysIso(targetPhase.startDate, -2 + (idx % 2))
      : addDaysIso(anchorDate, idx * 7);

    items.push({
      id: `gi-ms-${comp.id}`,
      title: `Deliver: ${shortenLabel(comp.name, 34)}`,
      kind: 'milestone',
      startDate: deliveryDate,
      endDate: deliveryDate,
      progress: comp.isReadyOrInstalled ? 100 : 0,
      color: comp.isReadyOrInstalled ? 'emerald' : 'amber',
      dependencyIds: [],
      linkedComponentId: comp.id,
      notes: [comp.spacingOrQuantity, comp.primaryWindowOrPhase, comp.specifications].filter(Boolean).join(' · '),
    });
  });

  // Maintenance task schedules anchored to upcoming seasonal occurrence (or current year)
  const anchorUtc = parseIsoDateUtc(todayIso);
  const baseYear = anchorUtc.getUTCFullYear();
  const baseMonth = anchorUtc.getUTCMonth();
  (project.maintenanceTasks || []).forEach((task) => {
    const targetMonthIdx = resolveMonthIndexForTask(task, project.hemisphere || 'Northern');
    let year = baseYear;
    if (targetMonthIdx < baseMonth - 1) {
      year += 1;
    }
    const startDate = formatUtcIsoDate(new Date(Date.UTC(year, targetMonthIdx, 8)));
    const freqLower = (task.frequency || '').toLowerCase();
    const duration = freqLower.includes('week') ? 3 : freqLower.includes('season') ? 10 : 6;
    const endDate = addDaysIso(startDate, duration - 1);
    const status = getTaskStatus(task);

    items.push({
      id: `gi-task-${task.id}`,
      title: shortenLabel(task.title, 44),
      kind: 'maintenance',
      startDate,
      endDate,
      progress: status === 'completed' ? 100 : status === 'in_progress' ? 50 : 0,
      color: status === 'completed' ? 'emerald' : task.priority === 'High' ? 'rose' : 'sky',
      dependencyIds: [],
      linkedTaskId: task.id,
      notes: [task.season, task.frequency, task.instructions].filter(Boolean).join(' · '),
    });
  });

  return { anchorDate, items };
}

export type WeatherFrostRisk = 'none' | 'watch' | 'frost' | 'freeze';
export type ConstructionRating = 'optimal' | 'caution' | 'avoid';
export type WeatherConditionKey =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export interface WeatherCurrent {
  tempC: number;
  apparentTempC: number;
  humidityPct: number;
  precipMm: number;
  windKmh: number;
  windGustKmh: number;
  weatherCode: number;
  conditionLabel: string;
  conditionKey: WeatherConditionKey;
}

export interface WeatherDayForecast {
  date: string; // YYYY-MM-DD
  weatherCode: number;
  conditionLabel: string;
  conditionKey: WeatherConditionKey;
  maxTempC: number;
  minTempC: number;
  precipMm: number;
  precipProbPct: number;
  windMaxKmh: number;
  windGustMaxKmh: number;
  uvMax: number;
  sunrise?: string;
  sunset?: string;
  frostRisk: WeatherFrostRisk;
  constructionRating: ConstructionRating;
  headline: string;
  guidance: string;
}

export interface WeatherAdvisoryAlert {
  title: string;
  severity: 'info' | 'advisory' | 'warning';
  summary: string;
}

export interface WeatherForecast {
  locationName: string;
  region?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  hemisphere: 'Northern' | 'Southern';
  fetchedAt: string;
  cached?: boolean;
  source: string;
  mcpTool: string;
  current: WeatherCurrent;
  daily: WeatherDayForecast[];
  advisoryStatus: 'grounded' | 'unavailable';
  advisoryNote?: string;
  constructionBrief?: string;
  alerts: WeatherAdvisoryAlert[];
  citations: Citation[];
}

export interface ProjectIdea {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  tags: string[];
}

export interface Project {
  id: string;
  name: string;
  category: string; // Free-form: 'Woodworking & Shed', 'Solar & Off-Grid', 'Pond & Aquatic', 'Garden & Agriculture', 'Rainwater Harvesting', 'Aquaponics', 'Custom DIY', etc.
  description: string;
  location: string;
  timezone: string;
  hemisphere: 'Northern' | 'Southern';
  hardinessZoneOrClimate?: string;
  dimensions: string;
  environmentConditions: string; // Sun/shade, indoor/outdoor, workshop space, voltage, etc.
  primaryMedium: string; // Timber, freshwater, soil, aluminum framing, electrical, etc.
  isSeasonal: boolean; // Whether the project has seasonal weather dependencies (frost, rain, solar angles, curing temps)
  createdAt: string;
  updatedAt: string;
  
  // AI synthesized content
  summary: string;
  constructionGuide: string[];
  tipsAndPitfalls: string[];
  
  // Dynamic structured tables
  components: ProjectComponent[];
  plants?: ProjectComponent[]; // alias
  materials: MaterialItem[];
  maintenanceTasks: MaintenanceTask[];

  // Optional visual spatial layout & Gantt timeline
  layout?: ProjectLayout;
  timeline?: ProjectTimeline;
  
  // Citations & Ideas
  citations: Citation[];
  ideas: ProjectIdea[];
}

export interface MCPToolDef {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
  };
}

export interface MCPLog {
  id: string;
  timestamp: string;
  method: string;
  params: unknown;
  result?: unknown;
  error?: string;
}

export interface RigProviderStatus {
  framework: string; // 'rig.rs (rig-core)'
  version: string;
  activeProvider: string;
  supportedProviders: Array<{
    id: string;
    name: string;
    models: string[];
    description: string;
  }>;
}
