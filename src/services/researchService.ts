import {
  Citation,
  DistillationMode,
  LocalInstructionProfile,
  Project,
  ResearchGuide,
  ResearchSection,
  ResearchTemplatePreset,
} from '../types/project';
import { OllamaConfig, getTauriInvoke, promptOllamaModel } from './ollamaService';

export const INSTRUCTION_PROFILES_STORAGE_KEY = 'planterra_ollama_instruction_profiles';
export const ACTIVE_PROFILE_STORAGE_KEY = 'planterra_active_instruction_profile';

export interface ResearchTemplateDefinition {
  id: ResearchTemplatePreset;
  label: string;
  description: string;
  criteria: string[];
}

export const RESEARCH_TEMPLATES: ResearchTemplateDefinition[] = [
  {
    id: 'skill-md',
    label: 'SKILL.md Playbook',
    description: 'Reusable agent/operator spec with actionable steps, parameters, and caveats.',
    criteria: [
      'Purpose & when to use',
      'Core concepts & structure',
      'Actionable how-to steps',
      'Inputs, prerequisites & outputs',
      'Constraints, edge cases & verification',
      'Ambiguous exploration notes & open questions',
    ],
  },
  {
    id: 'howto-101',
    label: 'How-To 101 Book',
    description: 'Beginner-friendly handbook covering basics, setup, steps, and pitfalls.',
    criteria: [
      'What is it?',
      'How does it work?',
      'Prerequisites & tools needed',
      'Step-by-step usage guide',
      'Common mistakes & safety notes',
      'Open questions & further reading',
    ],
  },
  {
    id: 'reference-brief',
    label: 'Reference Brief',
    description: 'Neutral digest separating documented facts, context, and differing viewpoints.',
    criteria: [
      'Executive summary',
      'Key definitions & concepts',
      'Historical or technical context',
      'Verified facts vs. unverified claims',
      'Ambiguous areas & follow-up topics',
    ],
  },
  {
    id: 'custom',
    label: 'Custom Criteria',
    description: 'Define your own research questions and SKILL.md section headings.',
    criteria: [
      'What is it?',
      'Actionable takeaways',
      'Ambiguous exploration notes',
    ],
  },
];

export const DEFAULT_INSTRUCTION_PROFILES: LocalInstructionProfile[] = [
  {
    id: 'prof_skill_extractor',
    name: 'SKILL.md Knowledge Extractor',
    description: 'Turns crawled docs or wiki pages into compact, structured operator handbooks with explicit uncertainties.',
    model: '',
    systemInstruction:
      'Extract crisp, reusable SKILL.md documentation from the source. Prioritize concrete terminology, structured workflows, and clear caveats. Clearly flag ambiguities, conflicting claims, or non-factual lore in ambiguousNotes.',
    defaultTemplate: 'skill-md',
    defaultTags: ['skill', 'reference'],
    distillationMode: 'structured',
    updatedAt: '2026-12-29T00:00:00.000Z',
  },
  {
    id: 'prof_howto_editor',
    name: 'How-To 101 Field Editor',
    description: 'Beginner-friendly explainer focused on prerequisites, practical steps, and common pitfalls.',
    model: '',
    systemInstruction:
      'Write like a clear, patient technical handbook author. Break concepts down from first principles, avoid unnecessary jargon, and list practical step-by-step actions alongside mistakes to avoid.',
    defaultTemplate: 'howto-101',
    defaultTags: ['howto', '101'],
    distillationMode: 'detailed',
    updatedAt: '2026-12-29T00:00:00.000Z',
  },
  {
    id: 'prof_concise_distiller',
    name: 'Compact Cheat-Sheet Distiller',
    description: 'Aggressively compresses long crawled references into short bullet lists for fast local review.',
    model: '',
    systemInstruction:
      'Be extremely concise. Omit filler prose, keep every bullet under 20 words, and preserve only verified facts, actionable steps, and unresolved ambiguities worth revisiting.',
    defaultTemplate: 'reference-brief',
    defaultTags: ['cheat-sheet', 'distilled'],
    distillationMode: 'concise',
    updatedAt: '2026-12-29T00:00:00.000Z',
  },
];

export function loadInstructionProfiles(): LocalInstructionProfile[] {
  try {
    const raw = localStorage.getItem(INSTRUCTION_PROFILES_STORAGE_KEY);
    if (!raw) return DEFAULT_INSTRUCTION_PROFILES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_INSTRUCTION_PROFILES;
    return parsed.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string');
  } catch {
    return DEFAULT_INSTRUCTION_PROFILES;
  }
}

