import { Citation, Project, ResearchGuide, ResearchSection, ResearchTemplatePreset } from '../types/project';
import { OllamaConfig, promptOllamaModel } from './ollamaService';

export interface ResearchTemplateDefinition {
  id: ResearchTemplatePreset;
  label: string;
  description: string;
  criteria: string[];
}

export const RESEARCH_TEMPLATES: ResearchTemplateDefinition[] = [
  {
    id: 'howto-101',
    label: 'How-To 101 Book',
    description: 'Clear beginner-friendly handbook covering basics, setup, steps, and pitfalls.',
    criteria: [
      'What is it?',
      'How does it work?',
      'Prerequisites & tools needed',
      'Step-by-step usage guide',
      'Common mistakes & safety notes',
      'Key terms & further reading',
    ],
  },
  {
    id: 'skill-md',
    label: 'SKILL.md Playbook',
    description: 'Reusable procedural format structured like an agent/operator skill specification.',
    criteria: [
      'Purpose & when to use',
      'Core concepts & architecture',
      'Workflow / step-by-step procedures',
      'Inputs, parameters & outputs',
      'Constraints, edge cases & verification',
      'Quick reference checklist',
    ],
  },
  {
    id: 'reference-brief',
    label: 'Reference Brief',
    description: 'Neutral digest separating documented facts, context, and open questions.',
    criteria: [
      'Executive summary',
      'Key definitions & concepts',
      'Historical or technical context',
      'Verified facts vs. unverified claims',
      'Practical takeaways for this project',
    ],
  },
  {
    id: 'custom',
    label: 'Custom Criteria',
    description: 'Define your own research questions and guide headings.',
    criteria: [
      'What is it?',
      'Key takeaways',
      'How to apply it',
    ],
  },
];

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
    if (out.length >= 12) break;
  }
  return out;
}

