import {
  Project,
  MCPToolDef,
  MCPLog,
  RigProviderStatus,
  WeatherForecast,
  createDefaultBudgetConfig,
  createDefaultTimeline,
} from '../types/project';
import { OllamaConfig, promptOllamaModel } from './ollamaService';
import { fetchWeatherDirectOpenMeteo } from './clientWeatherService';

export interface GenerateProjectParams {
  name: string;
  category: string;
  description: string;
  location: string;
  timezone: string;
  hemisphere: 'Northern' | 'Southern';
  dimensions: string;
  environmentConditions: string;
  primaryMedium: string;
}

const STANDALONE_BACKEND_MSG =
  'This standalone desktop/static build does not include the hosted AI backend server.';

function isJsonContentType(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json') || ct.toLowerCase().includes('+json');
}

async function safeReadJson<T = any>(res: Response): Promise<{ ok: boolean; isJson: boolean; data: T | null }> {
  if (!isJsonContentType(res)) {
    return { ok: res.ok, isJson: false, data: null };
  }
  try {
    const text = await res.text();
    if (!text.trim()) {
      return { ok: res.ok, isJson: true, data: null };
    }
    const parsed = JSON.parse(text) as T;
    return { ok: res.ok, isJson: true, data: parsed };
  } catch {
    return { ok: res.ok, isJson: false, data: null };
  }
}

function extractJsonObject(raw: string): Record<string, any> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : null;
  } catch {
    return null;
  }
}

