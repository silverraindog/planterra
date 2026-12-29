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
  blueprintUrl?: string;
  blueprintOpacity?: number;
  blueprintFit?: 'contain' | 'cover';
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

export const SUPPORTED_CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimals: 2 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', decimals: 2 },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', decimals: 2 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2 },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', decimals: 2 },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', decimals: 2 },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', decimals: 2 },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone', decimals: 2 },
  { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', decimals: 2 },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0 },
  { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', decimals: 2 },
  { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', decimals: 0 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', decimals: 0 },
  { code: 'ILS', symbol: '₪', name: 'Israeli New Shekel', decimals: 2 },
  { code: 'ISK', symbol: 'kr', name: 'Icelandic Króna', decimals: 0 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', decimals: 2 },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimals: 2 },
  { code: 'RON', symbol: 'lei', name: 'Romanian Leu', decimals: 2 },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', decimals: 2 },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', decimals: 2 },
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]['code'];

const CURRENCY_CODE_SET = new Set<string>(SUPPORTED_CURRENCIES.map((c) => c.code));

export function isSupportedCurrency(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && CURRENCY_CODE_SET.has(value);
}

export function getCurrencyMeta(code: CurrencyCode) {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
}

export interface ExpenseEntry {
  id: string;
  materialId?: string;
  title: string;
  category: string;
  amount: number; // Original amount paid in `currency`
  currency: CurrencyCode;
  exchangeRateToBase: number; // 1 `currency` = exchangeRateToBase `baseCurrency`
  date: string; // YYYY-MM-DD
  vendor?: string;
  receiptRef?: string;
  paymentMethod?: string;
  notes?: string;
  receiptImageUrl?: string; // Data URL or URI of receipt photo/document
  receiptThumbUrl?: string; // Small thumbnail data URL
  receiptSource?: 'upload' | 'camera' | 'simulated';
  workPhotoUrl?: string; // Photo of work in progress or material delivery
  workPhotoThumbUrl?: string;
}

export interface ProjectWorkPhoto {
  id: string;
  title: string;
  caption?: string;
  date: string; // YYYY-MM-DD
  imageUrl: string; // Optimized data URL
  thumbnailUrl?: string; // Thumbnail data URL
  stageOrPhase?: string; // e.g. "Phase 1 - Framing"
  componentId?: string; // Optional linked component
  taskId?: string; // Optional linked maintenance task
  expenseId?: string; // Optional linked expense
  source?: 'upload' | 'camera' | 'simulated';
  sizeBytes?: number;
  createdAt?: string;
}

export interface ProjectBudgetConfig {
  budgetEnabled: boolean;
  baseCurrency: CurrencyCode;
  displayCurrency: CurrencyCode;
  useAppCurrency: boolean;
  customBudgetCap: number | null;
  contingencyPct: number; // 0..50
  warningThresholdPct: number; // e.g. 85 (% of budget/category spent)
  criticalThresholdPct: number; // e.g. 100 (% of budget/category spent)
  itemOverrunThresholdPct: number; // e.g. 5 (% over single material estimate)
  customRates?: Partial<Record<CurrencyCode, number>>; // 1 baseCurrency = rate targetCurrency
  dismissedAlertKeys?: string[];
}

export function createDefaultBudgetConfig(budgetEnabled = true): ProjectBudgetConfig {
  return {
    budgetEnabled,
    baseCurrency: 'USD',
    displayCurrency: 'USD',
    useAppCurrency: true,
    customBudgetCap: null,
    contingencyPct: 10,
    warningThresholdPct: 85,
    criticalThresholdPct: 100,
    itemOverrunThresholdPct: 5,
    customRates: {},
    dismissedAlertKeys: [],
  };
}

export function normalizeBudgetConfig(raw?: Partial<ProjectBudgetConfig> | null): ProjectBudgetConfig {
  const defaults = createDefaultBudgetConfig(true);
  if (!raw || typeof raw !== 'object') return defaults;
  const budgetEnabled = typeof raw.budgetEnabled === 'boolean' ? raw.budgetEnabled : true;
  const baseCurrency = isSupportedCurrency(raw.baseCurrency) ? raw.baseCurrency : defaults.baseCurrency;
  const displayCurrency = isSupportedCurrency(raw.displayCurrency) ? raw.displayCurrency : baseCurrency;
  const hasExplicitDifferentDisplay = isSupportedCurrency(raw.displayCurrency) && raw.displayCurrency !== baseCurrency;
  const useAppCurrency = typeof raw.useAppCurrency === 'boolean' ? raw.useAppCurrency : !hasExplicitDifferentDisplay;
  const cap =
    raw.customBudgetCap !== null && raw.customBudgetCap !== undefined && Number.isFinite(Number(raw.customBudgetCap)) && Number(raw.customBudgetCap) > 0
      ? Number(raw.customBudgetCap)
      : null;
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const warningThresholdPct = clamp(raw.warningThresholdPct, defaults.warningThresholdPct, 10, 200);
  const criticalThresholdPct = Math.max(warningThresholdPct, clamp(raw.criticalThresholdPct, defaults.criticalThresholdPct, 20, 300));
  const contingencyPct = clamp(raw.contingencyPct, defaults.contingencyPct, 0, 100);
  const itemOverrunThresholdPct = clamp(raw.itemOverrunThresholdPct, defaults.itemOverrunThresholdPct, 0, 200);

  const customRates: Partial<Record<CurrencyCode, number>> = {};
  if (raw.customRates && typeof raw.customRates === 'object') {
    for (const [k, v] of Object.entries(raw.customRates)) {
      const rate = Number(v);
      if (isSupportedCurrency(k) && k !== baseCurrency && Number.isFinite(rate) && rate > 0 && rate < 1_000_000) {
        customRates[k] = rate;
      }
    }
  }

  const dismissedAlertKeys = Array.isArray(raw.dismissedAlertKeys)
    ? Array.from(new Set(raw.dismissedAlertKeys.filter((k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 160))).slice(0, 100)
    : [];

  return {
    budgetEnabled,
    baseCurrency,
    displayCurrency,
    useAppCurrency,
    customBudgetCap: cap,
    contingencyPct,
    warningThresholdPct,
    criticalThresholdPct,
    itemOverrunThresholdPct,
    customRates,
    dismissedAlertKeys,
  };
}

export function isBudgetEnabled(project?: Pick<Project, 'budgetConfig'> | null): boolean {
  return normalizeBudgetConfig(project?.budgetConfig).budgetEnabled;
}

export interface ExchangeRateSnapshot {
  base: CurrencyCode;
  rates: Record<string, number>;
  date: string;
  fetchedAt: string;
  source: string;
  cached?: boolean;
}

export function expenseAmountInBase(expense: Pick<ExpenseEntry, 'amount' | 'currency' | 'exchangeRateToBase'>, baseCurrency: CurrencyCode): number {
  const amt = Number(expense.amount);
  if (!Number.isFinite(amt) || amt <= 0) return 0;
  if (expense.currency === baseCurrency) return amt;
  const rate = Number(expense.exchangeRateToBase);
  if (!Number.isFinite(rate) || rate <= 0) return amt;
  return amt * rate;
}

export type BudgetAlertSeverity = 'critical' | 'warning' | 'info';

export interface BudgetVarianceAlert {
  key: string;
  severity: BudgetAlertSeverity;
  scope: 'overall' | 'projected' | 'category' | 'material' | 'unbudgeted';
  title: string;
  detail: string;
  amountDeltaBase: number;
  pct: number;
  category?: string;
  materialId?: string;
}

export function computeBudgetSummaryAndAlerts(
  materials: MaterialItem[],
  expenses: ExpenseEntry[],
  rawConfig?: Partial<ProjectBudgetConfig> | null
) {
  const config = normalizeBudgetConfig(rawConfig);
  const totalEstimatedBase = materials.reduce((sum, m) => sum + Math.max(0, Number(m.estimatedCost) || 0), 0);
  const effectiveBudgetBase = config.customBudgetCap !== null ? config.customBudgetCap : totalEstimatedBase;
  const budgetWithContingencyBase = totalEstimatedBase * (1 + config.contingencyPct / 100);

  const actualByMaterial = new Map<string, { totalBase: number; count: number }>();
  let totalActualBase = 0;
  let unbudgetedActualBase = 0;
  let unbudgetedCount = 0;

  for (const exp of expenses) {
    const baseAmt = expenseAmountInBase(exp, config.baseCurrency);
    totalActualBase += baseAmt;
    if (exp.materialId) {
      const prev = actualByMaterial.get(exp.materialId) || { totalBase: 0, count: 0 };
      prev.totalBase += baseAmt;
      prev.count += 1;
      actualByMaterial.set(exp.materialId, prev);
    } else {
      unbudgetedActualBase += baseAmt;
      unbudgetedCount += 1;
    }
  }

  // Remaining estimate for items that have neither recorded spend nor purchased status
  let pendingEstimateBase = 0;
  let trackedEstimateBase = 0;
  let trackedActualBase = 0;
  const categoryMap = new Map<string, { estimatedBase: number; actualBase: number; itemCount: number; acquiredCount: number }>();

  for (const mat of materials) {
    const cat = (mat.category || 'Other').trim() || 'Other';
    const est = Math.max(0, Number(mat.estimatedCost) || 0);
    const linked = actualByMaterial.get(mat.id);
    const act = linked ? linked.totalBase : 0;

    if (linked && linked.count > 0) {
      trackedEstimateBase += est;
      trackedActualBase += act;
    } else if (!mat.purchased) {
      pendingEstimateBase += est;
    }

    const prev = categoryMap.get(cat) || { estimatedBase: 0, actualBase: 0, itemCount: 0, acquiredCount: 0 };
    prev.estimatedBase += est;
    prev.actualBase += act;
    prev.itemCount += 1;
    if (mat.purchased) prev.acquiredCount += 1;
    categoryMap.set(cat, prev);
  }

  // Include unbudgeted expenses inside their respective categories for category actuals
  for (const exp of expenses) {
    if (exp.materialId) continue;
    const cat = (exp.category || 'Unbudgeted').trim() || 'Unbudgeted';
    const prev = categoryMap.get(cat) || { estimatedBase: 0, actualBase: 0, itemCount: 0, acquiredCount: 0 };
    prev.actualBase += expenseAmountInBase(exp, config.baseCurrency);
    categoryMap.set(cat, prev);
  }

  const remainingBudgetBase = effectiveBudgetBase - totalActualBase;
  const spentPct = effectiveBudgetBase > 0 ? (totalActualBase / effectiveBudgetBase) * 100 : totalActualBase > 0 ? 100 : 0;
  const projectedTotalBase = totalActualBase + pendingEstimateBase;
  const projectedVarianceBase = projectedTotalBase - effectiveBudgetBase;
  const projectedVariancePct = effectiveBudgetBase > 0 ? (projectedVarianceBase / effectiveBudgetBase) * 100 : 0;

  const alerts: BudgetVarianceAlert[] = [];

  if (effectiveBudgetBase > 0) {
    if (spentPct > config.criticalThresholdPct || (config.criticalThresholdPct === 100 && totalActualBase > effectiveBudgetBase + 0.005)) {
      const over = totalActualBase - effectiveBudgetBase;
      const overPct = ((totalActualBase - effectiveBudgetBase) / effectiveBudgetBase) * 100;
      alerts.push({
        key: `overall:critical:${Math.round(spentPct)}`,
        severity: 'critical',
        scope: 'overall',
        title: config.customBudgetCap !== null ? 'Overall budget cap exceeded' : 'Total estimated budget exceeded',
        detail: `${spentPct.toFixed(1)}% of planned budget spent`,
        amountDeltaBase: over,
        pct: overPct,
      });
    } else if (spentPct >= config.warningThresholdPct) {
      alerts.push({
        key: `overall:warning:${Math.round(spentPct)}`,
        severity: 'warning',
        scope: 'overall',
        title: 'Approaching total budget threshold',
        detail: `${spentPct.toFixed(1)}% spent (alert set at ${config.warningThresholdPct}%)`,
        amountDeltaBase: remainingBudgetBase,
        pct: spentPct,
      });
    }

    if (
      totalActualBase <= effectiveBudgetBase &&
      projectedTotalBase > budgetWithContingencyBase + 0.005 &&
      pendingEstimateBase > 0
    ) {
      const overProj = projectedTotalBase - effectiveBudgetBase;
      alerts.push({
        key: `projected:warning:${Math.round(projectedVariancePct)}`,
        severity: 'warning',
        scope: 'projected',
        title: 'Projected total exceeds budget + contingency',
        detail: `Actual spend plus unpurchased estimates is +${projectedVariancePct.toFixed(1)}% above planned budget`,
        amountDeltaBase: overProj,
        pct: projectedVariancePct,
      });
    }
  }

  // Category alerts
  for (const [cat, stats] of categoryMap.entries()) {
    if (stats.estimatedBase <= 0) continue;
    const catPct = (stats.actualBase / stats.estimatedBase) * 100;
    const delta = stats.actualBase - stats.estimatedBase;
    if (delta > 0.005 && catPct > config.criticalThresholdPct) {
      alerts.push({
        key: `cat:critical:${cat}`,
        severity: 'critical',
        scope: 'category',
        title: `${cat} is over estimate`,
        detail: `${catPct.toFixed(0)}% of category estimate used`,
        amountDeltaBase: delta,
        pct: catPct - 100,
        category: cat,
      });
    } else if (stats.actualBase > 0 && catPct >= config.warningThresholdPct) {
      alerts.push({
        key: `cat:warning:${cat}`,
        severity: 'warning',
        scope: 'category',
        title: `${cat} is nearing estimate`,
        detail: `${catPct.toFixed(0)}% of category estimate used`,
        amountDeltaBase: stats.estimatedBase - stats.actualBase,
        pct: catPct,
        category: cat,
      });
    }
  }

  // Individual material overrun alerts
  for (const mat of materials) {
    const est = Math.max(0, Number(mat.estimatedCost) || 0);
    const linked = actualByMaterial.get(mat.id);
    if (!linked || est <= 0) continue;
    const delta = linked.totalBase - est;
    if (delta <= 0.005) continue;
    const overPct = (delta / est) * 100;
    if (overPct >= config.itemOverrunThresholdPct) {
      alerts.push({
        key: `mat:over:${mat.id}`,
        severity: overPct >= Math.max(15, config.itemOverrunThresholdPct * 2) ? 'critical' : 'warning',
        scope: 'material',
        title: `${mat.item} exceeded estimate`,
        detail: `+${overPct.toFixed(1)}% above planned cost (${mat.category})`,
        amountDeltaBase: delta,
        pct: overPct,
        category: mat.category,
        materialId: mat.id,
      });
    }
  }

  // Unbudgeted extras notice
  if (unbudgetedActualBase > 0.005) {
    const sharePct = effectiveBudgetBase > 0 ? (unbudgetedActualBase / effectiveBudgetBase) * 100 : 100;
    alerts.push({
      key: `unbudgeted:${unbudgetedCount}`,
      severity: sharePct >= Math.max(10, config.itemOverrunThresholdPct) ? 'warning' : 'info',
      scope: 'unbudgeted',
      title: `Unbudgeted expenses recorded (${unbudgetedCount})`,
      detail: `${sharePct.toFixed(1)}% of planned budget not linked to a material line item`,
      amountDeltaBase: unbudgetedActualBase,
      pct: sharePct,
    });
  }

  const severityRank: Record<BudgetAlertSeverity, number> = { critical: 0, warning: 1, info: 2 };
  alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || Math.abs(b.amountDeltaBase) - Math.abs(a.amountDeltaBase));

  const dismissedSet = new Set(config.dismissedAlertKeys || []);
  const activeAlerts = alerts.filter((a) => !dismissedSet.has(a.key));

  return {
    config,
    totalEstimatedBase,
    effectiveBudgetBase,
    budgetWithContingencyBase,
    totalActualBase,
    remainingBudgetBase,
    spentPct,
    pendingEstimateBase,
    trackedEstimateBase,
    trackedActualBase,
    unbudgetedActualBase,
    unbudgetedCount,
    projectedTotalBase,
    projectedVarianceBase,
    projectedVariancePct,
    actualByMaterial,
    categoryMap,
    alerts,
    activeAlerts,
  };
}

export interface ProjectIdea {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  sourceUrl?: string;
  credit?: string;
  searchQuery?: string;
  source?: 'ai-web' | 'user' | 'curated';
  tags: string[];
  createdAt?: string;
}

export type ResearchTemplatePreset = 'howto-101' | 'skill-md' | 'reference-brief' | 'custom';
export type DistillationMode = 'concise' | 'detailed' | 'structured';

export interface LocalInstructionProfile {
  id: string;
  name: string;
  description: string;
  model?: string;
  systemInstruction: string;
  defaultTemplate: ResearchTemplatePreset;
  defaultTags: string[];
  distillationMode: DistillationMode;
  updatedAt: string;
}

export interface ResearchSection {
  heading: string;
  content: string;
  bullets?: string[];
}

export interface ResearchGuide {
  id: string;
  title: string;
  url: string;
  tags: string[];
  criteria: string[];
  template: ResearchTemplatePreset;
  overview: string;
  sections: ResearchSection[];
  howToSteps?: string[];
  ambiguousNotes?: string[];
  markdown: string;
  sourceExcerpt?: string;
  cachedText?: string;
  cachedAt?: string;
  crawledUrls?: string[];
  sourceType: 'url' | 'paste' | 'distillation';
  distilledFromIds?: string[];
  instructionProfileId?: string;
  instructionProfileName?: string;
  engineUsed: 'ollama' | 'gemini';
  modelUsed?: string;
  createdAt: string;
  updatedAt: string;
}

export type RiskSeverity = 'Low' | 'Medium' | 'High' | 'Critical';
export type RiskStatus = 'Open' | 'Mitigating' | 'Resolved';

export interface ProjectRisk {
  id: string;
  title: string;
  description?: string;
  severity: RiskSeverity;
  status: RiskStatus;
  category?: string;
  mitigation?: string;
  owner?: string;
  dueDate?: string; // YYYY-MM-DD
  linkedMilestoneId?: string; // References GanttItem.id in project.timeline.items
  createdAt: string;
  updatedAt: string;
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
  completedGuideSteps?: number[];
  tipsAndPitfalls: string[];
  
  // Dynamic structured tables
  components: ProjectComponent[];
  plants?: ProjectComponent[]; // alias
  materials: MaterialItem[];
  maintenanceTasks: MaintenanceTask[];
  expenses?: ExpenseEntry[];
  risks?: ProjectRisk[];

  // Optional visual spatial layout, Gantt timeline & budget configuration
  layout?: ProjectLayout;
  timeline?: ProjectTimeline;
  budgetConfig?: ProjectBudgetConfig;
  
  // Citations, Ideas & Web Research Guides
  citations: Citation[];
  ideas: ProjectIdea[];
  researchDocs?: ResearchGuide[];

  // Work & progress documentation photos
  workPhotos?: ProjectWorkPhoto[];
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
