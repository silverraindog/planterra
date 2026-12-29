import { describe, expect, it } from 'vitest';
import {
  Project,
  createDefaultBudgetConfig,
  createDefaultTimeline,
} from '../types/project';
import {
  buildCrossProjectAgenda,
  buildShoppingListGroups,
  deriveCompletedGuideStepsFromTimeline,
  formatShoppingListMarkdown,
  normalizeCompletedGuideSteps,
  setAllGuideStepsWithTimeline,
  toggleGuideStepWithTimeline,
} from '../services/plannerToolsService';
import {
  decodeBasicHtmlEntities,
  extractReadableTextFromHtml,
  extractSameOriginLinks,
  isBlockedIpAddress,
  isBlockedIpv4,
  validatePublicHttpUrl,
} from '../server/ssrfGuard';
import {
  buildOllamaModelfile,
  formatResearchAsSkillMarkdown,
  normalizeTags,
  sanitizeResearchUrl,
} from '../services/researchService';
import {
  getIpv4LoopbackFallback,
  normalizeOllamaEndpoint,
  stripDataUrlBase64Prefix,
} from '../services/ollamaService';
import { applyBackupMerge, computeBackupDiff } from '../services/googleDriveService';
import {
  buildReadmeBadgeBlock,
  buildWorkflowActionUrl,
  buildWorkflowBadgeUrl,
  buildWorkflowSnippets,
  formatAssetSize,
  getGitHubUrls,
  normalizeGitHubRepo,
  STANDARD_WORKFLOWS,
} from '../services/githubService';

function createFixtureProject(overrides: Partial<Project> = {}): Project {
  const base: Project = {
    id: 'proj_test_1',
    name: ' Cedar Greenhouse Build ',
    category: 'Greenhouse & Solar',
    description: '8x12 cedar frame greenhouse with drip irrigation.',
    location: 'Portland, OR',
    timezone: 'America/Los_Angeles',
    hemisphere: 'Northern',
    dimensions: '8 ft x 12 ft',
    environmentConditions: 'Full sun',
    primaryMedium: 'Western Red Cedar',
    isSeasonal: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
    summary: 'Modular greenhouse',
    constructionGuide: [
      'Prepare compacted gravel pad and pier blocks',
      'Assemble north and south timber wall frames',
      'Install polycarbonate twinwall roof glazing',
    ],
    tipsAndPitfalls: ['Vent roof automatically above 28C'],
    components: [],
    materials: [
      {
        id: 'mat-1',
        item: '4x4 Cedar Posts',
        category: 'Lumber',
        quantity: '6 pcs',
        estimatedCost: 240,
        purchased: false,
        supplierOrSource: 'Dunn Lumber',
      },
      {
        id: 'mat-2',
        item: 'Polycarbonate Panels',
        category: 'Glazing',
        quantity: '10 sheets',
        estimatedCost: 480,
        purchased: false,
        supplierOrSource: 'Greenhouse Megastore',
      },
      {
        id: 'mat-3',
        item: 'Deck Screws #10',
        category: 'Fasteners',
        quantity: '2 boxes',
        estimatedCost: 34,
        purchased: true,
        supplierOrSource: 'Dunn Lumber',
      },
    ],
    maintenanceTasks: [
      {
        id: 'task-1',
        title: 'Calibrate automatic roof vent openers',
        season: 'Spring',
        frequency: 'Annual',
        instructions: 'Test wax cylinder throw at 24C.',
        completed: false,
        status: 'in_progress',
        priority: 'High',
        targetMonth: 'April',
      },
      {
        id: 'task-2',
        title: 'Flush winter drip lines',
        season: 'Autumn',
        frequency: 'Annual',
        instructions: 'Open end-caps and blow out.',
        completed: true,
        status: 'completed',
        priority: 'Medium',
        targetMonth: 'November',
      },
    ],
    citations: [],
    ideas: [],
    budgetConfig: createDefaultBudgetConfig(true),
    risks: [
      {
        id: 'risk-crit',
        title: 'Panel wind uplift before battens installed',
        description: 'Temporary fasteners may fail in gusts.',
        severity: 'Critical',
        status: 'Open',
        dueDate: '2026-04-10',
        createdAt: '2026-04-01T00:00:00.000Z',
        updatedAt: '2026-04-01T00:00:00.000Z',
      },
    ],
  };
  base.name = base.name.trim();
  const merged = { ...base, ...overrides };
  if (!merged.timeline) {
    merged.timeline = createDefaultTimeline(merged, { anchorDate: '2099-01-01' });
  }
  return merged;
}