async function generateProjectViaOllama(
  params: GenerateProjectParams,
  ollamaConfig: OllamaConfig,
): Promise<Project> {
  const prompt = `Create a structured engineering and project plan as pure valid JSON (no markdown commentary) with this exact shape:
{
  "summary": "2-paragraph summary",
  "hardinessZoneOrClimate": "climate/environment rating",
  "isSeasonal": true,
  "constructionGuide": ["Step 1: ...", "Step 2: ...", "Step 3: ...", "Step 4: ..."],
  "tipsAndPitfalls": ["Tip 1", "Pitfall 2", "Advice 3"],
  "components": [{ "name": "...", "type": "structural", "primaryWindowOrPhase": "...", "specifications": "...", "spacingOrQuantity": "...", "notes": "..." }],
  "materials": [{ "item": "...", "category": "Hardware & Fasteners", "quantity": "...", "estimatedCost": 50 }],
  "maintenanceTasks": [{ "title": "...", "season": "Spring", "frequency": "Annual", "instructions": "...", "priority": "Medium", "targetMonth": "April" }]
}

Project Name: ${params.name}
Category: ${params.category}
Description: ${params.description}
Location: ${params.location}
Timezone: ${params.timezone}
Hemisphere: ${params.hemisphere}
Dimensions: ${params.dimensions}
Environment: ${params.environmentConditions}
Primary Medium: ${params.primaryMedium}`;

  const result = await promptOllamaModel(
    ollamaConfig.endpoint,
    ollamaConfig.selectedModel,
    prompt,
    'You are PlanTerra, a practical engineering and project planning assistant. Reply with valid JSON only.',
  );

  const parsed = extractJsonObject(result.text);
  if (!parsed) {
    throw new Error(`Local Ollama model "${result.model}" did not return valid JSON. Try a larger/instruct model or use a Starter Project Template.`);
  }

  const components = Array.isArray(parsed.components)
    ? parsed.components.map((c: any, idx: number) => ({
        id: `c-${idx + 1}`,
        name: String(c?.name || `Component ${idx + 1}`),
        type: String(c?.type || 'component'),
        primaryWindowOrPhase: String(c?.primaryWindowOrPhase || 'Phase 1'),
        secondaryWindowOrPhase: c?.secondaryWindowOrPhase ? String(c.secondaryWindowOrPhase) : undefined,
        maintenanceWindow: c?.maintenanceWindow ? String(c.maintenanceWindow) : undefined,
        specifications: String(c?.specifications || ''),
        spacingOrQuantity: String(c?.spacingOrQuantity || '1 unit'),
        notes: String(c?.notes || ''),
      }))
    : [];

  const materials = Array.isArray(parsed.materials)
    ? parsed.materials.map((m: any, idx: number) => ({
        id: `m-${idx + 1}`,
        item: String(m?.item || `Material ${idx + 1}`),
        category: String(m?.category || 'Other'),
        quantity: String(m?.quantity || '1 unit'),
        estimatedCost: Number.isFinite(Number(m?.estimatedCost)) ? Math.max(0, Number(m.estimatedCost)) : 0,
        purchased: false,
      }))
    : [];

  const maintenanceTasks = Array.isArray(parsed.maintenanceTasks)
    ? parsed.maintenanceTasks.map((t: any, idx: number) => ({
        id: `t-${idx + 1}`,
        title: String(t?.title || `Task ${idx + 1}`),
        season: (['Spring', 'Summer', 'Autumn', 'Winter', 'Year-round'].includes(t?.season) ? t.season : 'Year-round') as
          | 'Spring'
          | 'Summer'
          | 'Autumn'
          | 'Winter'
          | 'Year-round',
        frequency: String(t?.frequency || 'Seasonal'),
        instructions: String(t?.instructions || ''),
        completed: false,
        priority: (['High', 'Medium', 'Low'].includes(t?.priority) ? t.priority : 'Medium') as 'High' | 'Medium' | 'Low',
        targetMonth: t?.targetMonth ? String(t.targetMonth) : undefined,
      }))
    : [];

  const constructionGuide = Array.isArray(parsed.constructionGuide)
    ? parsed.constructionGuide.map((s: any) => String(s)).filter(Boolean)
    : [];
  const tipsAndPitfalls = Array.isArray(parsed.tipsAndPitfalls)
    ? parsed.tipsAndPitfalls.map((s: any) => String(s)).filter(Boolean)
    : [];

  const project: Project = {
    id: `proj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    name: params.name,
    category: params.category || 'Custom Engineering & Maker',
    description: params.description,
    location: params.location || 'Local Area',
    timezone: params.timezone || 'UTC',
    hemisphere: params.hemisphere,
    hardinessZoneOrClimate: String(parsed.hardinessZoneOrClimate || 'Temperate Zone'),
    dimensions: params.dimensions || 'Custom Scale',
    environmentConditions: params.environmentConditions || 'Standard Conditions',
    primaryMedium: params.primaryMedium || 'Engineered Materials',
    isSeasonal: Boolean(parsed.isSeasonal),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    summary: String(parsed.summary || `${params.name} plan generated locally via Ollama (${result.model}).`),
    constructionGuide,
    tipsAndPitfalls,
    components,
    plants: components,
    materials,
    maintenanceTasks,
    citations: [],
    ideas: [],
    budgetConfig: createDefaultBudgetConfig(),
    timeline: createDefaultTimeline({
      constructionGuide,
      components,
      maintenanceTasks,
      hemisphere: params.hemisphere,
    }),
  };

  return project;
}

export async function generateProjectWithAI(
  params: GenerateProjectParams,
  ollamaConfig?: OllamaConfig,
): Promise<Project> {
  if (ollamaConfig?.engine === 'ollama') {
    if (!ollamaConfig.endpoint || !ollamaConfig.selectedModel) {
      throw new Error('Local Ollama is selected. Configure your Ollama endpoint and model in Settings first.');
    }
    return await generateProjectViaOllama(params, ollamaConfig);
  }

  let backendUnavailable = false;

  try {
    const res = await fetch('/api/project/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const parsed = await safeReadJson<{ project?: Project; error?: string }>(res);
    if (parsed.isJson) {
      if (!res.ok) {
        throw new Error(parsed.data?.error || `Server responded with HTTP ${res.status}.`);
      }
      if (!parsed.data?.project) {
        throw new Error('The AI server returned an incomplete project response.');
      }
      return parsed.data.project;
    }

    // Non-JSON response (commonly index.html returned with HTTP 200 by Tauri or static SPA hosting)
    backendUnavailable = true;
  } catch (err: unknown) {
    if (err instanceof TypeError) {
      backendUnavailable = true;
    } else if (
      err instanceof Error &&
      /did not match the expected pattern|unexpected token/i.test(err.message)
    ) {
      backendUnavailable = true;
    } else {
      throw err;
    }
  }

  if (backendUnavailable && ollamaConfig?.endpoint && ollamaConfig?.selectedModel) {
    return await generateProjectViaOllama(params, ollamaConfig);
  }

  throw new Error(
    `${STANDALONE_BACKEND_MSG} Switch AI Engine to Local Ollama (and configure an endpoint/model in Settings) or use a Starter Project Template.`,
  );
}

export async function fetchMCPTools(): Promise<{ tools: MCPToolDef[]; server: any }> {
  const res = await fetch('/api/mcp/tools');
  const parsed = await safeReadJson<{ tools: MCPToolDef[]; server: any }>(res);
  if (!parsed.isJson || !res.ok || !parsed.data) {
    throw new Error(`${STANDALONE_BACKEND_MSG} Hosted MCP tools are only available when running the PlanTerra web server.`);
  }
  return parsed.data;
}

export async function callMCPMethod(method: string, params: unknown = {}): Promise<any> {
  const id = `req-${Date.now()}`;
  let backendUnavailable = false;

  try {
    const res = await fetch('/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        params,
      }),
    });

    const parsed = await safeReadJson<{ error?: { message?: string }; result?: any }>(res);
    if (parsed.isJson) {
      if (parsed.data?.error) {
        throw new Error(parsed.data.error.message || 'MCP JSON-RPC Error');
      }
      if (!res.ok || !parsed.data) {
        throw new Error(`MCP server responded with HTTP ${res.status}`);
      }
      return parsed.data.result;
    }

    // Non-JSON response (e.g. HTML 200 fallback in packaged Tauri desktop app)
    backendUnavailable = true;
  } catch (err: unknown) {
    if (err instanceof TypeError) {
      backendUnavailable = true;
    } else if (
      err instanceof Error &&
      /did not match the expected pattern|unexpected token/i.test(err.message)
    ) {
      backendUnavailable = true;
    } else {
      throw err;
    }
  }

  // Transparent direct client fallback for weather forecasts when the Express MCP server is absent
  if (backendUnavailable && method === 'tools/call' && params && typeof params === 'object') {
    const callParams = params as { name?: unknown; arguments?: Record<string, unknown> };
    if (callParams.name === 'search_weather_forecast') {
      const args = callParams.arguments && typeof callParams.arguments === 'object' ? callParams.arguments : {};
      const forecast = await fetchWeatherDirectOpenMeteo({
        latitude: typeof args.latitude === 'number' ? args.latitude : undefined,
        longitude: typeof args.longitude === 'number' ? args.longitude : undefined,
        location: typeof args.location === 'string' ? args.location : undefined,
        timezone: typeof args.timezone === 'string' ? args.timezone : undefined,
      });
      return {
        content: [
          {
            type: 'text',
            text: `7-day forecast for ${forecast.locationName}: currently ${forecast.current.tempC}°C (${forecast.current.conditionLabel}).`,
          },
        ],
        forecast,
      };
    }
  }

  throw new Error(`${STANDALONE_BACKEND_MSG} Live MCP calls require the PlanTerra web server.`);
}

export interface FetchWeatherParams {
  latitude?: number;
  longitude?: number;
  location?: string;
  timezone?: string;
  projectName?: string;
  projectCategory?: string;
  includeAdvisory?: boolean;
  forceRefresh?: boolean;
}

export async function fetchWeatherForecastViaMCP(params: FetchWeatherParams): Promise<WeatherForecast> {
  const result = await callMCPMethod('tools/call', {
    name: 'search_weather_forecast',
    arguments: params,
  });
  if (!result || !result.forecast) {
    throw new Error('Weather forecast response was incomplete.');
  }
  return result.forecast as WeatherForecast;
}

export async function fetchMCPLogs(): Promise<MCPLog[]> {
  try {
    const res = await fetch('/api/mcp/logs');
    const parsed = await safeReadJson<{ logs?: MCPLog[] }>(res);
    if (!parsed.isJson || !res.ok) return [];
    return parsed.data?.logs || [];
  } catch {
    return [];
  }
}

export async function fetchTauriStatus(): Promise<any> {
  try {
    const res = await fetch('/api/tauri/status');
    const parsed = await safeReadJson(res);
    if (!parsed.isJson || !res.ok) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export async function fetchRigStatus(): Promise<RigProviderStatus> {
  const res = await fetch('/api/rig/status');
  const parsed = await safeReadJson<RigProviderStatus>(res);
  if (!parsed.isJson || !res.ok || !parsed.data) {
    throw new Error(`${STANDALONE_BACKEND_MSG} Configure a Local AI (Ollama) endpoint in Settings to run prompts directly from this app.`);
  }
  return parsed.data;
}

export interface ProjectRefinementResult {
  source: 'gemini' | 'heuristic';
  rationale: string;
  constructionGuide: string[];
  tipsAndPitfalls: string[];
  components: Array<{
    name: string;
    type: string;
    primaryWindowOrPhase: string;
    secondaryWindowOrPhase?: string;
    maintenanceWindow?: string;
    specifications: string;
    spacingOrQuantity: string;
    notes: string;
  }>;
  materials: Array<{
    item: string;
    category: string;
    quantity: string;
    estimatedCost: number;
    supplierOrSource?: string;
  }>;
  maintenanceTasks: Array<{
    title: string;
    season: 'Spring' | 'Summer' | 'Autumn' | 'Winter' | 'Year-round';
    frequency: string;
    instructions: string;
    priority: 'High' | 'Medium' | 'Low';
    targetMonth?: string;
  }>;
  risks: Array<{
    title: string;
    description?: string;
    severity: 'Low' | 'Medium' | 'High' | 'Critical';
    category?: string;
    mitigation?: string;
  }>;
}

async function refineProjectViaOllama(
  params: { project: Project; focus: string; instruction: string },
  ollamaConfig: OllamaConfig,
): Promise<ProjectRefinementResult> {
  const prompt = `Suggest practical additions to expand this project plan. Reply with pure valid JSON only:
{
  "rationale": "short explanation",
  "constructionGuide": ["extra step"],
  "tipsAndPitfalls": ["extra tip"],
  "components": [{ "name": "...", "type": "component", "primaryWindowOrPhase": "...", "specifications": "...", "spacingOrQuantity": "1 unit", "notes": "..." }],
  "materials": [{ "item": "...", "category": "Hardware & Fasteners", "quantity": "1 unit", "estimatedCost": 20 }],
  "maintenanceTasks": [{ "title": "...", "season": "Year-round", "frequency": "Seasonal", "instructions": "...", "priority": "Medium" }],
  "risks": [{ "title": "...", "severity": "Medium", "description": "...", "mitigation": "..." }]
}

Project: ${params.project.name} (${params.project.category})
Hemisphere: ${params.project.hemisphere}
Focus: ${params.focus}
Instruction: ${params.instruction}`;

  const result = await promptOllamaModel(
    ollamaConfig.endpoint,
    ollamaConfig.selectedModel,
    prompt,
    'You are PlanTerra, a practical engineering assistant. Return valid JSON only.',
  );
  const parsed = extractJsonObject(result.text);
  if (!parsed) {
    throw new Error(`Local Ollama model "${result.model}" did not return valid JSON.`);
  }
  return {
    source: 'heuristic',
    rationale: String(parsed.rationale || `Generated locally via Ollama (${result.model}).`),
    constructionGuide: Array.isArray(parsed.constructionGuide) ? parsed.constructionGuide.map(String) : [],
    tipsAndPitfalls: Array.isArray(parsed.tipsAndPitfalls) ? parsed.tipsAndPitfalls.map(String) : [],
    components: Array.isArray(parsed.components) ? parsed.components : [],
    materials: Array.isArray(parsed.materials) ? parsed.materials : [],
    maintenanceTasks: Array.isArray(parsed.maintenanceTasks) ? parsed.maintenanceTasks : [],
    risks: Array.isArray(parsed.risks) ? parsed.risks : [],
  };
}

export async function refineProjectWithAI(
  params: {
    project: Project;
    focus: string;
    instruction: string;
  },
  ollamaConfig?: OllamaConfig,
): Promise<ProjectRefinementResult> {
  if (ollamaConfig?.engine === 'ollama') {
    if (!ollamaConfig.endpoint || !ollamaConfig.selectedModel) {
      throw new Error('Local Ollama is selected. Configure your Ollama endpoint and model in Settings first.');
    }
    return await refineProjectViaOllama(params, ollamaConfig);
  }

  let backendUnavailable = false;
  try {
    const res = await fetch('/api/project/refine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const parsed = await safeReadJson<ProjectRefinementResult & { error?: string }>(res);
    if (parsed.isJson) {
      if (!res.ok || !parsed.data) {
        throw new Error(parsed.data?.error || `Server responded with HTTP ${res.status}`);
      }
      return parsed.data;
    }
    backendUnavailable = true;
  } catch (err: unknown) {
    if (err instanceof TypeError) {
      backendUnavailable = true;
    } else if (
      err instanceof Error &&
      /did not match the expected pattern|unexpected token/i.test(err.message)
    ) {
      backendUnavailable = true;
    } else {
      throw err;
    }
  }

  if (backendUnavailable && ollamaConfig?.endpoint && ollamaConfig?.selectedModel) {
    return await refineProjectViaOllama(params, ollamaConfig);
  }

  throw new Error(
    `${STANDALONE_BACKEND_MSG} Switch AI Engine to Local Ollama (and configure an endpoint/model in Settings) to refine plans offline.`,
  );
}
