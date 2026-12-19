export const DEFAULT_OLLAMA_ENDPOINT = 'http://localhost:11434';
export const OLLAMA_STORAGE_KEY = 'planterra_ollama_config';

export type AiEngineMode = 'cloud' | 'ollama';

export interface OllamaConfig {
  endpoint: string;
  selectedModel: string;
  engine?: AiEngineMode;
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

export interface OllamaQueryResult {
  endpoint: string;
  models: OllamaModelInfo[];
  source: 'ollama' | 'openai';
  usedFallbackHost?: boolean;
  viaNativeBridge?: boolean;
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
 * rewrites 0.0.0.0 to localhost for browser compatibility,
 * strips accidental API suffixes (/api/tags, /api/generate, /v1/models, /api, /v1),
 * query strings, and hashes, and rejects unsafe schemes, credentials, and metadata hosts.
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

  // Browsers cannot connect to 0.0.0.0 directly; rewrite to localhost.
  if (parsed.hostname === '0.0.0.0') {
    parsed.hostname = 'localhost';
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  pathname = pathname.replace(/\/(?:api\/(?:tags|generate|chat|version|ps)|v1\/models|api|v1)$/i, '');
  pathname = pathname.replace(/\/+$/, '');

  return `${parsed.origin}${pathname}`;
}

export function getIpv4LoopbackFallback(endpoint: string): string | null {
  try {
    const parsed = new URL(endpoint);
    if (parsed.hostname.toLowerCase() === 'localhost') {
      parsed.hostname = '127.0.0.1';
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    }
    if (parsed.hostname === '127.0.0.1') {
      parsed.hostname = 'localhost';
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function getOllamaCorsOrigin(): string {
  if (typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null') {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

export function getOllamaCorsCommand(): string {
  return `OLLAMA_ORIGINS="${getOllamaCorsOrigin()}" ollama serve`;
}

function createTimeoutFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

type TauriInvokeFn = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function getTauriInvoke(): TauriInvokeFn | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    __TAURI_INTERNALS__?: { invoke?: TauriInvokeFn };
    __TAURI__?: { core?: { invoke?: TauriInvokeFn }; invoke?: TauriInvokeFn };
  };
  if (typeof win.__TAURI_INTERNALS__?.invoke === 'function') {
    return win.__TAURI_INTERNALS__.invoke.bind(win.__TAURI_INTERNALS__);
  }
  if (typeof win.__TAURI__?.core?.invoke === 'function') {
    return win.__TAURI__.core.invoke.bind(win.__TAURI__.core);
  }
  if (typeof win.__TAURI__?.invoke === 'function') {
    return win.__TAURI__.invoke.bind(win.__TAURI__);
  }
  return null;
}

export function isTauriRuntime(): boolean {
  return getTauriInvoke() !== null;
}

export function loadOllamaConfig(): OllamaConfig {
  try {
    const raw = localStorage.getItem(OLLAMA_STORAGE_KEY);
    if (!raw) return { endpoint: '', selectedModel: '', engine: 'cloud' };
    const parsed = JSON.parse(raw) as Partial<OllamaConfig> | null;
    const endpoint = typeof parsed?.endpoint === 'string'
      ? normalizeOllamaEndpoint(parsed.endpoint) || ''
      : '';
    const selectedModel = typeof parsed?.selectedModel === 'string'
      ? parsed.selectedModel.trim().slice(0, 200)
      : '';
    const engine: AiEngineMode = parsed?.engine === 'ollama' ? 'ollama' : 'cloud';
    return { endpoint, selectedModel, engine };
  } catch {
    return { endpoint: '', selectedModel: '', engine: 'cloud' };
  }
}

export function saveOllamaConfig(next: OllamaConfig): OllamaConfig {
  const endpoint = next.endpoint ? normalizeOllamaEndpoint(next.endpoint) || '' : '';
  const selectedModel = typeof next.selectedModel === 'string'
    ? next.selectedModel.trim().slice(0, 200)
    : '';
  const engine: AiEngineMode = next.engine === 'ollama' ? 'ollama' : 'cloud';
  const clean: OllamaConfig = { endpoint, selectedModel: endpoint ? selectedModel : '', engine };
  try {
    if (clean.endpoint || clean.selectedModel || clean.engine === 'ollama') {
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

export function isHttpsToLocalhostOrigin(endpoint: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(endpoint);
    return (
      window.location.protocol === 'https:' &&
      parsed.protocol === 'http:' &&
      isLoopbackHostname(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function buildConnectionErrorMessage(endpoint: string, err: unknown): string {
  if (
    (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) ||
    (err instanceof Error && err.name === 'TimeoutError')
  ) {
    return `Connection to ${endpoint} timed out. Make sure Ollama is running and reachable.`;
  }
  if (isMixedContentEndpoint(endpoint)) {
    return `This page is loaded over HTTPS, so the browser blocks plain HTTP requests to non-localhost addresses (${endpoint}). Use http://localhost:11434, an HTTPS endpoint, or the desktop app.`;
  }
  const originHint = getOllamaCorsOrigin();
  if (isHttpsToLocalhostOrigin(endpoint)) {
    return `Could not reach ${endpoint} from this HTTPS page. Browser Private Network Access or CORS blocks local requests unless Ollama allows "${originHint}". Start Ollama with OLLAMA_ORIGINS="${originHint}" ollama serve (and allow local network access if prompted).`;
  }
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

interface RawOpenAiModel {
  id?: unknown;
  owned_by?: unknown;
}

function parseOllamaTagModels(rawList: unknown[]): OllamaModelInfo[] {
  return (rawList as RawOllamaTagModel[])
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
}

function parseOpenAiModels(rawList: unknown[]): OllamaModelInfo[] {
  return (rawList as RawOpenAiModel[])
    .slice(0, 200)
    .map((item) => ({
      name: typeof item?.id === 'string' ? item.id.trim() : '',
      size: 0,
      modifiedAt: '',
      family: typeof item?.owned_by === 'string' ? item.owned_by.trim() : '',
      parameterSize: '',
      quantizationLevel: '',
      format: '',
    }))
    .filter((m) => m.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function querySingleEndpoint(baseUrl: string): Promise<{ models: OllamaModelInfo[]; source: 'ollama' | 'openai' }> {
  // Omit custom headers on GET so browsers avoid an unnecessary CORS preflight.
  const resp = await createTimeoutFetch(`${baseUrl}/api/tags`, { method: 'GET' }, 8000);

  // If the endpoint speaks the OpenAI-compatible /v1/models route instead of /api/tags, try it.
  if (resp.status === 404 || resp.status === 405) {
    const v1Resp = await createTimeoutFetch(`${baseUrl}/v1/models`, { method: 'GET' }, 8000);
    if (!v1Resp.ok) {
      throw new Error(`Endpoint returned HTTP ${resp.status} on /api/tags and HTTP ${v1Resp.status} on /v1/models.`);
    }
    const v1Data = (await v1Resp.json().catch(() => null)) as { data?: unknown } | null;
    if (!v1Data || typeof v1Data !== 'object' || !Array.isArray(v1Data.data)) {
      throw new Error(`Unexpected response from ${baseUrl}/v1/models.`);
    }
    return { models: parseOpenAiModels(v1Data.data), source: 'openai' };
  }

  if (!resp.ok) {
    throw new Error(`Ollama returned HTTP ${resp.status} from /api/tags.`);
  }

  const data = (await resp.json().catch(() => null)) as { models?: unknown } | null;
  if (!data || typeof data !== 'object') {
    throw new Error(`Unexpected response from ${baseUrl}/api/tags. Confirm this URL points to an Ollama server.`);
  }

  // Some Ollama versions return { "models": null } when no models have been pulled yet.
  if (data.models === null) {
    return { models: [], source: 'ollama' };
  }
  if (!Array.isArray(data.models)) {
    throw new Error(`Unexpected response from ${baseUrl}/api/tags. Confirm this URL points to an Ollama server.`);
  }

  return { models: parseOllamaTagModels(data.models), source: 'ollama' };
}

/**
 * Queries a user-configured Ollama server directly from the client.
 * Automatically tries the IPv4/localhost loopback counterpart if the first host fails
 * due to a network error (common when localhost resolves to ::1 while Ollama listens on 127.0.0.1).
 */
export async function queryOllamaModels(endpoint: string): Promise<OllamaQueryResult> {
  const normalized = normalizeOllamaEndpoint(endpoint);
  if (!normalized) {
    throw new Error('Enter a valid http:// or https:// Ollama endpoint (for example: http://localhost:11434).');
  }

  // Prefer the native Rust reqwest bridge inside Tauri desktop builds (bypasses browser CORS/HTTPS rules).
  const tauriInvoke = getTauriInvoke();
  if (tauriInvoke) {
    try {
      const nativeResult = (await tauriInvoke('ollama_query_models', {
        endpoint: normalized,
      })) as Partial<OllamaQueryResult> | null;
      if (nativeResult && Array.isArray(nativeResult.models)) {
        return {
          endpoint: typeof nativeResult.endpoint === 'string' ? nativeResult.endpoint : normalized,
          models: nativeResult.models,
          source: nativeResult.source === 'openai' ? 'openai' : 'ollama',
          usedFallbackHost: Boolean(nativeResult.usedFallbackHost),
          viaNativeBridge: true,
        };
      }
    } catch (nativeErr: unknown) {
      const msg = typeof nativeErr === 'string' ? nativeErr : nativeErr instanceof Error ? nativeErr.message : '';
      // If command isn't registered on an older binary, fall through to browser fetch.
      if (!/command .* not found|unknown command/i.test(msg)) {
        throw new Error(msg || buildConnectionErrorMessage(normalized, nativeErr));
      }
    }
  }

  try {
    const res = await querySingleEndpoint(normalized);
    return { endpoint: normalized, models: res.models, source: res.source };
  } catch (firstErr: unknown) {
    const isNetworkOrTimeout =
      firstErr instanceof TypeError ||
      (firstErr instanceof DOMException && (firstErr.name === 'TimeoutError' || firstErr.name === 'AbortError'));

    const fallbackUrl = isNetworkOrTimeout ? getIpv4LoopbackFallback(normalized) : null;
    if (fallbackUrl) {
      try {
        const res = await querySingleEndpoint(fallbackUrl);
        return {
          endpoint: fallbackUrl,
          models: res.models,
          source: res.source,
          usedFallbackHost: true,
        };
      } catch {
        // Report the original endpoint error so the hint matches what the user entered.
      }
    }

    if (isNetworkOrTimeout) {
      throw new Error(buildConnectionErrorMessage(normalized, firstErr));
    }
    throw firstErr instanceof Error ? firstErr : new Error(buildConnectionErrorMessage(normalized, firstErr));
  }
}

export async function fetchOllamaModels(endpoint: string): Promise<OllamaModelInfo[]> {
  const result = await queryOllamaModels(endpoint);
  return result.models;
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

  // Prefer the native Rust reqwest bridge inside Tauri desktop builds (bypasses browser CORS/HTTPS rules).
  const tauriInvoke = getTauriInvoke();
  if (tauriInvoke) {
    try {
      const nativeResult = (await tauriInvoke('ollama_generate', {
        endpoint: normalized,
        model: cleanModel,
        prompt: cleanPrompt,
        system: system?.trim() || null,
      })) as Partial<OllamaGenerateResult> | null;
      if (nativeResult && typeof nativeResult.text === 'string') {
        return {
          model: typeof nativeResult.model === 'string' && nativeResult.model ? nativeResult.model : cleanModel,
          text: nativeResult.text,
          totalDurationMs: typeof nativeResult.totalDurationMs === 'number' ? nativeResult.totalDurationMs : undefined,
        };
      }
    } catch (nativeErr: unknown) {
      const msg = typeof nativeErr === 'string' ? nativeErr : nativeErr instanceof Error ? nativeErr.message : '';
      if (!/command .* not found|unknown command/i.test(msg)) {
        throw new Error(msg || buildConnectionErrorMessage(normalized, nativeErr));
      }
    }
  }

  const doPost = (baseUrl: string) =>
    createTimeoutFetch(
      `${baseUrl}/api/generate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: cleanModel,
          prompt: cleanPrompt,
          ...(system && system.trim() ? { system: system.trim() } : {}),
          stream: false,
        }),
      },
      60000,
    );

  let resp: Response;
  try {
    resp = await doPost(normalized);
  } catch (err: unknown) {
    const fallbackUrl = getIpv4LoopbackFallback(normalized);
    if (fallbackUrl && err instanceof TypeError) {
      try {
        resp = await doPost(fallbackUrl);
      } catch (fallbackErr: unknown) {
        throw new Error(buildConnectionErrorMessage(normalized, fallbackErr));
      }
    } else {
      throw new Error(buildConnectionErrorMessage(normalized, err));
    }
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