describe('plannerToolsService — Guide <-> Gantt bidirectional sync', () => {
  it('normalizes out-of-range and duplicate step indices', () => {
    expect(normalizeCompletedGuideSteps([2, -1, 0, 2, 99, 1.9], 3)).toEqual([0, 1, 2]);
    expect(normalizeCompletedGuideSteps(undefined, 3)).toEqual([]);
    expect(normalizeCompletedGuideSteps([0], 0)).toEqual([]);
  });

  it('toggles a guide step and synchronizes linked gi-phase progress to 100/0', () => {
    const project = createFixtureProject();
    const afterComplete = toggleGuideStepWithTimeline(project, 1);

    expect(afterComplete.completedGuideSteps).toEqual([1]);
    expect(afterComplete.timeline?.items.find((i) => i.id === 'gi-phase-2')?.progress).toBe(100);
    expect(afterComplete.timeline?.items.find((i) => i.id === 'gi-phase-1')?.progress).toBe(0);

    const afterUndo = toggleGuideStepWithTimeline(afterComplete, 1);
    expect(afterUndo.completedGuideSteps).toEqual([]);
    expect(afterUndo.timeline?.items.find((i) => i.id === 'gi-phase-2')?.progress).toBe(0);
  });

  it('marks all guide steps complete/incomplete and updates all gi-phase items', () => {
    const project = createFixtureProject();
    const allDone = setAllGuideStepsWithTimeline(project, true);
    expect(allDone.completedGuideSteps).toEqual([0, 1, 2]);
    for (const n of [1, 2, 3]) {
      expect(allDone.timeline?.items.find((i) => i.id === `gi-phase-${n}`)?.progress).toBe(100);
    }

    const cleared = setAllGuideStepsWithTimeline(allDone, false);
    expect(cleared.completedGuideSteps).toEqual([]);
    for (const n of [1, 2, 3]) {
      expect(cleared.timeline?.items.find((i) => i.id === `gi-phase-${n}`)?.progress).toBe(0);
    }
  });

  it('derives completed guide steps back from edited Gantt phase bars', () => {
    const project = createFixtureProject();
    const editedTimeline = {
      ...project.timeline!,
      items: project.timeline!.items.map((item) =>
        item.id === 'gi-phase-1' || item.id === 'gi-phase-3' ? { ...item, progress: 100 } : item
      ),
    };
    expect(deriveCompletedGuideStepsFromTimeline(project, editedTimeline)).toEqual([0, 2]);
  });
});

describe('plannerToolsService — Agenda & Store Shopping List', () => {
  it('classifies overdue, due-today, this-week, in-progress tasks, risks, and next guide step', () => {
    const p1 = createFixtureProject({
      completedGuideSteps: [0],
      timeline: {
        anchorDate: '2026-04-02',
        items: [
          {
            id: 'gi-ms-overdue',
            title: 'Gravel pad inspection',
            kind: 'milestone',
            startDate: '2026-04-02',
            endDate: '2026-04-08',
            progress: 40,
            color: 'amber',
          },
          {
            id: 'gi-phase-2',
            title: 'Step 2: Assemble wall frames',
            kind: 'phase',
            startDate: '2026-04-09',
            endDate: '2026-04-12',
            progress: 25,
            color: 'emerald',
          },
          {
            id: 'gi-ms-week',
            title: 'Order glazing flashings',
            kind: 'milestone',
            startDate: '2026-04-15',
            endDate: '2026-04-15',
            progress: 0,
            color: 'sky',
          },
        ],
      },
    });

    const agenda = buildCrossProjectAgenda([p1], '2026-04-10');

    expect(agenda.overdue.some((i) => i.refId === 'gi-ms-overdue')).toBe(true);
    expect(agenda.today.some((i) => i.refId === 'gi-phase-2')).toBe(true);
    expect(agenda.today.some((i) => i.kind === 'task' && i.refId === 'task-1')).toBe(true);
    expect(agenda.today.some((i) => i.kind === 'risk' && i.refId === 'risk-crit')).toBe(true);
    expect(agenda.thisWeek.some((i) => i.refId === 'gi-ms-week')).toBe(true);
    expect(agenda.nextSteps).toHaveLength(1);
    expect(agenda.nextSteps[0].refId).toBe('1'); // Step 2 (0-indexed)
  });

  it('groups unpurchased BOM items by store or category and renders print-ready Markdown', () => {
    const p1 = createFixtureProject();
    const p2 = createFixtureProject({
      id: 'proj_test_2',
      name: 'Workshop Bench',
      budgetConfig: {
        ...createDefaultBudgetConfig(true),
        baseCurrency: 'EUR',
        displayCurrency: 'EUR',
      },
      materials: [
        {
          id: 'm2-1',
          item: 'Bench Dog Clamps',
          category: 'Hardware',
          quantity: '4',
          estimatedCost: 85,
          purchased: false,
          supplierOrSource: 'Dunn Lumber',
        },
      ],
    });

    const byStore = buildShoppingListGroups([p1, p2], {
      scope: 'portfolio',
      groupBy: 'store',
      includePurchased: false,
    });

    const dunn = byStore.find((g) => g.groupKey === 'Dunn Lumber');
    expect(dunn).toBeDefined();
    expect(dunn?.remainingCount).toBe(2); // skips purchased mat-3
    expect(dunn?.totalsByCurrency).toEqual([
      { currency: 'USD', amount: 240 },
      { currency: 'EUR', amount: 85 },
    ]);

    const md = formatShoppingListMarkdown(byStore, 'Hardware Run');
    expect(md).toContain('# Hardware Run');
    expect(md).toContain('- [ ] **4x4 Cedar Posts**');
    expect(md).not.toContain('Deck Screws #10');
  });
});

