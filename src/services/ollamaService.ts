export const DEFAULT_OLLAMA_ENDPOINT = 'http://localhost:11434';
export const OLLAMA_STORAGE_KEY = 'planterra_ollama_config';

export interface OllamaConfig {
  endpoint: string;
  selectedModel: string;
}

export interface OllamaModelInfo {
  name: string;
  size: number;
  modifiedAt: string;
  family: string;
  parameterSize: string;
  quantizationLevel: string;
  format: string;
}

export interface OllamaGenerateResult {
  model: string;
  text: string;
  totalDurationMs?: number;
}

const BLOCKED_METADATA_HOSTS = new Set([
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

function isLinkLocalMetadataHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_METADATA_HOSTS.has(lower)) return true;
  if (lower.startsWith('169.254.')) return true;
  if (lower.startsWith('::ffff:169.254.') || lower.startsWith('::ffff:a9fe:')) return true;
  if (lower.startsWith('fe80:')) return true;
  return false;
}

export function isLoopbackHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0:0:0:0:0:0:0:1' ||
    lower.endsWith('.localhost')
  );
}

/**
 * Validates and normalizes an Ollama base endpoint URL.
 * Accepts http/https URLs (defaulting to http:// when scheme is omitted),
 * strips accidental API suffixes (/api/tags, /api, /v1), query strings, and hashes,
 * and rejects unsafe schemes, embedded credentials, and cloud metadata hosts.
 */
export function normalizeOllamaEndpoint(input: string): string | null {
  let trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    // Reject non-network URI schemes such as javascript:, data:, or file:
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d+(?:\/|$))/.test(trimmed)) {
      return null;
    }
    trimmed = `http://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (!parsed.hostname || isLinkLocalMetadataHost(parsed.hostname)) return null;

  let pathname = parsed.pathname.replace(/\/+$/, '');
  pathname = pathname.replace(/\/(?:api\/(?:tags|generate|chat|version)|api|v1)$/i, '');
  pathname = pathname.replace(/\/+$/, '');

  return `${parsed.origin}${pathname}`;
}

export function loadOllamaConfig(): OllamaConfig {
  try {
    const raw = localStorage.getItem(OLLAMA_STORAGE_KEY);
    if (!raw) return { endpoint: '', selectedModel: '' };
    const parsed = JSON.parse(raw) as Partial<OllamaConfig> | null;
    const endpoint = typeof parsed?.endpoint === 'string'
      ? normalizeOllamaEndpoint(parsed.endpoint) || ''
      : '';
    const selectedModel = typeof parsed?.selectedModel === 'string'
      ? parsed.selectedModel.trim().slice(0, 200)
      : '';
    return { endpoint, selectedModel };
  } catch {
    return { endpoint: '', selectedModel: '' };
  }
}

export function saveOllamaConfig(next: OllamaConfig): OllamaConfig {
  const endpoint = next.endpoint ? normalizeOllamaEndpoint(next.endpoint) || '' : '';
  const selectedModel = typeof next.selectedModel === 'string'
    ? next.selectedModel.trim().slice(0, 200)
    : '';
  const clean: OllamaConfig = { endpoint, selectedModel: endpoint ? selectedModel : '' };
  try {
    if (clean.endpoint || clean.selectedModel) {
      localStorage.setItem(OLLAMA_STORAGE_KEY, JSON.stringify(clean));
    } else {
      localStorage.removeItem(OLLAMA_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing quota)
  }
  return clean;
}

export function formatModelSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export function isMixedContentEndpoint(endpoint: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(endpoint);
    return (
      window.location.protocol === 'https:' &&
      parsed.protocol === 'http:' &&
      !isLoopbackHostname(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function buildConnectionErrorMessage(endpoint: string, err: unknown): string {
  if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
    return `Connection to ${endpoint} timed out. Make sure Ollama is running and reachable.`;
  }
  if (isMixedContentEndpoint(endpoint)) {
    return `This page is loaded over HTTPS, so the browser blocks plain HTTP requests to non-localhost addresses (${endpoint}). Use http://localhost:11434, an HTTPS endpoint, or the desktop/local app.`;
  }
  const originHint = typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
    ? window.location.origin
    : 'http://localhost:3000';
  return `Could not reach Ollama at ${endpoint}. Confirm Ollama is running (ollama serve), and if blocked by browser CORS, start it with OLLAMA_ORIGINS="${originHint}".`;
}