export function formatResearchAsSkillMarkdown(input: {
  title: string;
  url: string;
  tags: string[];
  template: ResearchTemplatePreset;
  overview: string;
  sections: ResearchSection[];
  engineUsed: 'ollama' | 'gemini';
  modelUsed?: string;
  updatedAt: string;
}): string {
  const safeName = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'research-guide';

  const lines: string[] = [
    '---',
    `name: "${safeName}"`,
    `title: "${input.title.replace(/"/g, '\\"')}"`,
    `template: "${input.template}"`,
    ...(input.url ? [`source: "${input.url.replace(/"/g, '\\"')}"`] : []),
    `tags: [${input.tags.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(', ')}]`,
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

  if (input.url) {
    lines.push('---', '', `Source: ${input.url}`);
  }

  return lines.join('\n').trim() + '\n';
}

export function buildResearchCitation(guide: ResearchGuide): Citation | null {
  const safeUrl = sanitizeResearchUrl(guide.url);
  if (!safeUrl) return null;
  return {
    title: guide.title,
    url: safeUrl,
    snippet: guide.overview.slice(0, 220),
    sourceEngine: guide.engineUsed === 'ollama'
      ? `Local Ollama${guide.modelUsed ? ` (${guide.modelUsed})` : ''}`
      : 'Web Research Library',
  };
}

export interface FetchedWebPage {
  url: string;
  finalUrl: string;
  title: string;
  text: string;
  charCount: number;
  fetchedAt: string;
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

export async function fetchWebPageTextClient(url: string): Promise<FetchedWebPage> {
  const safeUrl = sanitizeResearchUrl(url);
  if (!safeUrl) {
    throw new Error('Enter a valid website URL starting with https:// or http://.');
  }
  const resp = await fetch('/api/research/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: safeUrl }),
  });
  const parsed = await safeReadJson<FetchedWebPage & { error?: string }>(resp);
  if (!parsed.isJson) {
    throw new Error('Web fetching requires the PlanTerra backend server. Use "Paste text directly" when running offline with Local Ollama.');
  }
  if (!resp.ok || !parsed.data) {
    throw new Error(parsed.data?.error || `Failed to fetch website (HTTP ${resp.status}).`);
  }
  return parsed.data;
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

function parseMarkdownFallbackSections(rawText: string, criteria: string[]): { overview: string; sections: ResearchSection[] } {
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

export interface RunWebResearchParams {
  project: Project;
  url: string;
  pastedText?: string;
  titleHint?: string;
  tags: string[];
  criteria: string[];
  template: ResearchTemplatePreset;
  onStatus?: (message: string) => void;
}

async function runResearchViaOllama(
  params: RunWebResearchParams,
  ollamaConfig: OllamaConfig,
): Promise<ResearchGuide> {
  const cleanTags = normalizeTags(params.tags);
  const cleanCriteria = params.criteria.map((c) => c.trim()).filter(Boolean).slice(0, 10);
  const activeCriteria = cleanCriteria.length > 0 ? cleanCriteria : RESEARCH_TEMPLATES[0].criteria;

  let sourceUrl = sanitizeResearchUrl(params.url);
  let sourceTitle = (params.titleHint || '').trim();
  let sourceText = (params.pastedText || '').trim();
  let sourceType: 'url' | 'paste' = sourceText ? 'paste' : 'url';

  if (!sourceText) {
    if (!sourceUrl) {
      throw new Error('Enter a website URL or switch to pasted text.');
    }
    params.onStatus?.('Fetching website text...');
    const fetched = await fetchWebPageTextClient(sourceUrl);
    sourceUrl = fetched.finalUrl || sourceUrl;
    if (!sourceTitle) sourceTitle = fetched.title;
    sourceText = fetched.text;
    sourceType = 'url';
  }

  params.onStatus?.(`Analyzing with Local Ollama (${ollamaConfig.selectedModel})...`);

  const systemPrompt = `You are PlanTerra's technical research editor generating a neutral, structured ${params.template === 'skill-md' ? 'SKILL.md playbook' : '101 reference guide'}.
Rules:
- Stay strictly factual, neutral, and grounded in the source text and established evidence.
- Clearly distinguish documented facts from folklore, opinion, fiction, or unverified claims. Never provide instructions for supernatural/paranormal summoning or present ungrounded claims as fact.
- Return valid JSON matching the requested schema.`;

  const prompt = `Summarize this reference into a structured guide matching each criterion below.
Reply with pure valid JSON only:
{
  "title": "Clear guide title",
  "overview": "2-3 sentence objective overview",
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
Source URL: ${sourceUrl || 'Manual paste'}
Tags: ${cleanTags.join(', ') || 'None'}
Criteria to cover in order:
${activeCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}

SOURCE TEXT:
"""
${sourceText.slice(0, 12_000)}
"""`;

  const result = await promptOllamaModel(
    ollamaConfig.endpoint,
    ollamaConfig.selectedModel,
    prompt,
    systemPrompt,
  );

  const parsed = extractJsonObject(result.text);
  let title = sourceTitle || 'Research Guide';
  let overview = '';
  let sections: ResearchSection[] = [];

  if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
    title = String(parsed.title || title).slice(0, 180);
    overview = String(parsed.overview || '').slice(0, 1200);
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
    tags: cleanTags,
    template: params.template,
    overview,
    sections,
    engineUsed: 'ollama',
    modelUsed: result.model,
    updatedAt: nowIso,
  });

  return {
    id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    url: sourceUrl,
    tags: cleanTags,
    criteria: activeCriteria,
    template: params.template,
    overview,
    sections,
    markdown,
    sourceExcerpt: sourceText.slice(0, 1600),
    sourceType,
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
  if (ollamaConfig?.engine === 'ollama') {
    if (!ollamaConfig.endpoint || !ollamaConfig.selectedModel) {
      throw new Error('Local Ollama is selected. Configure your Ollama endpoint and model in Settings first.');
    }
    return await runResearchViaOllama(params, ollamaConfig);
  }

  const cleanTags = normalizeTags(params.tags);
  const cleanCriteria = params.criteria.map((c) => c.trim()).filter(Boolean).slice(0, 10);
  const activeCriteria = cleanCriteria.length > 0 ? cleanCriteria : RESEARCH_TEMPLATES[0].criteria;
  const safeUrl = sanitizeResearchUrl(params.url);
  const pastedText = (params.pastedText || '').trim();

  if (!safeUrl && !pastedText) {
    throw new Error('Provide a valid website URL (https://...) or paste source text.');
  }

  params.onStatus?.(pastedText ? 'Analyzing text with Cloud AI...' : 'Fetching website & analyzing with Cloud AI...');

  let backendUnavailable = false;
  try {
    const resp = await fetch('/api/research/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: safeUrl,
        title: params.titleHint?.trim(),
        sourceText: pastedText || undefined,
        tags: cleanTags,
        criteria: activeCriteria,
        template: params.template,
        projectContext: `${params.project.name} (${params.project.category})`,
      }),
    });
    const parsed = await safeReadJson<{
      title: string;
      url: string;
      overview: string;
      sections: ResearchSection[];
      sourceExcerpt?: string;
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
      const markdown = formatResearchAsSkillMarkdown({
        title,
        url: urlOut,
        tags: cleanTags,
        template: params.template,
        overview: parsed.data.overview || '',
        sections: parsed.data.sections || [],
        engineUsed: 'gemini',
        modelUsed: parsed.data.modelUsed,
        updatedAt: nowIso,
      });
      return {
        id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        url: urlOut,
        tags: cleanTags,
        criteria: activeCriteria,
        template: params.template,
        overview: parsed.data.overview || '',
        sections: parsed.data.sections || [],
        markdown,
        sourceExcerpt: parsed.data.sourceExcerpt,
        sourceType: pastedText ? 'paste' : 'url',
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

  if (backendUnavailable && ollamaConfig?.endpoint && ollamaConfig?.selectedModel) {
    return await runResearchViaOllama(params, ollamaConfig);
  }

  throw new Error('The hosted research backend is unavailable. Switch AI Engine to Local Ollama in Settings and paste text directly to research offline.');
}