export function saveInstructionProfiles(profiles: LocalInstructionProfile[]): void {
  try {
    localStorage.setItem(INSTRUCTION_PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage errors
  }
}

export function loadActiveInstructionProfileId(profiles: LocalInstructionProfile[]): string {
  try {
    const raw = localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
    if (raw && profiles.some((p) => p.id === raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return profiles[0]?.id || DEFAULT_INSTRUCTION_PROFILES[0].id;
}

export function saveActiveInstructionProfileId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, id);
  } catch {
    // Ignore storage errors
  }
}

export function buildOllamaModelfile(profile: LocalInstructionProfile, fallbackModel = 'llama3.2'): string {
  const baseModel = (profile.model || fallbackModel || 'llama3.2').trim();
  const escapedSystem = profile.systemInstruction.replace(/"""/g, '\\"\\"\\"').trim();
  const temp =
    profile.distillationMode === 'concise'
      ? '0.2'
      : profile.distillationMode === 'structured'
        ? '0.3'
        : '0.4';
  return [
    `# Ollama Modelfile exported from PlanTerra`,
    `# Profile: ${profile.name}`,
    `FROM ${baseModel}`,
    `PARAMETER temperature ${temp}`,
    `SYSTEM """`,
    `You are PlanTerra's local research and SKILL.md editor.`,
    `Stay objective, separate documented facts from folklore/fiction or unverified claims, and record uncertainties in ambiguous exploration notes.`,
    escapedSystem,
    `"""`,
  ].join('\n');
}

export function sanitizeResearchUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject invalid URLs
  }
  return '';
}

export function normalizeTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawTags) {
    const clean = raw.trim().replace(/^#+/, '').slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 14) break;
  }
  return out;
}