interface RawOllamaTagModel {
  name?: unknown;
  model?: unknown;
  size?: unknown;
  modified_at?: unknown;
  details?: {
    family?: unknown;
    parameter_size?: unknown;
    quantization_level?: unknown;
    format?: unknown;
  } | null;
}

/**
 * Queries a user-configured Ollama server directly from the client (GET /api/tags).
 */
export async function fetchOllamaModels(endpoint: string): Promise<OllamaModelInfo[]> {
  const normalized = normalizeOllamaEndpoint(endpoint);
  if (!normalized) {
    throw new Error('Enter a valid http:// or https:// Ollama endpoint (for example: http://localhost:11434).');
  }

  let resp: Response;
  try {
    // Omit custom headers on GET so browsers avoid an unnecessary CORS preflight.
    resp = await fetch(`${normalized}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
  } catch (err: unknown) {
    throw new Error(buildConnectionErrorMessage(normalized, err));
  }

  if (!resp.ok) {
    throw new Error(`Ollama returned HTTP ${resp.status} from /api/tags.`);
  }

  const data = (await resp.json().catch(() => null)) as { models?: unknown } | null;
  if (!data || typeof data !== 'object' || !Array.isArray(data.models)) {
    throw new Error(`Unexpected response from ${normalized}/api/tags. Confirm this URL points to an Ollama server.`);
  }

  const models: OllamaModelInfo[] = (data.models as RawOllamaTagModel[])
    .slice(0, 200)
    .map((item) => {
      const name = typeof item?.name === 'string' && item.name.trim()
        ? item.name.trim()
        : typeof item?.model === 'string' && item.model.trim()
          ? item.model.trim()
          : '';
      const details = item?.details && typeof item.details === 'object' ? item.details : null;
      return {
        name,
        size: typeof item?.size === 'number' && Number.isFinite(item.size) ? item.size : 0,
        modifiedAt: typeof item?.modified_at === 'string' ? item.modified_at : '',
        family: typeof details?.family === 'string' ? details.family.trim() : '',
        parameterSize: typeof details?.parameter_size === 'string' ? details.parameter_size.trim() : '',
        quantizationLevel: typeof details?.quantization_level === 'string' ? details.quantization_level.trim() : '',
        format: typeof details?.format === 'string' ? details.format.trim() : '',
      };
    })
    .filter((m) => m.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  return models;
}

/**
 * Sends a single non-streaming completion prompt directly to the client's Ollama endpoint (POST /api/generate).
 */
export async function promptOllamaModel(
  endpoint: string,
  model: string,
  prompt: string,
  system?: string,
): Promise<OllamaGenerateResult> {
  const normalized = normalizeOllamaEndpoint(endpoint);
  if (!normalized) {
    throw new Error('Configure a valid local Ollama endpoint first.');
  }
  const cleanModel = model.trim();
  if (!cleanModel) {
    throw new Error('Select or enter an Ollama model before running a prompt.');
  }
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    throw new Error('Enter a prompt to test.');
  }

  let resp: Response;
  try {
    resp = await fetch(`${normalized}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cleanModel,
        prompt: cleanPrompt,
        ...(system && system.trim() ? { system: system.trim() } : {}),
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (err: unknown) {
    throw new Error(buildConnectionErrorMessage(normalized, err));
  }

  const data = (await resp.json().catch(() => null)) as {
    response?: unknown;
    error?: unknown;
    model?: unknown;
    total_duration?: unknown;
  } | null;

  if (!resp.ok) {
    const serverErr = typeof data?.error === 'string' && data.error.trim()
      ? data.error.trim()
      : `Ollama returned HTTP ${resp.status}.`;
    throw new Error(serverErr);
  }

  if (!data || typeof data.response !== 'string') {
    throw new Error(`Unexpected response from ${normalized}/api/generate.`);
  }

  return {
    model: typeof data.model === 'string' && data.model ? data.model : cleanModel,
    text: data.response.trim() || 'Completed without text output.',
    totalDurationMs: typeof data.total_duration === 'number' && Number.isFinite(data.total_duration)
      ? Math.round(data.total_duration / 1_000_000)
      : undefined,
  };
}