describe('ssrfGuard — SSRF & HTML sanitization', () => {
  it('blocks private, loopback, link-local, carrier-grade NAT, and mapped IPv6 addresses', () => {
    expect(isBlockedIpv4('127.0.0.1')).toBe(true);
    expect(isBlockedIpv4('10.0.0.5')).toBe(true);
    expect(isBlockedIpv4('172.16.4.2')).toBe(true);
    expect(isBlockedIpv4('172.32.0.1')).toBe(false);
    expect(isBlockedIpv4('192.168.1.50')).toBe(true);
    expect(isBlockedIpv4('169.254.169.254')).toBe(true);
    expect(isBlockedIpv4('100.64.0.1')).toBe(true);
    expect(isBlockedIpv4('8.8.8.8')).toBe(false);

    expect(isBlockedIpAddress('::1')).toBe(true);
    expect(isBlockedIpAddress('fe80::1')).toBe(true);
    expect(isBlockedIpAddress('fc00::1234')).toBe(true);
    expect(isBlockedIpAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('2606:4700:4700::1111')).toBe(false);
  });

  it('rejects non-HTTP protocols, embedded credentials, localhost, and .local hosts', async () => {
    await expect(validatePublicHttpUrl('file:///etc/passwd')).rejects.toThrow();
    await expect(validatePublicHttpUrl('https://user:pass@example.com')).rejects.toThrow();
    await expect(validatePublicHttpUrl('http://localhost:3000')).rejects.toThrow();
    await expect(validatePublicHttpUrl('http://printer.local/status')).rejects.toThrow();
    await expect(validatePublicHttpUrl('http://127.0.0.1:11434')).rejects.toThrow();
  });

  it('extracts readable HTML text and safe same-origin links while skipping nav/scripts/login', () => {
    const html = `
      <html>
        <head><title>Solar &amp; Timber Guide</title></head>
        <body>
          <script>window.secret = "leak";</script>
          <nav><a href="/login">Sign in</a></nav>
          <main>
            <h1>Off-Grid Array</h1>
            <p>Use &#52;00W panels &amp; proper fusing.</p>
            <a href="/guides/mppt-sizing">MPPT Sizing</a>
            <a href="https://evil.example.org/phish">External</a>
            <a href="/assets/photo.png">Image</a>
          </main>
        </body>
      </html>
    `;
    const extracted = extractReadableTextFromHtml(html, 'text/html');
    expect(extracted.title).toBe('Solar & Timber Guide');
    expect(extracted.text).toContain('## Off-Grid Array');
    expect(extracted.text).toContain('400W panels & proper fusing');
    expect(extracted.text).not.toContain('window.secret');

    const links = extractSameOriginLinks(html, new URL('https://docs.example.org/start'), 5);
    expect(links).toEqual(['https://docs.example.org/guides/mppt-sizing']);
    expect(decodeBasicHtmlEntities('Tom &amp; Jerry &#x2192; &quot;OK&quot;')).toBe('Tom & Jerry → "OK"');
  });
});

