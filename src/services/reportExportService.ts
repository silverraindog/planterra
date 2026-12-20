import { jsPDF } from 'jspdf';
import {
  Project,
  CurrencyCode,
  getTaskStatus,
  normalizeBudgetConfig,
  expenseAmountInBase,
  computeBudgetSummaryAndAlerts,
  isBudgetEnabled,
} from '../types/project';
import { APP_VERSION, getGitHubUrls } from './githubService';
import { formatMoney } from './currencyService';

export interface ReportCurrencyContext {
  displayCurrency?: CurrencyCode;
  exchangeRate?: number; // 1 baseCurrency = exchangeRate displayCurrency
  locale?: string;
}

export interface ExportOptions {
  includeSummary: boolean;
  includeGuide: boolean;
  includeComponents: boolean;
  includeMaterials: boolean;
  includeExpenses: boolean;
  includeMaintenance: boolean;
  includeRisks: boolean;
  includePhotos: boolean;
  includeCitations: boolean;
}

export const defaultExportOptions: ExportOptions = {
  includeSummary: true,
  includeGuide: true,
  includeComponents: true,
  includeMaterials: true,
  includeExpenses: true,
  includeMaintenance: true,
  includeRisks: true,
  includePhotos: true,
  includeCitations: true,
};

export interface ReleaseNotesOptions {
  versionTag: string;
  previousTag: string;
  releaseTitle: string;
  highlights: string;
  breakingChanges: string;
  isPrerelease: boolean;
  includeChangeSummary: boolean;
  includeProgressMetrics: boolean;
  includeDownloads: boolean;
  includeCompareLink: boolean;
  includeChecklist: boolean;
}

export function createDefaultReleaseNotesOptions(project: Project, previousTag = ''): ReleaseNotesOptions {
  const versionTag = `v${APP_VERSION}`;
  return {
    versionTag,
    previousTag,
    releaseTitle: `${project.name} ${versionTag}`,
    highlights: '',
    breakingChanges: '',
    isPrerelease: versionTag.includes('-'),
    includeChangeSummary: true,
    includeProgressMetrics: true,
    includeDownloads: true,
    includeCompareLink: true,
    includeChecklist: false,
  };
}

export interface ProjectReleaseSnapshot {
  tag: string;
  savedAt: string;
  summary: string;
  dimensions: string;
  location: string;
  guideCount: number;
  guideHash: string;
  components: Array<{ id: string; name: string; ready: boolean }>;
  materials: Array<{ id: string; item: string; estimatedCost: number; purchased: boolean }>;
  tasks: Array<{ id: string; title: string; status: 'todo' | 'in_progress' | 'completed' }>;
  expenseIds: string[];
  expenseTotalBase: number;
  workPhotoCount: number;
  citationCount: number;
  layoutMarkerCount: number;
  riskCount?: number;
}

export interface ReleaseChangeGroups {
  hasBaseline: boolean;
  baselineTag?: string;
  baselineSavedAt?: string;
  added: string[];
  changed: string[];
  completed: string[];
  removed: string[];
  metrics: {
    componentsReady: number;
    componentsTotal: number;
    materialsAcquired: number;
    materialsTotal: number;
    tasksCompleted: number;
    tasksInProgress: number;
    tasksTotal: number;
    estimatedBudget: number;
    actualSpend: number;
    baseCurrency: string;
    expenseCount: number;
    photoCount: number;
    citationCount: number;
    openRiskCount: number;
    budgetEnabled: boolean;
  };
}

const SNAPSHOTS_STORAGE_KEY = 'planterra_release_snapshots_v1';

function simpleHash(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) | 0;
  }
  return String(h);
}

export function createProjectSnapshot(project: Project, tag: string): ProjectReleaseSnapshot {
  const budgetCfg = normalizeBudgetConfig(project.budgetConfig);
  const expenses = project.expenses || [];
  const expenseTotalBase = expenses.reduce((sum, e) => sum + expenseAmountInBase(e, budgetCfg.baseCurrency), 0);
  const components = project.components || project.plants || [];
  const materials = project.materials || [];
  const tasks = project.maintenanceTasks || [];
  const guide = project.constructionGuide || [];

  return {
    tag: tag.trim() || `v${APP_VERSION}`,
    savedAt: new Date().toISOString(),
    summary: project.summary || '',
    dimensions: project.dimensions || '',
    location: project.location || '',
    guideCount: guide.length,
    guideHash: simpleHash(guide.join('\n')),
    components: components.map((c) => ({
      id: c.id,
      name: c.name,
      ready: Boolean(c.isReadyOrInstalled || (c as any).isPlanted),
    })),
    materials: materials.map((m) => ({
      id: m.id,
      item: m.item,
      estimatedCost: Number(m.estimatedCost) || 0,
      purchased: Boolean(m.purchased),
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: getTaskStatus(t),
    })),
    expenseIds: expenses.map((e) => e.id),
    expenseTotalBase: Number(expenseTotalBase.toFixed(2)),
    workPhotoCount: (project.workPhotos || []).length,
    citationCount: (project.citations || []).length,
    layoutMarkerCount: project.layout?.markers?.length || 0,
    riskCount: (project.risks || []).length,
  };
}