export function formatResearchAsSkillMarkdown(input: {
  title: string;
  url: string;
  crawledUrls?: string[];
  tags: string[];
  template: ResearchTemplatePreset;
  overview: string;
  howToSteps?: string[];
  sections: ResearchSection[];
  ambiguousNotes?: string[];
  instructionProfileName?: string;
  engineUsed: 'ollama' | 'gemini';
  modelUsed?: string;
  updatedAt: string;
}): string {
  const safeName =
    input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'research-skill';

  const lines: string[] = [
    '---',
    `name: "${safeName}"`,
    `title: "${input.title.replace(/"/g, '\\"')}"`,
    `template: "${input.template}"`,
    ...(input.url ? [`source: "${input.url.replace(/"/g, '\\"')}"`] : []),
    ...(input.crawledUrls && input.crawledUrls.length > 1
      ? [`pages_crawled: ${input.crawledUrls.length}`]
      : []),
    `tags: [${input.tags.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(', ')}]`,
    ...(input.instructionProfileName
      ? [`profile: "${input.instructionProfileName.replace(/"/g, '\\"')}"`]
      : []),
    `engine: "${input.engineUsed}${input.modelUsed ? `:${input.modelUsed}` : ''}"`,
    `updated: "${input.updatedAt.slice(0, 10)}"`,
    '---',
    '',
    `# ${input.title}`,
    '',
  ];

  if (input.overview.trim()) {
    lines.push(input.overview.trim(), '');
  }

  if (input.howToSteps && input.howToSteps.length > 0) {
    lines.push('## Actionable How-To Steps', '');
    input.howToSteps.forEach((step, idx) => {
      if (step.trim()) lines.push(`${idx + 1}. ${step.trim()}`);
    });
    lines.push('');
  }

  for (const section of input.sections) {
    lines.push(`## ${section.heading}`, '');
    if (section.content.trim()) {
      lines.push(section.content.trim(), '');
    }
    if (section.bullets && section.bullets.length > 0) {
      for (const bullet of section.bullets) {
        if (bullet.trim()) lines.push(`- ${bullet.trim()}`);
      }
      lines.push('');
    }
  }

  if (input.ambiguousNotes && input.ambiguousNotes.length > 0) {
    lines.push('## Ambiguous Exploration Notes & Open Questions', '');
    for (const note of input.ambiguousNotes) {
      if (note.trim()) lines.push(`- ${note.trim()}`);
    }
    lines.push('');
  }

  const allUrls = Array.from(
    new Set([input.url, ...(input.crawledUrls || [])].map(sanitizeResearchUrl).filter(Boolean)),
  );
  if (allUrls.length > 0) {
    lines.push('---', '', '### Sources');
    for (const u of allUrls) {
      lines.push(`- ${u}`);
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function exportSkillBundleMarkdown(docs: ResearchGuide[], bundleTitle = 'PlanTerra Skills Bundle'): string {
  const header = [
    `# ${bundleTitle}`,
    '',
    `Exported: ${new Date().toISOString().slice(0, 10)} · ${docs.length} cached skill document${docs.length === 1 ? '' : 's'}`,
    '',
    '## Table of Contents',
    ...docs.map((d, idx) => `${idx + 1}. **${d.title}**${d.tags.length ? ` _(${d.tags.join(', ')})_` : ''}`),
    '',
    '---',
    '',
  ].join('\n');

  return header + docs.map((d) => d.markdown.trim()).join('\n\n---\n\n') + '\n';
}

export function buildResearchCitation(guide: ResearchGuide): Citation | null {
  const safeUrl = sanitizeResearchUrl(guide.url);
  if (!safeUrl) return null;
  return {
    title: guide.title,
    url: safeUrl,
    snippet: guide.overview.slice(0, 220),
    sourceEngine:
      guide.engineUsed === 'ollama'
        ? `Local Ollama${guide.modelUsed ? ` (${guide.modelUsed})` : ''}`
        : 'Research & Skills Manager',
  };
}

export interface FetchedWebPage {
  url: string;
  finalUrl: string;
  title: string;
  text: string;
  charCount: number;
  fetchedAt: string;
  crawledUrls: string[];
  pagesCrawled: number;
}

async function safeReadJson<T>(resp: Response): Promise<{ isJson: boolean; data: T | null }> {
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return { isJson: false, data: null };
  try {
    return { isJson: true, data: (await resp.json()) as T };
  } catch {
    return { isJson: false, data: null };
  }
}

export async function fetchWebPageTextClient(url: string, maxPages = 1): Promise<FetchedWebPage> {
  const safeUrl = sanitizeResearchUrl(url);
  if (!safeUrl) {
    throw new Error('Enter a valid website URL starting with https:// or http://.');
  }
  const boundedPages = Math.min(5, Math.max(1, Math.round(maxPages || 1)));

  // Inside Tauri desktop builds, crawl directly via the native SSRF-hardened Rust reqwest bridge
  const tauriInvoke = getTauriInvoke();
  if (tauriInvoke) {
    try {
      const nativeResult = (await tauriInvoke('fetch_web_url_native', {
        url: safeUrl,
        maxPages: boundedPages,
      })) as (Partial<FetchedWebPage> & { error?: string }) | null;
      if (nativeResult && typeof nativeResult.text === 'string' && nativeResult.text.length > 0) {
        return {
          url: nativeResult.url || safeUrl,
          finalUrl: nativeResult.finalUrl || safeUrl,
          title: nativeResult.title || safeUrl,
          text: nativeResult.text,
          charCount: Number(nativeResult.charCount) || nativeResult.text.length,
          fetchedAt: nativeResult.fetchedAt || new Date().toISOString(),
          crawledUrls: Array.isArray(nativeResult.crawledUrls)
            ? nativeResult.crawledUrls
            : [nativeResult.finalUrl || safeUrl],
          pagesCrawled: Number(nativeResult.pagesCrawled) || 1,
        };
      }
    } catch (nativeErr: unknown) {
      const msg = typeof nativeErr === 'string' ? nativeErr : nativeErr instanceof Error ? nativeErr.message : '';
      if (!/command .* not found|unknown command/i.test(msg)) {
        throw new Error(msg || 'Failed to crawl website natively.');
      }
    }
  }

  const resp = await fetch('/api/research/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: safeUrl,
      maxPages: boundedPages,
    }),
  });
  const parsed = await safeReadJson<FetchedWebPage & { error?: string }>(resp);
  if (!parsed.isJson) {
    throw new Error('Web crawling requires the PlanTerra backend server or Desktop app. Use "Paste Text" when running browser-only offline with Local Ollama.');
  }
  if (!resp.ok || !parsed.data) {
    throw new Error(parsed.data?.error || `Failed to crawl website (HTTP ${resp.status}).`);
  }
  return {
    ...parsed.data,
    crawledUrls: Array.isArray(parsed.data.crawledUrls) ? parsed.data.crawledUrls : [parsed.data.finalUrl || safeUrl],
    pagesCrawled: Number(parsed.data.pagesCrawled) || 1,
  };
}