describe('researchService, ollamaService & googleDriveService helpers', () => {
  it('sanitizes URLs, normalizes tags, builds SKILL.md and Ollama Modelfile', () => {
    expect(sanitizeResearchUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeResearchUrl('https://tulpa.fandom.com/wiki/Tulpamancy')).toBe(
      'https://tulpa.fandom.com/wiki/Tulpamancy'
    );
    expect(normalizeTags(['#witchcraft', 'Witchcraft', '  folklore ', ''])).toEqual([
      'witchcraft',
      'folklore',
    ]);

    const md = formatResearchAsSkillMarkdown({
      title: 'Joinery Basics',
      url: 'https://example.org/joinery',
      tags: ['timber', 'mortise'],
      template: 'skill-md',
      overview: 'Guide overview.',
      howToSteps: ['Mark shoulder lines cleanly'],
      sections: [{ heading: 'What is it?', content: 'Interlocking wood joints.' }],
      ambiguousNotes: ['Seasoning shrink tolerance varies by species'],
      engineUsed: 'ollama',
      modelUsed: 'llama3.2',
      updatedAt: '2026-04-10T10:00:00.000Z',
    });
    expect(md).toContain('name: "joinery-basics"');
    expect(md).toContain('1. Mark shoulder lines cleanly');
    expect(md).toContain('## Ambiguous Exploration Notes & Open Questions');

    const modelfile = buildOllamaModelfile({
      id: 'p1',
      name: 'Strict Editor',
      description: 'desc',
      model: 'qwen2.5',
      systemInstruction: 'Stay factual',
      defaultTemplate: 'skill-md',
      defaultTags: ['ops'],
      distillationMode: 'concise',
      updatedAt: '2026-04-10T00:00:00.000Z',
    });
    expect(modelfile).toContain('FROM qwen2.5');
    expect(modelfile).toContain('PARAMETER temperature 0.2');
  });

  it('normalizes Ollama endpoints, loopback fallbacks, and base64 prefixes', () => {
    expect(normalizeOllamaEndpoint('http://localhost:11434/api/generate')).toBe('http://localhost:11434');
    expect(normalizeOllamaEndpoint('0.0.0.0:11434/v1/models')).toBe('http://localhost:11434');
    expect(normalizeOllamaEndpoint('file:///etc/passwd')).toBeNull();
    expect(getIpv4LoopbackFallback('http://localhost:11434')).toBe('http://127.0.0.1:11434');
    expect(stripDataUrlBase64Prefix('data:image/jpeg;base64,/9j/4AAQ')).toBe('/9j/4AAQ');
  });

  it('computes Google Drive backup diffs and applies selective merge cleanly', () => {
    const localOlder = createFixtureProject({ id: 'p-1', updatedAt: '2026-04-01T00:00:00.000Z' });
    const remoteNewer = createFixtureProject({
      id: 'p-1',
      name: 'Cedar Greenhouse v2',
      updatedAt: '2026-04-05T00:00:00.000Z',
    });
    const remoteOnly = createFixtureProject({ id: 'p-remote', name: 'Solar Kiln' });

    const diff = computeBackupDiff([localOlder], [remoteNewer, remoteOnly]);
    expect(diff.find((d) => d.projectId === 'p-1')?.status).toBe('remote_newer');
    expect(diff.find((d) => d.projectId === 'p-remote')?.status).toBe('remote_only');

    const merged = applyBackupMerge(diff, {
      'p-1': 'use_remote',
      'p-remote': 'use_remote',
    });
    expect(merged.importedCount).toBe(2);
    expect(merged.mergedAll.map((p) => p.name)).toContain('Cedar Greenhouse v2');
    expect(merged.mergedAll.map((p) => p.name)).toContain('Solar Kiln');
  });
});

