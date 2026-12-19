import { jsPDF } from 'jspdf';
import { Project, getTaskStatus, normalizeBudgetConfig, expenseAmountInBase } from '../types/project';
import { APP_VERSION, getGitHubUrls } from './githubService';

export interface ExportOptions {
  includeSummary: boolean;
  includeGuide: boolean;
  includeComponents: boolean;
  includeMaterials: boolean;
  includeMaintenance: boolean;
  includeCitations: boolean;
}

export const defaultExportOptions: ExportOptions = {
  includeSummary: true,
  includeGuide: true,
  includeComponents: true,
  includeMaterials: true,
  includeMaintenance: true,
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
  const budgetCfg = normalizeBudgetConfig(project.budgetConfig);
  const components = project.components || project.plants || [];
  const materials = project.materials || [];
  const tasks = project.maintenanceTasks || [];
  const expenses = project.expenses || [];
  const estimatedBudget = materials.reduce((sum, m) => sum + Math.max(0, Number(m.estimatedCost) || 0), 0);
  const actualSpend = expenses.reduce((sum, e) => sum + expenseAmountInBase(e, budgetCfg.baseCurrency), 0);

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
    expenseCount: expenses.length,
    photoCount: (project.workPhotos || []).length,
    citationCount: (project.citations || []).length,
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
    if (expenses.length > 0) {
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
      added.push(`Material added: **${m.item}** (est. ${budgetCfg.baseCurrency} ${Number(m.estimatedCost || 0).toLocaleString()})`);
    } else {
      if (!prev.purchased && m.purchased) {
        completed.push(`Material acquired: **${m.item}**`);
      } else if (prev.purchased && !m.purchased) {
        changed.push(`Material marked unpurchased: **${m.item}**`);
      }
      if (Math.abs((prev.estimatedCost || 0) - (Number(m.estimatedCost) || 0)) > 0.01) {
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
    md += `| Estimated Budget | ${m.estimatedBudget.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${m.baseCurrency} |\n`;
    md += `| Actual Spend Logged | ${m.actualSpend.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${m.baseCurrency} (${m.expenseCount} entries) |\n`;
    md += `| Work Photos & Citations | ${m.photoCount} photos · ${m.citationCount} citations |\n\n`;
  }

  if (rnOptions.includeDownloads) {
    md += `### Downloads & Packages\n\n`;
    md += `- **Windows (x64)**: \`.msi\` and \`-setup.exe\` installers\n`;
    md += `- **macOS (Universal)**: \`.dmg\` disk image and \`PlanTerra_${cleanVer}_universal.app.tar.gz\`\n`;
    md += `- **Linux (x64)**: \`.AppImage\`, \`.deb\`, and \`.rpm\` packages\n`;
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
// 1. Markdown Generator
// ---------------------------------------------------------------------------
export function generateMarkdownReport(project: Project, options: ExportOptions = defaultExportOptions): string {
  const componentsList = project.components || project.plants || [];
  const totalCost = project.materials.reduce((sum, m) => sum + (m.estimatedCost || 0), 0);
  const purchasedCost = project.materials.filter(m => m.purchased).reduce((sum, m) => sum + (m.estimatedCost || 0), 0);

  let md = `# PlanTerra Project Blueprint: ${project.name}\n\n`;
  md += `> **Domain / Category:** ${project.category}  \n`;
  md += `> **Location & Timezone:** ${project.location} (${project.timezone}, ${project.hemisphere} Hemisphere)  \n`;
  md += `> **Environmental Rating:** ${project.hardinessZoneOrClimate || 'Standard Climate'}  \n`;
  md += `> **Dimensions / Scale:** ${project.dimensions}  \n`;
  md += `> **Operating Medium:** ${project.primaryMedium}  \n`;
  md += `> **Generated:** ${new Date(project.createdAt).toLocaleDateString()}  \n\n`;
  md += `---\n\n`;

  if (options.includeSummary) {
    md += `## 1. Executive Summary & Design Philosophy\n\n`;
    md += `${project.summary}\n\n`;
  }

  if (options.includeGuide && project.constructionGuide?.length > 0) {
    md += `## 2. Phased Implementation & Construction Guide\n\n`;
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
    md += `## 3. Components, Flora & Technical Specifications\n\n`;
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
    md += `## 4. Bill of Materials & Estimated Budget\n\n`;
    md += `| Item Description | Category | Quantity | Est. Cost ($) | Status | Supplier |\n`;
    md += `|:---|:---|:---|:---:|:---:|:---|\n`;
    project.materials.forEach((m) => {
      const status = m.purchased ? '✅ Acquired' : '⚪ Needed';
      md += `| **${m.item}** | ${m.category} | ${m.quantity} | $${m.estimatedCost} | ${status} | ${m.supplierOrSource || 'Local Supply'} |\n`;
    });
    md += `\n`;
    md += `**Budget Summary:**\n`;
    md += `- **Total Estimated Expenditure:** $${totalCost.toLocaleString()}\n`;
    md += `- **Total Acquired / Invested:** $${purchasedCost.toLocaleString()} (${totalCost > 0 ? Math.round((purchasedCost / totalCost) * 100) : 0}%)\n\n`;
  }

  if (options.includeMaintenance && project.maintenanceTasks?.length > 0) {
    md += `## 5. Seasonal Maintenance & Operational Protocol\n\n`;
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

  if (options.includeCitations && project.citations?.length > 0) {
    md += `## 6. Research Citations & Grounded References\n\n`;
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
export function downloadMarkdownReport(project: Project, options: ExportOptions = defaultExportOptions): void {
  const content = generateMarkdownReport(project, options);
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
export async function downloadPdfReport(project: Project, options: ExportOptions = defaultExportOptions): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 45;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - margin - 30) {
      doc.addPage();
      y = margin + 15;
      renderFooter();
    }
  };

  const renderFooter = () => {
    const pageNum = doc.getNumberOfPages();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text(`PlanTerra Project Architect • ${project.name}`, margin, pageHeight - 25);
    doc.text(`Page ${pageNum}`, pageWidth - margin - 35, pageHeight - 25);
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
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, margin + 15, y + 55);

  y += 85;

  // --- Project Title & Metadata ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(project.name, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  const metaText = `Category: ${project.category}   •   Location: ${project.location} (${project.timezone}, ${project.hemisphere})   •   Scale: ${project.dimensions}`;
  doc.text(metaText, margin, y);
  y += 14;

  const subMeta = `Climate Rating: ${project.hardinessZoneOrClimate || 'Standard'}   •   Operating Medium: ${project.primaryMedium}`;
  doc.text(subMeta, margin, y);
  y += 20;

  // Thin dividing line
  doc.setDrawColor(214, 211, 209);
  doc.setLineWidth(0.75);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  // --- Section 1: Executive Summary ---
  if (options.includeSummary) {
    checkPageBreak(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('1. Executive Summary', margin, y);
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

  // --- Section 2: Phased Implementation Guide ---
  if (options.includeGuide && project.constructionGuide?.length > 0) {
    checkPageBreak(70);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('2. Phased Execution & Construction Guide', margin, y);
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
        doc.text(sLine, margin + 45, y + (sIdx * 11));
      });
      y += stepLines.length * 11 + 6;
    });

    if (project.tipsAndPitfalls?.length > 0) {
      y += 6;
      checkPageBreak(40);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(180, 83, 9); // Amber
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

  // --- Section 3: Technical Components Inventory ---
  const componentsList = project.components || project.plants || [];
  if (options.includeComponents && componentsList.length > 0) {
    checkPageBreak(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('3. Technical Components & Elements', margin, y);
    y += 14;

    // Table Header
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
      doc.text(c.primaryWindowOrPhase || (c as any).indoorSowWindow || 'Active', margin + 260, y);
      doc.text(doc.splitTextToSize(c.specifications || (c as any).sunlight || 'Standard', 130)[0], margin + 370, y);
      y += 14;
    });
    y += 14;
  }

  // --- Section 4: Bill of Materials ---
  if (options.includeMaterials && project.materials?.length > 0) {
    checkPageBreak(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('4. Bill of Materials & Budget', margin, y);
    y += 14;

    doc.setFillColor(245, 245, 244);
    doc.rect(margin, y, contentWidth, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(68, 64, 60);
    doc.text('Item Description', margin + 6, y + 12);
    doc.text('Category', margin + 210, y + 12);
    doc.text('Qty', margin + 330, y + 12);
    doc.text('Est. Cost', margin + 420, y + 12);
    y += 20;

    let sumCost = 0;
    project.materials.forEach((m) => {
      checkPageBreak(16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(40, 40, 40);
      doc.text(doc.splitTextToSize(m.item, 195)[0], margin + 6, y);
      doc.text(m.category, margin + 210, y);
      doc.text(m.quantity, margin + 330, y);
      doc.setFont('helvetica', 'bold');
      doc.text(`$${m.estimatedCost}`, margin + 420, y);
      sumCost += m.estimatedCost || 0;
      y += 14;
    });

    // Total row
    checkPageBreak(22);
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y - 4, pageWidth - margin, y - 4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(24, 24, 27);
    doc.text('Total Estimated Budget:', margin + 280, y + 6);
    doc.setTextColor(16, 185, 129);
    doc.text(`$${sumCost.toLocaleString()}`, margin + 420, y + 6);
    y += 22;
  }

  // --- Section 5: Seasonal Maintenance ---
  if (options.includeMaintenance && project.maintenanceTasks?.length > 0) {
    checkPageBreak(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('5. Seasonal Maintenance & Operational Protocol', margin, y);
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
      doc.text(`[${t.season}] ${t.title} (${statusLabel} • ${t.priority} Priority • ${t.frequency})`, margin + 6, y);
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

  // --- Section 6: Citations & Sources ---
  if (options.includeCitations && project.citations?.length > 0) {
    checkPageBreak(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('6. Research Citations & Grounded Web Sources', margin, y);
    y += 14;

    project.citations.forEach((c) => {
      checkPageBreak(22);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(2, 132, 199); // Sky blue
      doc.text(`• ${c.title} (${c.sourceEngine || 'Web Source'})`, margin + 4, y);
      y += 10;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120, 120, 120);
      doc.text(c.url, margin + 12, y);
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