function extractJsonObject(raw: string): Record<string, any> | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function parseMarkdownFallbackSections(
  rawText: string,
  criteria: string[],
): { overview: string; sections: ResearchSection[] } {
  const cleaned = rawText.trim();
  const parts = cleaned.split(/\n#{2,3}\s+/);
  if (parts.length <= 1) {
    return {
      overview: cleaned.slice(0, 500),
      sections: [
        {
          heading: criteria[0] || 'Research Notes',
          content: cleaned.slice(0, 3500),
        },
      ],
    };
  }
  const overview = parts[0].replace(/^#\s+.*\n?/, '').trim().slice(0, 800);
  const sections: ResearchSection[] = parts.slice(1, 12).map((chunk) => {
    const newlineIdx = chunk.indexOf('\n');
    const heading = (newlineIdx === -1 ? chunk : chunk.slice(0, newlineIdx)).trim().slice(0, 140) || 'Notes';
    const body = newlineIdx === -1 ? '' : chunk.slice(newlineIdx + 1).trim();
    const bullets: string[] = [];
    const proseLines: string[] = [];
    for (const line of body.split('\n')) {
      const m = /^[-*]\s+(.+)/.exec(line.trim());
      if (m) bullets.push(m[1].trim());
      else if (line.trim()) proseLines.push(line.trim());
    }
    return {
      heading,
      content: proseLines.join('\n').slice(0, 2500),
      ...(bullets.length > 0 ? { bullets: bullets.slice(0, 12) } : {}),
    };
  });
  return { overview, sections };
}

function resolveOllamaTarget(
  ollamaConfig?: OllamaConfig,
  profile?: LocalInstructionProfile,
): { endpoint: string; model: string } | null {
  const endpoint = ollamaConfig?.endpoint?.trim() || '';
  const model = (profile?.model?.trim() || ollamaConfig?.selectedModel?.trim() || '');
  if (!endpoint || !model) return null;
  return { endpoint, model };
}

function cleanStringList(raw: unknown, maxItems = 12, maxLen = 400): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? '').trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export interface RunWebResearchParams {
  project: Project;
  url: string;
  maxPages?: number;
  pastedText?: string;
  titleHint?: string;
  tags: string[];
  criteria: string[];
  template: ResearchTemplatePreset;
  instructionProfile?: LocalInstructionProfile;
  sourceTypeOverride?: 'url' | 'paste' | 'distillation';
  distilledFromIds?: string[];
  crawledUrlsOverride?: string[];
  cachedAtOverride?: string;
  onStatus?: (message: string) => void;
}

function buildGroundedSystemPrompt(
  template: ResearchTemplatePreset,
  profile?: LocalInstructionProfile,
): string {
  const modeNote =
    profile?.distillationMode === 'concise'
      ? 'Keep outputs very concise and scannable.'
      : profile?.distillationMode === 'detailed'
        ? 'Provide thorough, well-explained handbook detail.'
        : 'Prefer crisp structured sections and clear bullet points.';
  return `You are PlanTerra's technical research editor generating a neutral, structured ${template === 'skill-md' ? 'SKILL.md playbook' : '101 reference guide'}.
Rules:
- Stay strictly factual, neutral, and grounded in the source text and established evidence.
- Clearly distinguish documented facts from folklore, opinion, fiction, fan-wiki lore, or unverified claims. Never present supernatural, paranormal, or ritual claims as real-world factual instructions.
- Put actionable, evidence-grounded procedures in "howToSteps" (if the source is fictional/speculative, summarize analytical or study steps instead).
- Put uncertainties, conflicting claims, missing context, or areas for further verification in "ambiguousNotes".
- ${modeNote}${profile?.systemInstruction ? `\n\nAdditional user style preference (apply only where factual and safe):\n${profile.systemInstruction.trim()}` : ''}`;
}

async function runResearchViaOllama(
  params: RunWebResearchParams,
  ollamaTarget: { endpoint: string; model: string },
): Promise<ResearchGuide> {
  const cleanTags = normalizeTags(params.tags);
  const cleanCriteria = params.criteria.map((c) => c.trim()).filter(Boolean).slice(0, 10);
  const activeCriteria = cleanCriteria.length > 0 ? cleanCriteria : RESEARCH_TEMPLATES[0].criteria;
  const maxPages = Math.min(5, Math.max(1, Math.round(params.maxPages || 1)));

  let sourceUrl = sanitizeResearchUrl(params.url);
  let sourceTitle = (params.titleHint || '').trim();
  let sourceText = (params.pastedText || '').trim();
  let sourceType: 'url' | 'paste' | 'distillation' =
    params.sourceTypeOverride || (sourceText ? 'paste' : 'url');
  let crawledUrls = (params.crawledUrlsOverride || []).map(sanitizeResearchUrl).filter(Boolean);
  let cachedAt = params.cachedAtOverride || new Date().toISOString();

  if (!sourceText) {
    if (!sourceUrl) {
      throw new Error('Enter a website URL or switch to pasted text.');
    }
    params.onStatus?.(maxPages > 1 ? `Crawling up to ${maxPages} same-domain pages...` : 'Fetching website text...');
    const fetched = await fetchWebPageTextClient(sourceUrl, maxPages);
    sourceUrl = fetched.finalUrl || sourceUrl;
    if (!sourceTitle) sourceTitle = fetched.title;
    sourceText = fetched.text;
    crawledUrls = fetched.crawledUrls;
    cachedAt = fetched.fetchedAt;
    sourceType = 'url';
  } else if (crawledUrls.length === 0 && sourceUrl) {
    crawledUrls = [sourceUrl];
  }

  params.onStatus?.(`Distilling with Local Ollama (${ollamaTarget.model})...`);

  const systemPrompt = `${buildGroundedSystemPrompt(params.template, params.instructionProfile)}\n- Return pure valid JSON only.`;
  const prompt = `Summarize this reference into a structured SKILL.md guide matching every field below.
Reply with pure valid JSON only:
{
  "title": "Clear guide title",
  "overview": "2-3 sentence objective overview",
  "howToSteps": ["Concrete step 1", "Concrete step 2"],
  "ambiguousNotes": ["Uncertainty, differing interpretation, or follow-up question"],
  "sections": [
    {
      "heading": "Criterion heading",
      "content": "Concise neutral explanation",
      "bullets": ["Key point 1", "Key point 2"]
    }
  ]
}

Project: ${params.project.name} (${params.project.category})
Title hint: ${sourceTitle || 'Untitled'}
Source URL(s): ${crawledUrls.join(', ') || 'Manual paste'}
Tags: ${cleanTags.join(', ') || 'None'}
Criteria to cover in order:
${activeCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}

SOURCE TEXT:
"""
${sourceText.slice(0, 14_000)}
"""`;

  const result = await promptOllamaModel(
    ollamaTarget.endpoint,
    ollamaTarget.model,
    prompt,
    systemPrompt,
  );

  const parsed = extractJsonObject(result.text);
  let title = sourceTitle || 'Research Guide';
  let overview = '';
  let howToSteps: string[] = [];
  let ambiguousNotes: string[] = [];
  let sections: ResearchSection[] = [];

  if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
    title = String(parsed.title || title).slice(0, 180);
    overview = String(parsed.overview || '').slice(0, 1200);
    howToSteps = cleanStringList(parsed.howToSteps, 12, 400);
    ambiguousNotes = cleanStringList(parsed.ambiguousNotes, 10, 400);
    sections = parsed.sections.slice(0, 12).map((s: any, idx: number) => ({
      heading: String(s?.heading || activeCriteria[idx] || `Section ${idx + 1}`).slice(0, 140),
      content: String(s?.content || '').slice(0, 3000),
      ...(Array.isArray(s?.bullets) && s.bullets.length > 0
        ? { bullets: s.bullets.map((b: unknown) => String(b).slice(0, 400)).slice(0, 12) }
        : {}),
    }));
  } else {
    const fallback = parseMarkdownFallbackSections(result.text, activeCriteria);
    overview = fallback.overview;
    sections = fallback.sections;
  }

  const nowIso = new Date().toISOString();
  const markdown = formatResearchAsSkillMarkdown({
    title,
    url: sourceUrl,
    crawledUrls,
    tags: cleanTags,
    template: params.template,
    overview,
    howToSteps,
    sections,
    ambiguousNotes,
    instructionProfileName: params.instructionProfile?.name,
    engineUsed: 'ollama',
    modelUsed: result.model,
    updatedAt: nowIso,
  });

  return {
    id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    url: sourceUrl,
    crawledUrls,
    tags: cleanTags,
    criteria: activeCriteria,
    template: params.template,
    overview,
    howToSteps,
    ambiguousNotes,
    sections,
    markdown,
    sourceExcerpt: sourceText.slice(0, 1600),
    cachedText: sourceText.slice(0, 14_000),
    cachedAt,
    sourceType,
    ...(params.distilledFromIds?.length ? { distilledFromIds: params.distilledFromIds } : {}),
    ...(params.instructionProfile
      ? {
          instructionProfileId: params.instructionProfile.id,
          instructionProfileName: params.instructionProfile.name,
        }
      : {}),
    engineUsed: 'ollama',
    modelUsed: result.model,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function runWebResearch(
  params: RunWebResearchParams,
  ollamaConfig?: OllamaConfig,
): Promise<ResearchGuide> {
  const ollamaTarget = resolveOllamaTarget(ollamaConfig, params.instructionProfile);
  if (ollamaConfig?.engine === 'ollama') {
    if (!ollamaTarget) {
      throw new Error('Local Ollama is selected. Configure your Ollama endpoint and model in Settings or Local Model Instructions.');
    }
    return await runResearchViaOllama(params, ollamaTarget);
  }

  const cleanTags = normalizeTags(params.tags);
  const cleanCriteria = params.criteria.map((c) => c.trim()).filter(Boolean).slice(0, 10);
  const activeCriteria = cleanCriteria.length > 0 ? cleanCriteria : RESEARCH_TEMPLATES[0].criteria;
  const maxPages = Math.min(5, Math.max(1, Math.round(params.maxPages || 1)));
  const safeUrl = sanitizeResearchUrl(params.url);
  const pastedText = (params.pastedText || '').trim();

  if (!safeUrl && !pastedText) {
    throw new Error('Provide a valid website URL (https://...) or paste source text.');
  }

  params.onStatus?.(
    pastedText
      ? 'Analyzing reference with Cloud AI...'
      : maxPages > 1
        ? `Crawling up to ${maxPages} pages & analyzing...`
        : 'Fetching website & analyzing with Cloud AI...',
  );

  let backendUnavailable = false;
  try {
    const resp = await fetch('/api/research/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: safeUrl,
        maxPages,
        title: params.titleHint?.trim(),
        sourceText: pastedText || undefined,
        customSystemInstruction: params.instructionProfile?.systemInstruction || undefined,
        tags: cleanTags,
        criteria: activeCriteria,
        template: params.template,
        projectContext: `${params.project.name} (${params.project.category})`,
      }),
    });
    const parsed = await safeReadJson<{
      title: string;
      url: string;
      crawledUrls?: string[];
      overview: string;
      howToSteps?: string[];
      ambiguousNotes?: string[];
      sections: ResearchSection[];
      sourceExcerpt?: string;
      cachedText?: string;
      engineUsed: 'gemini';
      modelUsed?: string;
      error?: string;
    }>(resp);

    if (parsed.isJson) {
      if (!resp.ok || !parsed.data) {
        throw new Error(parsed.data?.error || `Server responded with HTTP ${resp.status}.`);
      }
      const nowIso = new Date().toISOString();
      const title = parsed.data.title || params.titleHint?.trim() || 'Research Guide';
      const urlOut = sanitizeResearchUrl(parsed.data.url || safeUrl);
      const crawledUrls = Array.isArray(parsed.data.crawledUrls) && parsed.data.crawledUrls.length > 0
        ? parsed.data.crawledUrls.map(sanitizeResearchUrl).filter(Boolean)
        : (params.crawledUrlsOverride || (urlOut ? [urlOut] : []));
      const howToSteps = cleanStringList(parsed.data.howToSteps, 12, 400);
      const ambiguousNotes = cleanStringList(parsed.data.ambiguousNotes, 10, 400);
      const markdown = formatResearchAsSkillMarkdown({
        title,
        url: urlOut,
        crawledUrls,
        tags: cleanTags,
        template: params.template,
        overview: parsed.data.overview || '',
        howToSteps,
        sections: parsed.data.sections || [],
        ambiguousNotes,
        instructionProfileName: params.instructionProfile?.name,
        engineUsed: 'gemini',
        modelUsed: parsed.data.modelUsed,
        updatedAt: nowIso,
      });
      return {
        id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        url: urlOut,
        crawledUrls,
        tags: cleanTags,
        criteria: activeCriteria,
        template: params.template,
        overview: parsed.data.overview || '',
        howToSteps,
        ambiguousNotes,
        sections: parsed.data.sections || [],
        markdown,
        sourceExcerpt: parsed.data.sourceExcerpt,
        cachedText: parsed.data.cachedText || pastedText.slice(0, 14_000),
        cachedAt: params.cachedAtOverride || nowIso,
        sourceType: params.sourceTypeOverride || (pastedText ? 'paste' : 'url'),
        ...(params.distilledFromIds?.length ? { distilledFromIds: params.distilledFromIds } : {}),
        ...(params.instructionProfile
          ? {
              instructionProfileId: params.instructionProfile.id,
              instructionProfileName: params.instructionProfile.name,
            }
          : {}),
        engineUsed: 'gemini',
        modelUsed: parsed.data.modelUsed,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }
    backendUnavailable = true;
  } catch (err: unknown) {
    if (err instanceof TypeError || (err instanceof Error && /did not match the expected pattern|unexpected token/i.test(err.message))) {
      backendUnavailable = true;
    } else {
      throw err;
    }
  }

  if (backendUnavailable && ollamaTarget) {
    return await runResearchViaOllama(params, ollamaTarget);
  }

  throw new Error('The hosted research backend is unavailable. Switch AI Engine to Local Ollama in Settings and paste text directly to research offline.');
}