describe('githubService — Repo normalization, workflow badge generation & status monitor links', () => {
  it('normalizes GitHub repo formats and strips extraneous URLs, .git suffix, and trailing slashes', () => {
    expect(normalizeGitHubRepo('owner/repo')).toBe('owner/repo');
    expect(normalizeGitHubRepo('https://github.com/my-org/my-project.git')).toBe('my-org/my-project');
    expect(normalizeGitHubRepo('http://www.github.com/my-org/my-project/')).toBe('my-org/my-project');
    expect(normalizeGitHubRepo('invalid repo with spaces')).toBeNull();
    expect(normalizeGitHubRepo('')).toBeNull();
  });

  it('generates standard GitHub URLs including release and CI workflow paths', () => {
    const urls = getGitHubUrls('planterra-labs/planterra');
    expect(urls).not.toBeNull();
    expect(urls?.releaseWorkflowUrl).toBe(
      'https://github.com/planterra-labs/planterra/actions/workflows/release-and-package.yml'
    );
    expect(urls?.releaseBadgeUrl).toBe(
      'https://github.com/planterra-labs/planterra/actions/workflows/release-and-package.yml/badge.svg'
    );
    expect(urls?.ciBadgeUrl).toBe(
      'https://github.com/planterra-labs/planterra/actions/workflows/ci.yml/badge.svg'
    );
    expect(urls?.imageRef).toBe('ghcr.io/planterra-labs/planterra');
  });

  it('constructs customizable workflow badge URLs with branch, event, style, and label params', () => {
    const badgeUrl = buildWorkflowBadgeUrl('my-org/my-app', {
      workflow: 'ci.yml',
      branch: 'main',
      event: 'push',
      style: 'for-the-badge',
      label: 'Build Status',
    });
    expect(badgeUrl).toContain('https://github.com/my-org/my-app/actions/workflows/ci.yml/badge.svg');
    expect(badgeUrl).toContain('branch=main');
    expect(badgeUrl).toContain('event=push');
    expect(badgeUrl).toContain('style=for-the-badge');
    expect(badgeUrl).toContain('label=Build+Status');

    const cacheBusted = buildWorkflowBadgeUrl('my-org/my-app', { workflow: 'release.yml' }, 123456789);
    expect(cacheBusted).toContain('t=123456789');
  });

  it('generates Markdown, HTML, and raw URL snippets for badges with custom labels or fallbacks', () => {
    const snippets = buildWorkflowSnippets('my-org/my-app', {
      workflow: 'release-and-package.yml',
      branch: 'release',
    });
    expect(snippets.actionUrl).toBe(
      'https://github.com/my-org/my-app/actions/workflows/release-and-package.yml'
    );
    expect(snippets.markdown).toContain('[![release and package]');
    expect(snippets.html).toContain('<a href="https://github.com/my-org/my-app/actions/workflows/release-and-package.yml">');
    expect(snippets.html).toContain('<img src="https://github.com/my-org/my-app/actions/workflows/release-and-package.yml/badge.svg?branch=release"');

    expect(formatAssetSize(1024 * 512)).toBe('512.0 KB');
    expect(formatAssetSize(1024 * 1024 * 4.5)).toBe('4.5 MB');
    expect(formatAssetSize(0)).toBe('—');
  });

  it('generates multi-badge README integration blocks in Markdown and HTML formats', () => {
    expect(STANDARD_WORKFLOWS.length).toBeGreaterThanOrEqual(3);
    expect(STANDARD_WORKFLOWS.map((w) => w.file)).toContain('release-and-package.yml');
    expect(STANDARD_WORKFLOWS.map((w) => w.file)).toContain('ci.yml');
    expect(STANDARD_WORKFLOWS.map((w) => w.file)).toContain('pages.yml');

    const mdBlock = buildReadmeBadgeBlock('my-org/my-app', undefined, 'markdown');
    expect(mdBlock).toContain('[![Release & Package]');
    expect(mdBlock).toContain('[![CI Check]');
    expect(mdBlock).toContain('[![GitHub Pages]');
    expect(mdBlock.split('\n')).toHaveLength(3);

    const htmlBlock = buildReadmeBadgeBlock('my-org/my-app', undefined, 'html');
    expect(htmlBlock).toContain('<p align="left">');
    expect(htmlBlock).toContain('<a href="https://github.com/my-org/my-app/actions/workflows/release-and-package.yml">');
    expect(htmlBlock).toContain('<a href="https://github.com/my-org/my-app/actions/workflows/ci.yml">');
    expect(htmlBlock).toContain('</p>');

    expect(buildReadmeBadgeBlock('', undefined, 'markdown')).toBe('');
  });
});


