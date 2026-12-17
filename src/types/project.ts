export interface Citation {
  title: string;
  url: string;
  snippet?: string;
  sourceEngine?: string;
}

export interface ProjectComponent {
  id: string;
  name: string;
  type: string; // e.g. 'structural', 'hardware', 'biological', 'vegetable', 'electrical', 'aquatic', 'tool', 'component'
  primaryWindowOrPhase: string; // Sowing window, assembly phase, or order time
  secondaryWindowOrPhase?: string; // Direct sow, installation, or testing
  maintenanceWindow?: string; // Harvest window, inspection interval, or operational period
  specifications: string; // Sunlight, voltage, dimensions, load rating, soil/water needs
  spacingOrQuantity: string; // Spacing, gauge, count, or dimensions
  notes: string;
  isReadyOrInstalled?: boolean;
}

// Retain PlantItem alias for backward compatibility
export type PlantItem = ProjectComponent;

export interface MaterialItem {
  id: string;
  item: string;
  category: string; // 'Hardware & Fasteners' | 'Lumber & Timber' | 'Electrical & Solar' | 'Piping & Plumbing' | 'Biological & Seeds' | 'Soil & Substrate' | 'Tools & Equipment' | 'Finishes & Sealants' | 'Other'
  quantity: string;
  estimatedCost: number;
  purchased: boolean;
  supplierOrSource?: string;
}

export interface MaintenanceTask {
  id: string;
  title: string;
  season: 'Spring' | 'Summer' | 'Autumn' | 'Winter' | 'Year-round';
  frequency: string; // 'Once' | 'Weekly' | 'Monthly' | 'Seasonal startup' | 'Winterization' | 'Inspection'
  instructions: string;
  completed: boolean;
  priority: 'High' | 'Medium' | 'Low';
  targetMonth?: string;
}

export interface ProjectIdea {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  tags: string[];
}

export interface Project {
  id: string;
  name: string;
  category: string; // Free-form: 'Woodworking & Shed', 'Solar & Off-Grid', 'Pond & Aquatic', 'Garden & Agriculture', 'Rainwater Harvesting', 'Aquaponics', 'Custom DIY', etc.
  description: string;
  location: string;
  timezone: string;
  hemisphere: 'Northern' | 'Southern';
  hardinessZoneOrClimate?: string;
  dimensions: string;
  environmentConditions: string; // Sun/shade, indoor/outdoor, workshop space, voltage, etc.
  primaryMedium: string; // Timber, freshwater, soil, aluminum framing, electrical, etc.
  isSeasonal: boolean; // Whether the project has seasonal weather dependencies (frost, rain, solar angles, curing temps)
  createdAt: string;
  updatedAt: string;
  
  // AI synthesized content
  summary: string;
  constructionGuide: string[];
  tipsAndPitfalls: string[];
  
  // Dynamic structured tables
  components: ProjectComponent[];
  plants?: ProjectComponent[]; // alias
  materials: MaterialItem[];
  maintenanceTasks: MaintenanceTask[];
  
  // Citations & Ideas
  citations: Citation[];
  ideas: ProjectIdea[];
}

export interface MCPToolDef {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
  };
}

export interface MCPLog {
  id: string;
  timestamp: string;
  method: string;
  params: unknown;
  result?: unknown;
  error?: string;
}

export interface RigProviderStatus {
  framework: string; // 'rig.rs (rig-core)'
  version: string;
  activeProvider: string;
  supportedProviders: Array<{
    id: string;
    name: string;
    models: string[];
    description: string;
  }>;
}