export async function distillResearchGuides(params: {
  project: Project;
  docs: ResearchGuide[];
  instructionProfile: LocalInstructionProfile;
  titleOverride?: string;
  ollamaConfig?: OllamaConfig;
  onStatus?: (message: string) => void;
}): Promise<ResearchGuide> {
  const { project, docs, instructionProfile, ollamaConfig, onStatus } = params;
  if (!docs.length) {
    throw new Error('Select at least one cached SKILL.md document to distill.');
  }

  const combinedTags = normalizeTags([
    ...instructionProfile.defaultTags,
    ...docs.flatMap((d) => d.tags || []),
    'distilled',
  ]);
  const combinedUrls = Array.from(
    new Set(docs.flatMap((d) => [d.url, ...(d.crawledUrls || [])]).map(sanitizeResearchUrl).filter(Boolean)),
  );
  const perDocBudget = Math.max(1800, Math.floor(13_000 / docs.length));
  const combinedSource = docs
    .map((doc, idx) => {
      const body = (doc.cachedText || doc.markdown || doc.sourceExcerpt || doc.overview).slice(0, perDocBudget);
      return `=== DOCUMENT ${idx + 1}: ${doc.title} ===\nURL: ${doc.url || 'Manual paste'}\nTags: ${doc.tags.join(', ') || 'None'}\n\n${body}`;
    })
    .join('\n\n');

  const templateDef =
    RESEARCH_TEMPLATES.find((t) => t.id === instructionProfile.defaultTemplate) || RESEARCH_TEMPLATES[0];

  const synthesizedTitle =
    params.titleOverride?.trim() ||
    (docs.length === 1
      ? `${docs[0].title} (${instructionProfile.name})`
      : `Distilled Skill: ${docs[0].title}${docs.length > 1 ? ` + ${docs.length - 1} more` : ''}`);

  const result = await runWebResearch(
    {
      project,
      url: docs.length === 1 ? docs[0].url : combinedUrls[0] || '',
      pastedText: combinedSource,
      titleHint: synthesizedTitle,
      tags: combinedTags,
      criteria: templateDef.criteria,
      template: instructionProfile.defaultTemplate,
      instructionProfile,
      sourceTypeOverride: 'distillation',
      distilledFromIds: docs.map((d) => d.id),
      crawledUrlsOverride: combinedUrls,
      cachedAtOverride: new Date().toISOString(),
      onStatus,
    },
    ollamaConfig,
  );

  const customTitle = params.titleOverride?.trim();
  if (customTitle) {
    const markdown = formatResearchAsSkillMarkdown({
      title: customTitle,
      url: result.url,
      crawledUrls: result.crawledUrls,
      tags: result.tags,
      template: result.template,
      overview: result.overview,
      howToSteps: result.howToSteps,
      sections: result.sections,
      ambiguousNotes: result.ambiguousNotes,
      instructionProfileName: result.instructionProfileName,
      engineUsed: result.engineUsed,
      modelUsed: result.modelUsed,
      updatedAt: result.updatedAt,
    });
    return { ...result, title: customTitle, markdown };
  }

  return result;
}