function readAllSnapshots(): Record<string, ProjectReleaseSnapshot> {
  try {
    const raw = localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadProjectReleaseSnapshot(projectId: string): ProjectReleaseSnapshot | null {
  const all = readAllSnapshots();
  const snap = all[projectId];
  return snap && typeof snap === 'object' && typeof snap.tag === 'string' ? snap : null;
}

export function saveProjectReleaseSnapshot(project: Project, tag: string): ProjectReleaseSnapshot {
  const snapshot = createProjectSnapshot(project, tag);
  try {
    const all = readAllSnapshots();
    all[project.id] = snapshot;
    localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
  return snapshot;
}

export function clearProjectReleaseSnapshot(projectId: string): void {
  try {
    const all = readAllSnapshots();
    delete all[projectId];
    localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
}

export function computeReleaseChanges(
  project: Project,
  baseline: ProjectReleaseSnapshot | null
): ReleaseChangeGroups {
  const trackCosts = isBudgetEnabled(project);
  const budgetCfg = normalizeBudgetConfig(project.budgetConfig);
  const components = project.components || project.plants || [];
  const materials = project.materials || [];
  const tasks = project.maintenanceTasks || [];
  const expenses = project.expenses || [];
  const estimatedBudget = trackCosts ? materials.reduce((sum, m) => sum + Math.max(0, Number(m.estimatedCost) || 0), 0) : 0;
  const actualSpend = trackCosts ? expenses.reduce((sum, e) => sum + expenseAmountInBase(e, budgetCfg.baseCurrency), 0) : 0;

  const metrics: ReleaseChangeGroups['metrics'] = {
    componentsReady: components.filter((c) => c.isReadyOrInstalled || (c as any).isPlanted).length,
    componentsTotal: components.length,
    materialsAcquired: materials.filter((m) => m.purchased).length,
    materialsTotal: materials.length,
    tasksCompleted: tasks.filter((t) => getTaskStatus(t) === 'completed').length,
    tasksInProgress: tasks.filter((t) => getTaskStatus(t) === 'in_progress').length,
    tasksTotal: tasks.length,
    estimatedBudget,
    actualSpend,
    baseCurrency: budgetCfg.baseCurrency,
    expenseCount: trackCosts ? expenses.length : 0,
    photoCount: (project.workPhotos || []).length,
    citationCount: (project.citations || []).length,
    openRiskCount: (project.risks || []).filter((r) => r.status !== 'Resolved').length,
    budgetEnabled: trackCosts,
  };

  const added: string[] = [];
  const changed: string[] = [];
  const completed: string[] = [];
  const removed: string[] = [];

  if (!baseline) {
    if (project.constructionGuide?.length) {
      added.push(`Structured ${project.constructionGuide.length}-phase construction guide for **${project.name}**`);
    }
    if (components.length > 0) {
      added.push(`Tracked ${components.length} technical component${components.length === 1 ? '' : 's'} (${metrics.componentsReady} ready/installed)`);
    }
    if (materials.length > 0) {
      added.push(`Bill of materials with ${materials.length} item${materials.length === 1 ? '' : 's'} (${metrics.materialsAcquired} acquired)`);
    }
    if (trackCosts && expenses.length > 0) {
      added.push(`Logged ${expenses.length} expense entr${expenses.length === 1 ? 'y' : 'ies'} totaling ${actualSpend.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${budgetCfg.baseCurrency}`);
    }
    if (metrics.photoCount > 0) {
      added.push(`Attached ${metrics.photoCount} work progress photo${metrics.photoCount === 1 ? '' : 's'}`);
    }
    if (metrics.citationCount > 0) {
      added.push(`Grounded with ${metrics.citationCount} research citation${metrics.citationCount === 1 ? '' : 's'}`);
    }
    if (metrics.tasksCompleted > 0) {
      completed.push(`${metrics.tasksCompleted} of ${metrics.tasksTotal} maintenance task${metrics.tasksTotal === 1 ? '' : 's'} completed`);
    }
    if (metrics.materialsAcquired > 0) {
      completed.push(`Acquired ${metrics.materialsAcquired} of ${metrics.materialsTotal} bill-of-materials item${metrics.materialsTotal === 1 ? '' : 's'}`);
    }
    if (metrics.componentsReady > 0) {
      completed.push(`${metrics.componentsReady} of ${metrics.componentsTotal} component${metrics.componentsTotal === 1 ? '' : 's'} marked ready/installed`);
    }

    return { hasBaseline: false, added, changed, completed, removed, metrics };
  }

  // Diff Components
  const prevCompMap = new Map(baseline.components.map((c) => [c.id, c]));
  const currCompMap = new Map(components.map((c) => [c.id, c]));
  for (const c of components) {
    const isReady = Boolean(c.isReadyOrInstalled || (c as any).isPlanted);
    const prev = prevCompMap.get(c.id);
    if (!prev) {
      added.push(`Component added: **${c.name}**${isReady ? ' (ready)' : ''}`);
    } else {
      if (prev.name !== c.name) {
        changed.push(`Component renamed: "${prev.name}" → **${c.name}**`);
      }
      if (!prev.ready && isReady) {
        completed.push(`Component ready/installed: **${c.name}**`);
      } else if (prev.ready && !isReady) {
        changed.push(`Component reopened: **${c.name}** (pending)`);
      }
    }
  }
  for (const prev of baseline.components) {
    if (!currCompMap.has(prev.id)) {
      removed.push(`Component removed: ${prev.name}`);
    }
  }

  // Diff Materials
  const prevMatMap = new Map(baseline.materials.map((m) => [m.id, m]));
  const currMatMap = new Map(materials.map((m) => [m.id, m]));
  for (const m of materials) {
    const prev = prevMatMap.get(m.id);
    if (!prev) {
      added.push(
        trackCosts
          ? `Material added: **${m.item}** (est. ${budgetCfg.baseCurrency} ${Number(m.estimatedCost || 0).toLocaleString()})`
          : `Material added: **${m.item}**`
      );
    } else {
      if (!prev.purchased && m.purchased) {
        completed.push(`Material acquired: **${m.item}**`);
      } else if (prev.purchased && !m.purchased) {
        changed.push(`Material marked unpurchased: **${m.item}**`);
      }
      if (trackCosts && Math.abs((prev.estimatedCost || 0) - (Number(m.estimatedCost) || 0)) > 0.01) {
        changed.push(`Material estimate updated for **${m.item}**: ${prev.estimatedCost.toLocaleString()} → ${Number(m.estimatedCost || 0).toLocaleString()} ${budgetCfg.baseCurrency}`);
      }
    }
  }
  for (const prev of baseline.materials) {
    if (!currMatMap.has(prev.id)) {
      removed.push(`Material removed: ${prev.item}`);
    }
  }

  // Diff Maintenance Tasks
  const prevTaskMap = new Map(baseline.tasks.map((t) => [t.id, t]));
  const currTaskMap = new Map(tasks.map((t) => [t.id, t]));
  const statusLabel = (s: 'todo' | 'in_progress' | 'completed') =>
    s === 'completed' ? 'Completed' : s === 'in_progress' ? 'In Progress' : 'To Do';
  for (const t of tasks) {
    const st = getTaskStatus(t);
    const prev = prevTaskMap.get(t.id);
    if (!prev) {
      added.push(`Task added: **${t.title}** (${t.season}, ${statusLabel(st)})`);
    } else if (prev.status !== st) {
      if (st === 'completed') {
        completed.push(`Task completed: **${t.title}**`);
      } else {
        changed.push(`Task status updated: **${t.title}** (${statusLabel(prev.status)} → ${statusLabel(st)})`);
      }
    }
  }
  for (const prev of baseline.tasks) {
    if (!currTaskMap.has(prev.id)) {
      removed.push(`Task removed: ${prev.title}`);
    }
  }

  // Diff Expenses
  if (trackCosts) {
    const prevExpSet = new Set(baseline.expenseIds);
    const newExpenses = expenses.filter((e) => !prevExpSet.has(e.id));
    if (newExpenses.length > 0) {
      const newTotal = newExpenses.reduce((sum, e) => sum + expenseAmountInBase(e, budgetCfg.baseCurrency), 0);
      added.push(`Logged ${newExpenses.length} new expense${newExpenses.length === 1 ? '' : 's'} (+${newTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${budgetCfg.baseCurrency})`);
    }
    const deletedExpenseCount = baseline.expenseIds.filter((id) => !expenses.some((e) => e.id === id)).length;
    if (deletedExpenseCount > 0) {
      removed.push(`Removed ${deletedExpenseCount} expense entr${deletedExpenseCount === 1 ? 'y' : 'ies'}`);
    }
  }

  // Diff Photos, Citations, Guide, Metadata, Layout
  const photoDelta = metrics.photoCount - baseline.workPhotoCount;
  if (photoDelta > 0) added.push(`Added ${photoDelta} work progress photo${photoDelta === 1 ? '' : 's'}`);
  else if (photoDelta < 0) removed.push(`Removed ${Math.abs(photoDelta)} work progress photo${Math.abs(photoDelta) === 1 ? '' : 's'}`);

  const citationDelta = metrics.citationCount - baseline.citationCount;
  if (citationDelta > 0) added.push(`Added ${citationDelta} research citation${citationDelta === 1 ? '' : 's'}`);
  else if (citationDelta < 0) removed.push(`Removed ${Math.abs(citationDelta)} research citation${Math.abs(citationDelta) === 1 ? '' : 's'}`);

  const currGuide = project.constructionGuide || [];
  if (simpleHash(currGuide.join('\n')) !== baseline.guideHash) {
    changed.push(`Updated construction guide (${baseline.guideCount} → ${currGuide.length} phases)`);
  }
  if (baseline.summary !== (project.summary || '')) {
    changed.push('Revised executive summary');
  }
  if (baseline.dimensions !== (project.dimensions || '')) {
    changed.push(`Updated project dimensions: "${baseline.dimensions || 'Unset'}" → "${project.dimensions || 'Unset'}"`);
  }
  if (baseline.location !== (project.location || '')) {
    changed.push(`Updated project location: "${baseline.location || 'Unset'}" → "${project.location || 'Unset'}"`);
  }
  const markerDelta = (project.layout?.markers?.length || 0) - baseline.layoutMarkerCount;
  if (markerDelta > 0) added.push(`Added ${markerDelta} spatial layout marker${markerDelta === 1 ? '' : 's'}`);
  else if (markerDelta < 0) removed.push(`Removed ${Math.abs(markerDelta)} spatial layout marker${Math.abs(markerDelta) === 1 ? '' : 's'}`);

  return {
    hasBaseline: true,
    baselineTag: baseline.tag,
    baselineSavedAt: baseline.savedAt,
    added,
    changed,
    completed,
    removed,
    metrics,
  };
}

export function generateGitHubReleaseNotes(
  project: Project,
  rnOptions: ReleaseNotesOptions,
  changes: ReleaseChangeGroups,
  githubRepo = ''
): string {
  const tag = rnOptions.versionTag.trim() || `v${APP_VERSION}`;
  const cleanVer = tag.replace(/^v/i, '').replace(/\+/g, '-');
  const title = rnOptions.releaseTitle.trim() || `${project.name} ${tag}`;
  const gh = getGitHubUrls(githubRepo);
  const dateStr = new Date().toISOString().slice(0, 10);

  let md = `## ${title}\n\n`;
  if (rnOptions.isPrerelease) {
    md += `> **Pre-release** — Early preview build (${tag}). Please verify checksums before installing.\n\n`;
  }
  md += `**Project:** ${project.name}  \n`;
  md += `**Domain:** ${project.category} · **Location:** ${project.location} (${project.hemisphere} Hemisphere)  \n`;
  md += `**Release Date:** ${dateStr} · **Version:** \`${tag}\``;
  if (changes.hasBaseline && changes.baselineTag) {
    md += ` (since \`${changes.baselineTag}\`)`;
  }
  md += `\n\n`;

  const highlightsLines = rnOptions.highlights
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (highlightsLines.length > 0) {
    md += `### Highlights\n\n`;
    highlightsLines.forEach((line) => {
      md += line.startsWith('-') || line.startsWith('*') ? `${line}\n` : `- ${line}\n`;
    });
    md += `\n`;
  }

  const breakingLines = rnOptions.breakingChanges
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (breakingLines.length > 0) {
    md += `### Breaking Changes & Important Notes\n\n`;
    breakingLines.forEach((line) => {
      md += line.startsWith('-') || line.startsWith('*') ? `${line}\n` : `- ${line}\n`;
    });
    md += `\n`;
  }

  if (rnOptions.includeChangeSummary) {
    md += `### What's Changed\n\n`;
    const totalEntries =
      changes.added.length + changes.changed.length + changes.completed.length + changes.removed.length;

    if (totalEntries === 0) {
      md += `- No project changes detected since baseline \`${changes.baselineTag || 'snapshot'}\`.\n\n`;
    } else {
      if (changes.added.length > 0) {
        md += `#### Added\n`;
        changes.added.forEach((item) => { md += `- ${item}\n`; });
        md += `\n`;
      }
      if (changes.completed.length > 0) {
        md += `#### Completed\n`;
        changes.completed.forEach((item) => { md += `- ${item}\n`; });
        md += `\n`;
      }
      if (changes.changed.length > 0) {
        md += `#### Updated\n`;
        changes.changed.forEach((item) => { md += `- ${item}\n`; });
        md += `\n`;
      }
      if (changes.removed.length > 0) {
        md += `#### Removed\n`;
        changes.removed.forEach((item) => { md += `- ${item}\n`; });
        md += `\n`;
      }
    }
  }

  if (rnOptions.includeProgressMetrics) {
    const m = changes.metrics;
    const matPct = m.materialsTotal > 0 ? Math.round((m.materialsAcquired / m.materialsTotal) * 100) : 0;
    const taskPct = m.tasksTotal > 0 ? Math.round((m.tasksCompleted / m.tasksTotal) * 100) : 0;
    md += `### Project Snapshot\n\n`;
    md += `| Metric | Current Status |\n`;
    md += `|:---|:---|\n`;
    md += `| Components Ready | ${m.componentsReady} / ${m.componentsTotal} |\n`;
    md += `| Materials Acquired | ${m.materialsAcquired} / ${m.materialsTotal} (${matPct}%) |\n`;
    md += `| Maintenance Tasks | ${m.tasksCompleted} completed, ${m.tasksInProgress} in progress / ${m.tasksTotal} total (${taskPct}%) |\n`;
    if (m.budgetEnabled) {
      md += `| Estimated Budget | ${m.estimatedBudget.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${m.baseCurrency} |\n`;
      md += `| Actual Spend Logged | ${m.actualSpend.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${m.baseCurrency} (${m.expenseCount} entries) |\n`;
    }
    md += `| Work Photos & Citations | ${m.photoCount} photos · ${m.citationCount} citations |\n\n`;
  }

  if (rnOptions.includeDownloads) {
    md += `### Downloads & Packages\n\n`;
    md += `- **macOS (Universal)**: \`planterra-${cleanVer}.dmg\` disk image and \`planterra-${cleanVer}-universal.app.tar.gz\` archive\n`;
    md += `- **Windows (x64)**: \`planterra-${cleanVer}-setup.exe\` and \`planterra-${cleanVer}-x64.msi\` installers\n`;
    md += `- **Linux (x64)**: \`planterra-${cleanVer}.AppImage\`, \`planterra_${cleanVer}_amd64.deb\`, and \`planterra-${cleanVer}-1.x86_64.rpm\` packages\n`;
    md += `- **Web / Server Archive**: \`planterra-web-${tag}.tar.gz\`\n`;
    md += `- **Checksums**: \`SHA256SUMS.txt\`\n\n`;
    if (gh) {
      md += `**Container Image (GitHub Packages):**\n`;
      md += `\`\`\`bash\ndocker pull ${gh.imageRef}:${cleanVer}\n\`\`\`\n\n`;
      md += `**All Assets:** [View ${tag} Release on GitHub](${gh.releasesUrl})\n\n`;
    }
  }

  if (rnOptions.includeChecklist) {
    md += `### Release Verification Checklist\n\n`;
    md += `- [x] Project version bumped to \`${tag}\`\n`;
    md += `- [ ] Desktop installers verified (Windows, macOS, Linux)\n`;
    md += `- [ ] Container image pulled & smoke-tested\n`;
    md += `- [ ] \`SHA256SUMS.txt\` verified against downloaded artifacts\n\n`;
  }

  if (rnOptions.includeCompareLink && gh && rnOptions.previousTag.trim()) {
    const prev = rnOptions.previousTag.trim();
    md += `**Full Changelog:** [\`${prev}...${tag}\`](${gh.compareUrl(prev, tag)})\n\n`;
  }

  md += `---\n`;
  md += `*Release notes generated by PlanTerra*\n`;
  return md;
}

export function downloadReleaseNotesMarkdown(
  project: Project,
  rnOptions: ReleaseNotesOptions,
  changes: ReleaseChangeGroups,
  githubRepo = ''
): void {
  const content = generateGitHubReleaseNotes(project, rnOptions, changes, githubRepo);
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const safeTag = (rnOptions.versionTag.trim() || `v${APP_VERSION}`).replace(/[^a-zA-Z0-9._-]+/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_release_notes_${safeTag}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Currency Formatting Helper (never hardcodes '$')
// ---------------------------------------------------------------------------
function resolveReportFormatter(project: Project, currencyCtx?: ReportCurrencyContext) {
  const budgetCfg = normalizeBudgetConfig(project.budgetConfig);
  const baseCurrency = budgetCfg.baseCurrency;
  const displayCurrency: CurrencyCode = currencyCtx?.displayCurrency || baseCurrency;
  const rate =
    displayCurrency === baseCurrency
      ? 1
      : typeof currencyCtx?.exchangeRate === 'number' && Number.isFinite(currencyCtx.exchangeRate) && currencyCtx.exchangeRate > 0
        ? currencyCtx.exchangeRate
        : 1;
  const effectiveCurrency: CurrencyCode =
    displayCurrency !== baseCurrency && rate === 1 && !(currencyCtx?.exchangeRate && currencyCtx.exchangeRate > 0)
      ? baseCurrency
      : displayCurrency;
  const locale = currencyCtx?.locale;

  return {
    baseCurrency,
    effectiveCurrency,
    rate,
    locale,
    formatBase: (amountBase: number, opts?: { whole?: boolean }) =>
      formatMoney((Number(amountBase) || 0) * rate, effectiveCurrency, {
        whole: opts?.whole,
        locale,
      }),
    formatIn: (amount: number, code: CurrencyCode, opts?: { whole?: boolean }) =>
      formatMoney(Number(amount) || 0, code, { whole: opts?.whole, locale }),
  };
}

function detectImageFormat(dataUrl: string): 'JPEG' | 'PNG' | 'WEBP' | null {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,/i.exec(dataUrl);
  if (!match) return null;
  const sub = match[1].toLowerCase();
  if (sub === 'jpg' || sub === 'jpeg') return 'JPEG';
  if (sub === 'png') return 'PNG';
  if (sub === 'webp') return 'WEBP';
  return null;
}

// ---------------------------------------------------------------------------
// 1. Markdown Generator
// ---------------------------------------------------------------------------
export function generateMarkdownReport(
  project: Project,
  options: ExportOptions = defaultExportOptions,
  currencyCtx?: ReportCurrencyContext
): string {
  const trackCosts = isBudgetEnabled(project);
  const componentsList = project.components || project.plants || [];
  const expenses = project.expenses || [];
  const risks = project.risks || [];
  const workPhotos = project.workPhotos || [];
  const expensePhotos = trackCosts ? expenses.filter((e) => Boolean(e.workPhotoUrl)) : [];
  const receiptPhotos = trackCosts ? expenses.filter((e) => Boolean(e.receiptImageUrl)) : [];
  const money = resolveReportFormatter(project, currencyCtx);
  const budgetSummary = computeBudgetSummaryAndAlerts(project.materials || [], expenses, project.budgetConfig);
  const purchasedCost = (project.materials || []).filter((m) => m.purchased).reduce((sum, m) => sum + (m.estimatedCost || 0), 0);

  const milestoneMap = new Map((project.timeline?.items || []).map((item) => [item.id, item]));
  const materialMap = new Map((project.materials || []).map((m) => [m.id, m.item]));

  let md = `# PlanTerra Project Blueprint: ${project.name}\n\n`;
  md += `> **Domain / Category:** ${project.category}  \n`;
  md += `> **Location & Timezone:** ${project.location} (${project.timezone}, ${project.hemisphere} Hemisphere)  \n`;
  md += `> **Environmental Rating:** ${project.hardinessZoneOrClimate || 'Standard Climate'}  \n`;
  md += `> **Dimensions / Scale:** ${project.dimensions}  \n`;
  md += `> **Operating Medium:** ${project.primaryMedium}  \n`;
  if (trackCosts) {
    md += `> **Reporting Currency:** ${money.effectiveCurrency}${money.effectiveCurrency !== money.baseCurrency ? ` (converted from ${money.baseCurrency})` : ''}  \n`;
  }
  md += `> **Generated:** ${new Date(project.createdAt).toLocaleDateString()}  \n\n`;
  md += `---\n\n`;

  let sectionNum = 1;

  if (options.includeSummary) {
    md += `## ${sectionNum++}. Executive Summary & Design Philosophy\n\n`;
    md += `${project.summary}\n\n`;
  }

  if (options.includeGuide && project.constructionGuide?.length > 0) {
    md += `## ${sectionNum++}. Phased Implementation & Construction Guide\n\n`;
    project.constructionGuide.forEach((step, idx) => {
      md += `${idx + 1}. **Phase ${idx + 1}:** ${step}\n`;
    });
    md += `\n`;

    if (project.tipsAndPitfalls?.length > 0) {
      md += `### Critical Tips & Safety Warnings\n\n`;
      project.tipsAndPitfalls.forEach((tip) => {
        md += `- ⚠️ ${tip}\n`;
      });
      md += `\n`;
    }
  }

  if (options.includeComponents && componentsList.length > 0) {
    md += `## ${sectionNum++}. Components, Flora & Technical Specifications\n\n`;
    md += `| Item / Spec | Classification | Timing / Phase | Specifications | Spacing / Qty | Status |\n`;
    md += `|:---|:---|:---|:---|:---|:---:|\n`;
    componentsList.forEach((c) => {
      const isDone = c.isReadyOrInstalled || (c as any).isPlanted ? '✅ Ready' : '⏳ Pending';
      const timing = c.primaryWindowOrPhase || (c as any).indoorSowWindow || 'Active';
      const spec = c.specifications || (c as any).sunlight || 'Standard';
      const spacing = c.spacingOrQuantity || (c as any).spacing || '1';
      md += `| **${c.name}** | ${c.type} | ${timing} | ${spec} | ${spacing} | ${isDone} |\n`;
    });
    md += `\n`;
  }

  if (options.includeMaterials && project.materials?.length > 0) {
    md += `## ${sectionNum++}. Bill of Materials${trackCosts ? ' & Estimated Budget' : ''}\n\n`;
    if (trackCosts) {
      md += `| Item Description | Category | Quantity | Est. Cost (${money.effectiveCurrency}) | Status | Supplier |\n`;
      md += `|:---|:---|:---|:---:|:---:|:---|\n`;
      project.materials.forEach((m) => {
        const status = m.purchased ? '✅ Acquired' : '⚪ Needed';
        md += `| **${m.item}** | ${m.category} | ${m.quantity} | ${money.formatBase(m.estimatedCost)} | ${status} | ${m.supplierOrSource || 'Local Supply'} |\n`;
      });
      md += `\n`;
      md += `**Budget Summary (${money.effectiveCurrency}):**\n`;
      md += `- **Total Estimated Expenditure:** ${money.formatBase(budgetSummary.totalEstimatedBase)}\n`;
      if (budgetSummary.config.customBudgetCap !== null) {
        md += `- **Custom Budget Cap:** ${money.formatBase(budgetSummary.config.customBudgetCap)}\n`;
      }
      md += `- **Total Acquired / Invested (BOM):** ${money.formatBase(purchasedCost)} (${budgetSummary.totalEstimatedBase > 0 ? Math.round((purchasedCost / budgetSummary.totalEstimatedBase) * 100) : 0}%)\n\n`;
    } else {
      md += `| Item Description | Category | Quantity | Status | Supplier |\n`;
      md += `|:---|:---|:---|:---:|:---|\n`;
      project.materials.forEach((m) => {
        const status = m.purchased ? '✅ Acquired' : '⚪ Needed';
        md += `| **${m.item}** | ${m.category} | ${m.quantity} | ${status} | ${m.supplierOrSource || 'Local Supply'} |\n`;
      });
      md += `\n`;
    }
  }

  if (trackCosts && options.includeExpenses && expenses.length > 0) {
    md += `## ${sectionNum++}. Expenses Log & Budget Variance\n\n`;
    const variance = budgetSummary.effectiveBudgetBase - budgetSummary.totalActualBase;
    md += `- **Planned Budget:** ${money.formatBase(budgetSummary.effectiveBudgetBase)}\n`;
    md += `- **Actual Spend Logged:** ${money.formatBase(budgetSummary.totalActualBase)} (${budgetSummary.spentPct.toFixed(1)}% across ${expenses.length} entr${expenses.length === 1 ? 'y' : 'ies'})\n`;
    md += `- **Variance (${variance >= 0 ? 'Remaining' : 'Over Budget'}):** ${money.formatBase(Math.abs(variance))}\n\n`;
    md += `| Date | Description | Category | Linked Material | Vendor / Ref | Amount |\n`;
    md += `|:---|:---|:---|:---|:---|:---:|\n`;
    expenses.forEach((e) => {
      const amtBase = expenseAmountInBase(e, money.baseCurrency);
      const origNote = e.currency !== money.effectiveCurrency ? ` *(${money.formatIn(e.amount, e.currency)})*` : '';
      const matName = e.materialId ? (materialMap.get(e.materialId) || 'Linked') : 'Unbudgeted';
      const vendorRef = [e.vendor, e.receiptRef].filter(Boolean).join(' · ') || '—';
      md += `| ${e.date} | **${e.title}** | ${e.category} | ${matName} | ${vendorRef} | ${money.formatBase(amtBase)}${origNote} |\n`;
    });
    md += `\n`;
  }

  if (options.includeMaintenance && project.maintenanceTasks?.length > 0) {
    md += `## ${sectionNum++}. Seasonal Maintenance & Operational Protocol\n\n`;
    md += `| Season | Task | Frequency | Priority | Target Window | Status |\n`;
    md += `|:---|:---|:---|:---:|:---:|:---:|\n`;
    project.maintenanceTasks.forEach((t) => {
      const taskStatus = getTaskStatus(t);
      const status =
        taskStatus === 'completed'
          ? 'Completed'
          : taskStatus === 'in_progress'
            ? 'In Progress'
            : 'To Do';
      md += `| **${t.season}** | ${t.title} | ${t.frequency} | ${t.priority} | ${t.targetMonth || 'Seasonal'} | ${status} |\n`;
    });
    md += `\n`;
  }

  if (options.includeRisks && risks.length > 0) {
    md += `## ${sectionNum++}. Risks & Issues Log\n\n`;
    md += `| Severity | Status | Issue / Risk | Linked Milestone | Owner | Mitigation |\n`;
    md += `|:---:|:---:|:---|:---|:---|:---|\n`;
    risks.forEach((r) => {
      const ms = r.linkedMilestoneId ? milestoneMap.get(r.linkedMilestoneId) : undefined;
      const msText = ms ? `${ms.title} (${ms.endDate})` : '—';
      md += `| **${r.severity}** | ${r.status} | ${r.title} | ${msText} | ${r.owner || '—'} | ${r.mitigation || '—'} |\n`;
    });
    md += `\n`;
  }

  if (options.includePhotos && (workPhotos.length > 0 || expensePhotos.length > 0 || receiptPhotos.length > 0)) {
    md += `## ${sectionNum++}. Work Progress Photos & Attached Receipts\n\n`;
    if (workPhotos.length > 0 || expensePhotos.length > 0) {
      md += `### Work Progress Gallery (${workPhotos.length + expensePhotos.length})\n\n`;
      workPhotos.forEach((p) => {
        md += `- **${p.title}** (${p.date}${p.stageOrPhase ? ` · ${p.stageOrPhase}` : ''})${p.caption ? ` — ${p.caption}` : ''}\n`;
      });
      expensePhotos.forEach((e) => {
        md += `- **${e.title}** (${e.date} · Expense Delivery/Work Photo · ${e.category})\n`;
      });
      md += `\n`;
    }
    if (receiptPhotos.length > 0) {
      md += `### Attached Receipts (${receiptPhotos.length})\n\n`;
      receiptPhotos.forEach((e) => {
        const amtBase = expenseAmountInBase(e, money.baseCurrency);
        md += `- **${e.title}** — ${money.formatBase(amtBase)} (${e.date}${e.receiptRef ? ` · Ref: ${e.receiptRef}` : ''}${e.vendor ? ` · ${e.vendor}` : ''})\n`;
      });
      md += `\n`;
    }
    md += `*Embedded photo thumbnails and receipt scans are included in the PDF export.*\n\n`;
  }

  if (options.includeCitations && project.citations?.length > 0) {
    md += `## ${sectionNum++}. Research Citations & Grounded References\n\n`;
    project.citations.forEach((c) => {
      md += `- [**${c.title}**](${c.url}) — *${c.sourceEngine || 'Web Reference'}*\n`;
      if (c.snippet) {
        md += `  > ${c.snippet}\n`;
      }
    });
    md += `\n`;
  }

  md += `---\n`;
  md += `*Report generated by PlanTerra Project Architect (Rig.rs & Model Context Protocol)*\n`;
  return md;
}

// Download Markdown as file
export function downloadMarkdownReport(
  project: Project,
  options: ExportOptions = defaultExportOptions,
  currencyCtx?: ReportCurrencyContext
): void {
  const content = generateMarkdownReport(project, options, currencyCtx);
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_report.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// 2. Executive PDF Generator (jsPDF)
// ---------------------------------------------------------------------------
export async function downloadPdfReport(
  project: Project,
  options: ExportOptions = defaultExportOptions,
  currencyCtx?: ReportCurrencyContext
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const trackCosts = isBudgetEnabled(project);
  const money = resolveReportFormatter(project, currencyCtx);
  const expenses = trackCosts ? project.expenses || [] : [];
  const risks = project.risks || [];
  const workPhotos = project.workPhotos || [];
  const budgetSummary = computeBudgetSummaryAndAlerts(project.materials || [], expenses, project.budgetConfig);
  const milestoneMap = new Map((project.timeline?.items || []).map((item) => [item.id, item]));

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 45;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const renderFooter = () => {
    const pageNum = doc.getNumberOfPages();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text(`PlanTerra Project Architect • ${project.name}`, margin, pageHeight - 25);
    doc.text(`Page ${pageNum}`, pageWidth - margin - 35, pageHeight - 25);
  };

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - margin - 30) {
      doc.addPage();
      y = margin + 15;
      renderFooter();
    }
  };

  // --- Document Cover / Header Banner ---
  doc.setFillColor(28, 25, 23); // #1c1917
  doc.rect(margin, y, contentWidth, 68, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(16, 185, 129); // #10b981 emerald
  doc.text('PlanTerra', margin + 15, y + 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(214, 211, 209);
  doc.text('Universal Project Blueprint & Specification Report', margin + 15, y + 42);
  doc.text(
    `Generated: ${new Date().toLocaleDateString()}${trackCosts ? ` • Currency: ${money.effectiveCurrency}` : ''}`,
    margin + 15,
    y + 55
  );

  y += 85;

  // --- Project Title & Metadata ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(doc.splitTextToSize(project.name, contentWidth), margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  const metaText = `Category: ${project.category}   •   Location: ${project.location} (${project.timezone}, ${project.hemisphere})   •   Scale: ${project.dimensions}`;
  const metaLines = doc.splitTextToSize(metaText, contentWidth);
  doc.text(metaLines, margin, y);
  y += metaLines.length * 12 + 2;

  const subMeta = `Climate Rating: ${project.hardinessZoneOrClimate || 'Standard'}   •   Operating Medium: ${project.primaryMedium}`;
  const subMetaLines = doc.splitTextToSize(subMeta, contentWidth);
  doc.text(subMetaLines, margin, y);
  y += subMetaLines.length * 12 + 8;

  // Thin dividing line
  doc.setDrawColor(214, 211, 209);
  doc.setLineWidth(0.75);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  let sectionNum = 1;

  // --- Executive Summary ---
  if (options.includeSummary) {
    checkPageBreak(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Executive Summary`, margin, y);
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 51, 51);
    const summaryLines = doc.splitTextToSize(project.summary, contentWidth);
    summaryLines.forEach((line: string) => {
      checkPageBreak(12);
      doc.text(line, margin, y);
      y += 12;
    });
    y += 14;
  }

  // --- Phased Implementation Guide ---
  if (options.includeGuide && project.constructionGuide?.length > 0) {
    checkPageBreak(70);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Phased Execution & Construction Guide`, margin, y);
    y += 14;

    project.constructionGuide.forEach((step, idx) => {
      checkPageBreak(25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(`Phase ${idx + 1}:`, margin, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(60, 60, 60);
      const stepLines = doc.splitTextToSize(step, contentWidth - 45);
      stepLines.forEach((sLine: string, sIdx: number) => {
        checkPageBreak(11);
        doc.text(sLine, margin + 45, y + sIdx * 11);
      });
      y += stepLines.length * 11 + 6;
    });

    if (project.tipsAndPitfalls?.length > 0) {
      y += 6;
      checkPageBreak(40);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(180, 83, 9);
      doc.text('Important Technical Warnings & Pitfalls to Avoid:', margin, y);
      y += 12;

      project.tipsAndPitfalls.forEach((tip) => {
        const tipLines = doc.splitTextToSize(`• ${tip}`, contentWidth - 10);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(70, 70, 70);
        tipLines.forEach((tLine: string) => {
          checkPageBreak(11);
          doc.text(tLine, margin + 8, y);
          y += 11;
        });
      });
    }
    y += 14;
  }

  // --- Technical Components Inventory ---
  const componentsList = project.components || project.plants || [];
  if (options.includeComponents && componentsList.length > 0) {
    checkPageBreak(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Technical Components & Elements`, margin, y);
    y += 14;

    doc.setFillColor(245, 245, 244);
    doc.rect(margin, y, contentWidth, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(68, 64, 60);
    doc.text('Component Name', margin + 6, y + 12);
    doc.text('Type', margin + 170, y + 12);
    doc.text('Timing / Phase', margin + 260, y + 12);
    doc.text('Specifications', margin + 370, y + 12);
    y += 20;

    componentsList.forEach((c) => {
      checkPageBreak(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(24, 24, 27);
      doc.text(doc.splitTextToSize(c.name, 155)[0], margin + 6, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 80, 80);
      doc.text(c.type, margin + 170, y);
      doc.text(doc.splitTextToSize(c.primaryWindowOrPhase || (c as any).indoorSowWindow || 'Active', 100)[0], margin + 260, y);
      doc.text(doc.splitTextToSize(c.specifications || (c as any).sunlight || 'Standard', 130)[0], margin + 370, y);
      y += 14;
    });
    y += 14;
  }

  // --- Bill of Materials ---
  if (options.includeMaterials && project.materials?.length > 0) {
    checkPageBreak(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(
      `${sectionNum++}. Bill of Materials${trackCosts ? ` & Budget (${money.effectiveCurrency})` : ''}`,
      margin,
      y
    );
    y += 14;

    doc.setFillColor(245, 245, 244);
    doc.rect(margin, y, contentWidth, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(68, 64, 60);
    doc.text('Item Description', margin + 6, y + 12);
    doc.text('Category', margin + (trackCosts ? 205 : 230), y + 12);
    doc.text('Qty', margin + (trackCosts ? 320 : 375), y + 12);
    if (trackCosts) {
      doc.text('Est. Cost', margin + 410, y + 12);
    }
    y += 20;

    project.materials.forEach((m) => {
      checkPageBreak(16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(40, 40, 40);
      doc.text(doc.splitTextToSize(m.item, trackCosts ? 190 : 215)[0], margin + 6, y);
      doc.text(doc.splitTextToSize(m.category, trackCosts ? 108 : 135)[0], margin + (trackCosts ? 205 : 230), y);
      doc.text(doc.splitTextToSize(m.quantity, 82)[0], margin + (trackCosts ? 320 : 375), y);
      if (trackCosts) {
        doc.setFont('helvetica', 'bold');
        doc.text(money.formatBase(m.estimatedCost), margin + 410, y);
      }
      y += 14;
    });

    if (trackCosts) {
      checkPageBreak(24);
      doc.setDrawColor(200, 200, 200);
      doc.line(margin, y - 4, pageWidth - margin, y - 4);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(24, 24, 27);
      doc.text('Total Estimated Budget:', margin + 260, y + 6);
      doc.setTextColor(16, 185, 129);
      doc.text(money.formatBase(budgetSummary.totalEstimatedBase), margin + 410, y + 6);
      y += 22;
    } else {
      y += 10;
    }
  }

  // --- Expenses Log & Budget Variance ---
  if (trackCosts && options.includeExpenses && expenses.length > 0) {
    checkPageBreak(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Expenses Log & Budget Variance (${money.effectiveCurrency})`, margin, y);
    y += 14;

    const variance = budgetSummary.effectiveBudgetBase - budgetSummary.totalActualBase;
    doc.setFillColor(245, 245, 244);
    doc.rect(margin, y, contentWidth, 24, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 40, 40);
    doc.text(`Planned: ${money.formatBase(budgetSummary.effectiveBudgetBase)}`, margin + 8, y + 15);
    doc.text(`Actual: ${money.formatBase(budgetSummary.totalActualBase)} (${budgetSummary.spentPct.toFixed(1)}%)`, margin + 170, y + 15);
    doc.setTextColor(variance >= 0 ? 5 : 190, variance >= 0 ? 150 : 18, variance >= 0 ? 105 : 60);
    doc.text(`${variance >= 0 ? 'Remaining' : 'Over'}: ${money.formatBase(Math.abs(variance))}`, margin + 355, y + 15);
    y += 32;

    doc.setFillColor(245, 245, 244);
    doc.rect(margin, y, contentWidth, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(68, 64, 60);
    doc.text('Date', margin + 6, y + 11);
    doc.text('Expense', margin + 72, y + 11);
    doc.text('Vendor / Ref', margin + 275, y + 11);
    doc.text('Amount', margin + 410, y + 11);
    y += 18;

    expenses.forEach((e) => {
      checkPageBreak(15);
      const amtBase = expenseAmountInBase(e, money.baseCurrency);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(40, 40, 40);
      doc.text(e.date, margin + 6, y);
      doc.text(doc.splitTextToSize(e.title, 195)[0], margin + 72, y);
      const vr = [e.vendor, e.receiptRef].filter(Boolean).join(' · ') || '—';
      doc.text(doc.splitTextToSize(vr, 128)[0], margin + 275, y);
      doc.setFont('helvetica', 'bold');
      doc.text(money.formatBase(amtBase), margin + 410, y);
      y += 13;
    });
    y += 14;
  }

  // --- Seasonal Maintenance ---
  if (options.includeMaintenance && project.maintenanceTasks?.length > 0) {
    checkPageBreak(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Seasonal Maintenance & Operational Protocol`, margin, y);
    y += 14;

    project.maintenanceTasks.forEach((t) => {
      checkPageBreak(20);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      const taskStatus = getTaskStatus(t);
      const statusLabel =
        taskStatus === 'completed'
          ? 'Completed'
          : taskStatus === 'in_progress'
            ? 'In Progress'
            : 'To Do';
      doc.text(
        doc.splitTextToSize(`[${t.season}] ${t.title} (${statusLabel} • ${t.priority} Priority • ${t.frequency})`, contentWidth - 8)[0],
        margin + 6,
        y
      );
      y += 11;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80, 80, 80);
      const instLines = doc.splitTextToSize(t.instructions, contentWidth - 20);
      instLines.forEach((iLine: string) => {
        checkPageBreak(10);
        doc.text(iLine, margin + 14, y);
        y += 10;
      });
      y += 4;
    });
    y += 14;
  }

  // --- Risks & Issues Log ---
  if (options.includeRisks && risks.length > 0) {
    checkPageBreak(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Risks & Issues Log`, margin, y);
    y += 14;

    risks.forEach((r) => {
      checkPageBreak(34);
      const ms = r.linkedMilestoneId ? milestoneMap.get(r.linkedMilestoneId) : undefined;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(
        r.severity === 'Critical' ? 190 : r.severity === 'High' ? 180 : 30,
        r.severity === 'Critical' ? 18 : r.severity === 'High' ? 83 : 41,
        r.severity === 'Critical' ? 60 : r.severity === 'High' ? 9 : 59
      );
      doc.text(
        doc.splitTextToSize(`[${r.severity.toUpperCase()} • ${r.status}] ${r.title}`, contentWidth - 8)[0],
        margin + 6,
        y
      );
      y += 11;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(80, 80, 80);
      const details = [
        r.category,
        r.owner ? `Owner: ${r.owner}` : '',
        r.dueDate ? `Due: ${r.dueDate}` : '',
        ms ? `Milestone: ${ms.title}` : '',
      ].filter(Boolean).join('  •  ');
      if (details) {
        doc.text(doc.splitTextToSize(details, contentWidth - 18)[0], margin + 14, y);
        y += 10;
      }
      if (r.mitigation) {
        const mitLines = doc.splitTextToSize(`Mitigation: ${r.mitigation}`, contentWidth - 18);
        mitLines.forEach((line: string) => {
          checkPageBreak(10);
          doc.text(line, margin + 14, y);
          y += 10;
        });
      }
      y += 5;
    });
    y += 10;
  }

  // --- Work Progress Photos & Attached Receipts ---
  const pdfPhotos: Array<{ title: string; subtitle: string; dataUrl: string }> = [];
  if (options.includePhotos) {
    workPhotos.forEach((p) => {
      if (p.imageUrl) {
        pdfPhotos.push({
          title: p.title,
          subtitle: [p.date, p.stageOrPhase, p.caption].filter(Boolean).join(' · '),
          dataUrl: p.imageUrl,
        });
      }
    });
    expenses.forEach((e) => {
      if (e.workPhotoUrl) {
        pdfPhotos.push({
          title: `${e.title} (Work Photo)`,
          subtitle: [e.date, e.category].filter(Boolean).join(' · '),
          dataUrl: e.workPhotoUrl,
        });
      }
      if (e.receiptImageUrl) {
        const amtBase = expenseAmountInBase(e, money.baseCurrency);
        pdfPhotos.push({
          title: `${e.title} (Receipt)`,
          subtitle: [e.date, money.formatBase(amtBase), e.receiptRef].filter(Boolean).join(' · '),
          dataUrl: e.receiptImageUrl,
        });
      }
    });
  }

  if (options.includePhotos && pdfPhotos.length > 0) {
    checkPageBreak(170);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Work Progress Photos & Attached Receipts`, margin, y);
    y += 16;

    const colGap = 14;
    const cardW = (contentWidth - colGap) / 2;
    const imgH = 128;
    const cardH = imgH + 34;

    for (let i = 0; i < pdfPhotos.length; i += 2) {
      checkPageBreak(cardH + 10);
      for (let col = 0; col < 2; col++) {
        const item = pdfPhotos[i + col];
        if (!item) continue;
        const x = margin + col * (cardW + colGap);

        doc.setDrawColor(214, 211, 209);
        doc.setLineWidth(0.5);
        doc.rect(x, y, cardW, cardH);

        const fmt = detectImageFormat(item.dataUrl);
        if (fmt) {
          try {
            doc.addImage(item.dataUrl, fmt, x + 4, y + 4, cardW - 8, imgH - 4, undefined, 'FAST');
          } catch {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8);
            doc.setTextColor(140, 140, 140);
            doc.text('Image preview unavailable', x + 10, y + imgH / 2);
          }
        } else {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(8);
          doc.setTextColor(140, 140, 140);
          doc.text('External/unsupported image format', x + 10, y + imgH / 2);
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(24, 24, 27);
        doc.text(doc.splitTextToSize(item.title, cardW - 10)[0], x + 5, y + imgH + 11);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 100, 100);
        doc.text(doc.splitTextToSize(item.subtitle || '—', cardW - 10)[0], x + 5, y + imgH + 22);
      }
      y += cardH + 10;
    }
    y += 8;
  }

  // --- Citations & Sources ---
  if (options.includeCitations && project.citations?.length > 0) {
    checkPageBreak(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text(`${sectionNum++}. Research Citations & Grounded Web Sources`, margin, y);
    y += 14;

    project.citations.forEach((c) => {
      checkPageBreak(22);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(2, 132, 199);
      doc.text(`• ${c.title} (${c.sourceEngine || 'Web Source'})`, margin + 4, y);
      y += 10;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120, 120, 120);
      doc.text(doc.splitTextToSize(c.url, contentWidth - 16)[0], margin + 12, y);
      y += 11;
    });
  }

  // Render footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    renderFooter();
  }

  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`${safeName}_report.pdf`);
}
