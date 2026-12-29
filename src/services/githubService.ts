import pkg from '../../package.json';

export const APP_VERSION: string = typeof pkg?.version === 'string' && pkg.version.trim()
  ? pkg.version.trim()
  : '0.1.0';

export const GITHUB_REPO_STORAGE_KEY = 'planterra_github_repo';

// Matches strict GitHub owner/repo format (letters, digits, dot, hyphen, underscore)
const GITHUB_REPO_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  downloadCount: number;
  downloadUrl: string;
}

export interface GitHubLatestRelease {
  tagName: string;
  name: string;
  htmlUrl: string;
  publishedAt: string;
  prerelease: boolean;
  assets: GitHubReleaseAsset[];
}

export function normalizeGitHubRepo(input: string): string | null {
  let trimmed = input.trim();
  if (!trimmed) return null;

  // Allow pasting full https://github.com/owner/repo URLs
  trimmed = trimmed
    .replace(/^https?:\/\/(?:www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');

  const parts = trimmed.split('/');
  if (parts.length >= 2) {
    trimmed = `${parts[0]}/${parts[1]}`;
  }

  return GITHUB_REPO_RE.test(trimmed) ? trimmed : null;
}

export function loadGitHubRepo(): string {
  try {
    const raw = localStorage.getItem(GITHUB_REPO_STORAGE_KEY);
    if (!raw) return '';
    return normalizeGitHubRepo(raw) || '';
  } catch {
    return '';
  }
}

export function saveGitHubRepo(repo: string): string {
  const normalized = normalizeGitHubRepo(repo);
  try {
    if (normalized) {
      localStorage.setItem(GITHUB_REPO_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(GITHUB_REPO_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return normalized || '';
}

export function getGitHubUrls(repo: string) {
  const clean = normalizeGitHubRepo(repo);
  if (!clean) return null;
  const repoName = clean.split('/')[1];
  const base = `https://github.com/${clean}`;
  return {
    repo: clean,
    repoUrl: base,
    releaseWorkflowUrl: `${base}/actions/workflows/release-and-package.yml`,
    releaseBadgeUrl: `${base}/actions/workflows/release-and-package.yml/badge.svg`,
    ciWorkflowUrl: `${base}/actions/workflows/ci.yml`,
    ciBadgeUrl: `${base}/actions/workflows/ci.yml/badge.svg`,
    releasesUrl: `${base}/releases`,
    latestReleaseUrl: `${base}/releases/latest`,
    packagesUrl: `${base}/pkgs/container/${encodeURIComponent(repoName.toLowerCase())}`,
    imageRef: `ghcr.io/${clean.toLowerCase()}`,
    compareUrl: (fromTag: string, toTag: string) =>
      `${base}/compare/${encodeURIComponent(fromTag)}...${encodeURIComponent(toTag)}`,
  };
}

export interface WorkflowBadgeOptions {
  workflow: string;
  branch?: string;
  event?: string;
  style?: 'flat' | 'flat-square' | 'for-the-badge' | 'plastic' | 'social' | string;
  label?: string;
}

export function buildWorkflowBadgeUrl(repo: string, options: WorkflowBadgeOptions, cacheBust?: number): string {
  const clean = normalizeGitHubRepo(repo);
  if (!clean) return '';
  const wf = options.workflow.trim().replace(/^\/+/, '');
  const url = new URL(`https://github.com/${clean}/actions/workflows/${wf}/badge.svg`);
  if (options.branch?.trim()) url.searchParams.set('branch', options.branch.trim());
  if (options.event?.trim()) url.searchParams.set('event', options.event.trim());
  if (options.style?.trim() && options.style !== 'flat') url.searchParams.set('style', options.style.trim());
  if (options.label?.trim()) url.searchParams.set('label', options.label.trim());
  if (cacheBust) url.searchParams.set('t', String(cacheBust));
  return url.toString();
}

export function buildWorkflowActionUrl(repo: string, workflow: string): string {
  const clean = normalizeGitHubRepo(repo);
  if (!clean) return '';
  const wf = workflow.trim().replace(/^\/+/, '');
  return `https://github.com/${clean}/actions/workflows/${wf}`;
}

export function buildWorkflowSnippets(repo: string, options: WorkflowBadgeOptions) {
  const badgeUrl = buildWorkflowBadgeUrl(repo, options);
  const actionUrl = buildWorkflowActionUrl(repo, options.workflow);
  const title = options.label?.trim() || options.workflow.replace(/\.ya?ml$/i, '').replace(/[-_]/g, ' ');
  return {
    badgeUrl,
    actionUrl,
    markdown: `[![${title}](${badgeUrl})](${actionUrl})`,
    html: `<a href="${actionUrl}"><img src="${badgeUrl}" alt="${title}" /></a>`,
    rawUrl: badgeUrl,
  };
}

export interface StandardWorkflowItem {
  name: string;
  file: string;
  description: string;
  defaultLabel: string;
}

export const STANDARD_WORKFLOWS: readonly StandardWorkflowItem[] = [
  {
    name: 'Release & Package',
    file: 'release-and-package.yml',
    description: 'Builds cross-platform Tauri binaries (.msi, .exe, .dmg, .app.tar.gz, .AppImage, .deb, .rpm), Web artifact, and GHCR container.',
    defaultLabel: 'Release & Package',
  },
  {
    name: 'CI Verification',
    file: 'ci.yml',
    description: 'TypeScript strict compiler check, linter rules, and Vitest automated test suite.',
    defaultLabel: 'CI Check',
  },
  {
    name: 'GitHub Pages',
    file: 'pages.yml',
    description: 'Builds and deploys static demo workspace to GitHub Pages environment.',
    defaultLabel: 'GitHub Pages',
  },
];

export function buildReadmeBadgeBlock(
  repo: string,
  workflows: Array<{ workflow: string; label?: string; branch?: string; event?: string; style?: string }> = STANDARD_WORKFLOWS.map((w) => ({
    workflow: w.file,
    label: w.defaultLabel,
  })),
  format: 'markdown' | 'html' = 'markdown'
): string {
  const clean = normalizeGitHubRepo(repo);
  if (!clean) return '';
  if (format === 'markdown') {
    return workflows
      .map((w) => buildWorkflowSnippets(clean, { workflow: w.workflow, label: w.label, branch: w.branch, event: w.event, style: w.style }).markdown)
      .join('\n');
  }

  const tags = workflows
    .map((w) => `  ${buildWorkflowSnippets(clean, { workflow: w.workflow, label: w.label, branch: w.branch, event: w.event, style: w.style }).html}`)
    .join('\n');
  return `<p align="left">\n${tags}\n</p>`;
}


function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatAssetSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  prerelease?: boolean;
  draft?: boolean;
  assets?: Array<{
    name?: string;
    size?: number;
    download_count?: number;
    browser_download_url?: string;
  }>;
}

function mapReleasePayload(data: GitHubReleasePayload, clean: string): GitHubLatestRelease {
  const assets: GitHubReleaseAsset[] = (Array.isArray(data.assets) ? data.assets : [])
    .filter((a) => typeof a?.name === 'string' && isSafeHttpsUrl(a?.browser_download_url))
    .map((a) => ({
      name: String(a.name),
      size: Number(a.size) || 0,
      downloadCount: Number(a.download_count) || 0,
      downloadUrl: String(a.browser_download_url),
    }));

  const htmlUrl = isSafeHttpsUrl(data.html_url)
    ? data.html_url
    : `https://github.com/${clean}/releases`;

  return {
    tagName: typeof data.tag_name === 'string' && data.tag_name ? data.tag_name : `v${APP_VERSION}`,
    name: typeof data.name === 'string' && data.name ? data.name : (data.tag_name || `v${APP_VERSION}`),
    htmlUrl,
    publishedAt: typeof data.published_at === 'string' ? data.published_at : '',
    prerelease: Boolean(data.prerelease),
    assets,
  };
}

export async function fetchLatestGitHubRelease(repo: string): Promise<GitHubLatestRelease> {
  const clean = normalizeGitHubRepo(repo);
  if (!clean) {
    throw new Error('Enter a valid GitHub repository (owner/repo).');
  }

  const headers = { Accept: 'application/vnd.github+json' };
  const resp = await fetch(`https://api.github.com/repos/${clean}/releases/latest`, {
    headers,
    signal: AbortSignal.timeout(8000),
  });

  if (resp.status === 404) {
    // /releases/latest excludes pre-releases, so fall back to the newest published release.
    const listResp = await fetch(`https://api.github.com/repos/${clean}/releases?per_page=10`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (listResp.status === 404) {
      throw new Error('Repository not found or is private.');
    }
    if (listResp.status === 403) {
      throw new Error('GitHub API rate limit reached or access denied. Use the direct Releases link below.');
    }
    if (!listResp.ok) {
      throw new Error(`GitHub returned HTTP ${listResp.status}.`);
    }
    const list = (await listResp.json()) as GitHubReleasePayload[];
    const candidate = Array.isArray(list) ? (list.find((r) => !r?.draft) || list[0]) : undefined;
    if (!candidate) {
      throw new Error('No published release found yet.');
    }
    return mapReleasePayload(candidate, clean);
  }
  if (resp.status === 403) {
    throw new Error('GitHub API rate limit reached or access denied. Use the direct Releases link below.');
  }
  if (!resp.ok) {
    throw new Error(`GitHub returned HTTP ${resp.status}.`);
  }

  const data = (await resp.json()) as GitHubReleasePayload;
  return mapReleasePayload(data, clean);
}

export function bumpSemverTag(tag: string, level: 'patch' | 'minor' | 'major'): string {
  const clean = tag.trim().replace(/^v/i, '').split('-')[0].split('+')[0];
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10));
  let major = Number.isFinite(parts[0]) && parts[0] >= 0 ? parts[0] : 0;
  let minor = Number.isFinite(parts[1]) && parts[1] >= 0 ? parts[1] : 1;
  let patch = Number.isFinite(parts[2]) && parts[2] >= 0 ? parts[2] : 0;

  if (level === 'major') {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (level === 'minor') {
    minor += 1;
    patch = 0;
  } else {
    patch += 1;
  }
  return `v${major}.${minor}.${patch}`;
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) => {
    const clean = v.trim().replace(/^v/i, '').split('-')[0].split('+')[0];
    const parts = clean.split('.').map((n) => Number.parseInt(n, 10));
    return [
      Number.isFinite(parts[0]) && parts[0] >= 0 ? parts[0] : 0,
      Number.isFinite(parts[1]) && parts[1] >= 0 ? parts[1] : 0,
      Number.isFinite(parts[2]) && parts[2] >= 0 ? parts[2] : 0,
    ];
  };
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

