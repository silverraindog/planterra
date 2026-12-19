import { Project, MCPToolDef, MCPLog, RigProviderStatus, WeatherForecast } from '../types/project';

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

export async function generateProjectWithAI(params: GenerateProjectParams): Promise<Project> {
  const res = await fetch('/api/project/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ error: 'Failed to generate project.' }));
    throw new Error(errorData.error || `Server responded with ${res.status}`);
  }

  const data = await res.json();
  return data.project;
}

export async function fetchMCPTools(): Promise<{ tools: MCPToolDef[]; server: any }> {
  const res = await fetch('/api/mcp/tools');
  if (!res.ok) throw new Error('Failed to fetch MCP tools');
  return await res.json();
}

export async function callMCPMethod(method: string, params: unknown = {}): Promise<any> {
  const id = `req-${Date.now()}`;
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

  const data = await res.json().catch(() => null);
  if (data?.error) {
    throw new Error(data.error.message || 'MCP JSON-RPC Error');
  }
  if (!res.ok || !data) {
    throw new Error(`MCP server responded with ${res.status}`);
  }
  return data.result;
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
    if (!res.ok) return [];
    const data = await res.json();
    return data.logs || [];
  } catch {
    return [];
  }
}

export async function fetchTauriStatus(): Promise<any> {
  try {
    const res = await fetch('/api/tauri/status');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchRigStatus(): Promise<RigProviderStatus> {
  const res = await fetch('/api/rig/status');
  if (!res.ok) throw new Error('Failed to fetch Rig.rs provider status');
  return await res.json();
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

export async function refineProjectWithAI(params: {
  project: Project;
  focus: string;
  instruction: string;
}): Promise<ProjectRefinementResult> {
  const res = await fetch('/api/project/refine', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({ error: 'Failed to refine project.' }));
  if (!res.ok) {
    throw new Error(data.error || `Server responded with ${res.status}`);
  }
  return data as ProjectRefinementResult;
}

