import React, { useState } from 'react';
import { Project, ProjectComponent, MaterialItem, MaintenanceTask, Citation } from '../types/project';
import {
  FileText,
  Table,
  Calendar,
  CheckSquare,
  Wrench,
  Database,
  Terminal,
  Monitor,
  ExternalLink,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  DollarSign,
  Sun,
  Droplet,
  Compass,
  Tag,
  AlertTriangle,
  Play,
  Download,
  Upload,
  Copy,
  Check,
  Search,
  Cpu,
  Layers,
  FileDown
} from 'lucide-react';
import { executeRawQuery, exportDatabaseBinary, importDatabaseBinary } from '../services/sqliteService';
import { callMCPMethod } from '../services/geminiService';

interface ProjectTabsProps {
  project: Project;
  onUpdateProject: (updated: Project) => void;
  onDeleteProject: (id: string) => void;
  onOpenDriveModal: () => void;
  onOpenRigModal?: () => void;
  onOpenExportModal?: () => void;
}

export const ProjectTabs: React.FC<ProjectTabsProps> = ({
  project,
  onUpdateProject,
  onDeleteProject,
  onOpenDriveModal,
  onOpenRigModal,
  onOpenExportModal,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'tables' | 'schedule' | 'maintenance' | 'guide' | 'sqlite' | 'mcp' | 'rig' | 'tauri'>('overview');

  // Components table filter & add state
  const componentsList = project.components || project.plants || [];
  const [componentFilter, setComponentFilter] = useState<string>('all');
  const [showAddComponentModal, setShowAddComponentModal] = useState(false);
  const [newComponent, setNewComponent] = useState<Partial<ProjectComponent>>({
    name: '',
    type: 'structural',
    specifications: '',
    primaryWindowOrPhase: 'Phase 1 - Prep',
    secondaryWindowOrPhase: 'Phase 2 - Build',
    maintenanceWindow: 'Ongoing',
    spacingOrQuantity: '1 unit',
    notes: ''
  });

  // Materials add state
  const [showAddMaterialModal, setShowAddMaterialModal] = useState(false);
  const [newMaterial, setNewMaterial] = useState<Partial<MaterialItem>>({
    item: '',
    category: 'Hardware & Fasteners',
    quantity: '1 unit',
    estimatedCost: 25,
    supplierOrSource: ''
  });

  // Task add state
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [newTask, setNewTask] = useState<Partial<MaintenanceTask>>({
    title: '',
    season: 'Spring',
    frequency: 'Monthly',
    priority: 'Medium',
    instructions: '',
    targetMonth: ''
  });

  // SQL Console state
  const [sqlQuery, setSqlQuery] = useState(`SELECT name, type, specifications FROM components WHERE project_id = '${project.id}';`);
  const [sqlResults, setSqlResults] = useState<{ columns: string[]; values: any[][] }[] | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);

  // MCP Playground state
  const [mcpSelectedTool, setMcpSelectedTool] = useState('search_multi_engine');
  const [mcpQueryInput, setMcpQueryInput] = useState('timber frame shed foundation or solar mppt sizing');
  const [mcpToolResult, setMcpToolResult] = useState<any>(null);
  const [isCallingMcp, setIsCallingMcp] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  // Mutators
  const handleToggleComponent = (compId: string) => {
    const updated = componentsList.map(c => c.id === compId ? { ...c, isReadyOrInstalled: !c.isReadyOrInstalled } : c);
    onUpdateProject({ ...project, components: updated, plants: updated });
  };

  const handleDeleteComponent = (compId: string) => {
    const updated = componentsList.filter(c => c.id !== compId);
    onUpdateProject({ ...project, components: updated, plants: updated });
  };

  const handleAddComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComponent.name) return;
    const item: ProjectComponent = {
      id: `c-${Date.now()}`,
      name: newComponent.name,
      type: newComponent.type || 'structural',
      specifications: newComponent.specifications || 'Standard grade',
      primaryWindowOrPhase: newComponent.primaryWindowOrPhase || 'Phase 1',
      secondaryWindowOrPhase: newComponent.secondaryWindowOrPhase || 'Phase 2',
      maintenanceWindow: newComponent.maintenanceWindow || 'Periodic',
      spacingOrQuantity: newComponent.spacingOrQuantity || '1 unit',
      notes: newComponent.notes || '',
      isReadyOrInstalled: false
    };
    const updated = [...componentsList, item];
    onUpdateProject({ ...project, components: updated, plants: updated });
    setShowAddComponentModal(false);
    setNewComponent({ name: '', type: 'structural', specifications: '', spacingOrQuantity: '1' });
  };

  const handleToggleMaterial = (matId: string) => {
    const updatedMaterials = project.materials.map(m => m.id === matId ? { ...m, purchased: !m.purchased } : m);
    onUpdateProject({ ...project, materials: updatedMaterials });
  };

  const handleDeleteMaterial = (matId: string) => {
    const updatedMaterials = project.materials.filter(m => m.id !== matId);
    onUpdateProject({ ...project, materials: updatedMaterials });
  };

  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMaterial.item) return;
    const item: MaterialItem = {
      id: `m-${Date.now()}`,
      item: newMaterial.item,
      category: newMaterial.category || 'Other',
      quantity: newMaterial.quantity || '1',
      estimatedCost: Number(newMaterial.estimatedCost) || 0,
      purchased: false,
      supplierOrSource: newMaterial.supplierOrSource || ''
    };
    onUpdateProject({ ...project, materials: [...project.materials, item] });
    setShowAddMaterialModal(false);
    setNewMaterial({ item: '', category: 'Hardware & Fasteners', estimatedCost: 20 });
  };

  const handleToggleTask = (taskId: string) => {
    const updatedTasks = project.maintenanceTasks.map(t => t.id === taskId ? { ...t, completed: !t.completed } : t);
    onUpdateProject({ ...project, maintenanceTasks: updatedTasks });
  };

  const handleDeleteTask = (taskId: string) => {
    const updatedTasks = project.maintenanceTasks.filter(t => t.id !== taskId);
    onUpdateProject({ ...project, maintenanceTasks: updatedTasks });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title) return;
    const task: MaintenanceTask = {
      id: `t-${Date.now()}`,
      title: newTask.title,
      season: newTask.season || 'Spring',
      frequency: newTask.frequency || 'Monthly',
      instructions: newTask.instructions || '',
      completed: false,
      priority: newTask.priority || 'Medium',
      targetMonth: newTask.targetMonth || ''
    };
    onUpdateProject({ ...project, maintenanceTasks: [...project.maintenanceTasks, task] });
    setShowAddTaskModal(false);
    setNewTask({ title: '', season: 'Spring', priority: 'Medium' });
  };

  // SQL execution
  const handleRunSQL = async () => {
    setSqlError(null);
    try {
      const res = await executeRawQuery(sqlQuery);
      setSqlResults(res);
    } catch (err: any) {
      setSqlError(err.message || 'SQL execution failed');
      setSqlResults(null);
    }
  };

  const handleExportSQLiteFile = () => {
    try {
      const bytes = exportDatabaseBinary();
      const blob = new Blob([bytes as any], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `planterra_${project.name.replace(/\s+/g, '_').toLowerCase()}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    }
  };

  const handleImportSQLiteFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const buffer = reader.result as ArrayBuffer;
        await importDatabaseBinary(new Uint8Array(buffer));
        alert('SQLite database imported successfully! Reloading...');
        window.location.reload();
      } catch (err: any) {
        alert(`Import failed: ${err.message}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleRunMcpTool = async () => {
    setIsCallingMcp(true);
    setMcpToolResult(null);
    try {
      const res = await callMCPMethod('tools/call', {
        name: mcpSelectedTool,
        arguments: {
          query: mcpQueryInput,
          category: project.category,
          timezone: project.timezone
        }
      });
      setMcpToolResult(res);
    } catch (err: any) {
      setMcpToolResult({ error: err.message });
    } finally {
      setIsCallingMcp(false);
    }
  };

  const handleCopyConfig = () => {
    const config = {
      mcpServers: {
        planterra: {
          url: `${window.location.origin}/api/mcp/sse`,
          transport: "sse"
        }
      }
    };
    navigator.clipboard.writeText(JSON.stringify(config, null, 2));
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2000);
  };

  const totalCost = project.materials.reduce((sum, m) => sum + (m.estimatedCost || 0), 0);
  const purchasedCost = project.materials.filter(m => m.purchased).reduce((sum, m) => sum + (m.estimatedCost || 0), 0);
  const completedTasks = project.maintenanceTasks.filter(t => t.completed).length;
  const totalTasks = project.maintenanceTasks.length;
  const tasksPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Project Hero Header */}
      <div className="bg-stone-850/90 rounded-2xl border border-stone-800 p-5 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950/90 text-emerald-300 border border-emerald-800">
                {project.category}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-sky-950/80 text-sky-300 border border-sky-800">
                {project.hemisphere} Hemisphere
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-950/80 text-amber-300 border border-amber-800">
                Rig.rs Powered
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-stone-800 text-stone-300 border border-stone-700">
                {project.hardinessZoneOrClimate || 'Temperate'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-100 mt-2 tracking-tight">
              {project.name}
            </h1>
            <p className="text-xs sm:text-sm text-stone-400 mt-1 max-w-2xl line-clamp-2">
              {project.description}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              onClick={onOpenExportModal}
              className="flex items-center gap-1.5 px-3 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-950/40 transition-all hover:scale-[1.02] active:scale-[0.98]"
              title="Export Report to Markdown or PDF"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Report</span>
            </button>
            <button
              onClick={onOpenDriveModal}
              className="flex items-center gap-1.5 px-3 py-2 bg-stone-800 hover:bg-stone-750 text-sky-400 border border-stone-700 rounded-xl text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Drive Sync</span>
            </button>
            <button
              onClick={() => {
                if (window.confirm(`Are you sure you want to delete "${project.name}"? This removes it from the SQLite database.`)) {
                  onDeleteProject(project.id);
                }
              }}
              className="p-2 text-stone-400 hover:text-rose-400 hover:bg-rose-950/30 rounded-xl border border-transparent hover:border-rose-900/50 transition-colors"
              title="Delete Project"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Environmental & Medium Specs Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-stone-800/80 text-xs">
          <div className="flex items-center gap-2 text-stone-300">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="truncate">
              <span className="text-stone-400 block text-[10px]">Location / Timezone</span>
              <span className="font-medium truncate">{project.location} ({project.timezone})</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-stone-300">
            <Sun className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="truncate">
              <span className="text-stone-400 block text-[10px]">Environment / Space</span>
              <span className="font-medium truncate">{project.environmentConditions}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-stone-300">
            <Droplet className="w-4 h-4 text-teal-400 shrink-0" />
            <div className="truncate">
              <span className="text-stone-400 block text-[10px]">Primary Medium</span>
              <span className="font-medium truncate">{project.primaryMedium}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-stone-300">
            <DollarSign className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="truncate">
              <span className="text-stone-400 block text-[10px]">Bill of Materials</span>
              <span className="font-medium truncate">${purchasedCost} / ${totalCost}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none border-b border-stone-800">
        {[
          { id: 'overview', label: 'Overview & Visuals', icon: FileText },
          { id: 'tables', label: 'Dynamic Tables', icon: Table, count: `${componentsList.length + project.materials.length}` },
          { id: 'schedule', label: 'Seasonal Schedule', icon: Calendar, count: `${componentsList.length}` },
          { id: 'maintenance', label: 'Operational Reminders', icon: CheckSquare, count: `${tasksPercent}%` },
          { id: 'guide', label: 'Implementation Guide', icon: Wrench },
          { id: 'sqlite', label: 'SQLite Console', icon: Database },
          { id: 'mcp', label: 'MCP Inspector', icon: Terminal },
          { id: 'rig', label: 'Rig.rs Architecture', icon: Cpu },
          { id: 'tauri', label: 'Tauri / Rust Hub', icon: Monitor },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-t-xl text-xs font-semibold whitespace-nowrap transition-all border-b-2 ${
                isActive
                  ? 'bg-stone-800/80 text-emerald-400 border-emerald-500 shadow-sm'
                  : 'text-stone-400 hover:text-stone-200 hover:bg-stone-850/50 border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-400' : 'text-stone-400'}`} />
              <span>{tab.label}</span>
              {tab.count && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                  isActive ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-stone-800 text-stone-400'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & CITATIONS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md">
            <h2 className="text-base font-bold text-stone-100 flex items-center gap-2 mb-3">
              <FileText className="w-4 h-4 text-emerald-400" />
              Executive AI Project Blueprint
            </h2>
            <div className="text-stone-300 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
              {project.summary}
            </div>
          </div>

          {project.ideas && project.ideas.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-teal-400" />
                  Visual References & Technical Concepts
                </h2>
                <span className="text-xs text-stone-400">{project.ideas.length} curated design references</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {project.ideas.map((idea) => (
                  <div
                    key={idea.id}
                    className="group bg-stone-850 border border-stone-800 rounded-2xl overflow-hidden shadow-lg hover:border-emerald-500/40 transition-all"
                  >
                    <div className="relative h-48 overflow-hidden bg-stone-900">
                      <img
                        src={idea.imageUrl}
                        alt={idea.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-1">
                        {idea.tags.map((tag, tIdx) => (
                          <span
                            key={tIdx}
                            className="text-[10px] bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full text-stone-200 border border-white/10"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="p-4 space-y-1.5">
                      <h3 className="font-bold text-stone-200 text-xs sm:text-sm group-hover:text-emerald-300 transition-colors">
                        {idea.title}
                      </h3>
                      <p className="text-xs text-stone-400 leading-relaxed">
                        {idea.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Real Citations */}
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-sky-400" />
                Research Citations & Verified Sources
              </h2>
              <span className="text-xs text-stone-400 font-mono">
                {project.citations.length} Verified Sources
              </span>
            </div>
            <p className="text-xs text-stone-400 mb-4">
              The agent grounded its structural recommendations, safety clearances, and seasonal windows using the following authoritative sources:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {project.citations.map((citation, cIdx) => (
                <a
                  key={cIdx}
                  href={citation.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-xl bg-stone-800/80 hover:bg-stone-750 border border-stone-700/80 hover:border-sky-500/50 transition-all flex items-start justify-between gap-3 group"
                >
                  <div className="space-y-1 overflow-hidden">
                    <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-sky-950 text-sky-400 border border-sky-800 inline-block">
                      {citation.sourceEngine || 'Technical Source'}
                    </span>
                    <h3 className="text-xs font-semibold text-stone-200 group-hover:text-sky-300 transition-colors truncate">
                      {citation.title}
                    </h3>
                    {citation.snippet && (
                      <p className="text-[11px] text-stone-400 line-clamp-2">
                        {citation.snippet}
                      </p>
                    )}
                    <span className="text-[10px] text-sky-400/80 font-mono truncate block">
                      {citation.url}
                    </span>
                  </div>
                  <ExternalLink className="w-4 h-4 text-stone-400 group-hover:text-sky-400 shrink-0 mt-1 transition-colors" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DYNAMIC TABLES */}
      {activeTab === 'tables' && (
        <div className="space-y-8">
          {/* Components / Flora Table */}
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-5 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <span>Components & Technical Inventory ({componentsList.length})</span>
                </h2>
                <p className="text-xs text-stone-400">
                  Manage structural units, biological species, electrical modules, and hardware components.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={componentFilter}
                  onChange={(e) => setComponentFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-200 focus:outline-none"
                >
                  <option value="all">All Types</option>
                  <option value="structural">Structural</option>
                  <option value="hardware">Hardware</option>
                  <option value="electrical">Electrical / Solar</option>
                  <option value="biological">Biological / Flora</option>
                  <option value="aquatic">Aquatic</option>
                  <option value="vegetable">Vegetable / Crop</option>
                </select>
                <button
                  onClick={() => setShowAddComponentModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Component
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs divide-y divide-stone-800">
                <thead className="bg-stone-900/60 text-stone-400 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Ready</th>
                    <th className="py-2.5 px-3">Item Name</th>
                    <th className="py-2.5 px-3">Classification</th>
                    <th className="py-2.5 px-3">Phase / Window</th>
                    <th className="py-2.5 px-3">Specifications</th>
                    <th className="py-2.5 px-3">Spacing / Qty</th>
                    <th className="py-2.5 px-3">Technical Notes</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800 text-stone-300">
                  {componentsList
                    .filter(c => componentFilter === 'all' || c.type === componentFilter)
                    .map((comp) => (
                      <tr key={comp.id} className="hover:bg-stone-800/40 transition-colors">
                        <td className="py-3 px-3">
                          <button
                            onClick={() => handleToggleComponent(comp.id)}
                            className={`p-1 rounded-md transition-colors ${
                              comp.isReadyOrInstalled ? 'text-emerald-400 bg-emerald-950/60' : 'text-stone-500 hover:text-stone-300'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="py-3 px-3 font-semibold text-stone-100">{comp.name}</td>
                        <td className="py-3 px-3 capitalize">
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-stone-800 text-stone-300 border border-stone-700">
                            {comp.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-sky-400">
                          {comp.primaryWindowOrPhase || (comp as any).indoorSowWindow || 'Active'}
                        </td>
                        <td className="py-3 px-3 text-stone-300">
                          {comp.specifications || (comp as any).sunlight || 'Standard'}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">
                          {comp.spacingOrQuantity || (comp as any).spacing}
                        </td>
                        <td className="py-3 px-3 text-stone-400 max-w-xs truncate">{comp.notes}</td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => handleDeleteComponent(comp.id)}
                            className="text-stone-500 hover:text-rose-400 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Materials & Budget Table */}
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-5 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <span>Bill of Materials & Hardware ({project.materials.length})</span>
                </h2>
                <p className="text-xs text-stone-400">
                  Total Budget: ${totalCost} • Acquired: ${purchasedCost}
                </p>
              </div>

              <button
                onClick={() => setShowAddMaterialModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Material
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs divide-y divide-stone-800">
                <thead className="bg-stone-900/60 text-stone-400 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Acquired</th>
                    <th className="py-2.5 px-3">Item Description</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Quantity</th>
                    <th className="py-2.5 px-3">Est. Cost</th>
                    <th className="py-2.5 px-3">Supplier / Store</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800 text-stone-300">
                  {project.materials.map((mat) => (
                    <tr key={mat.id} className="hover:bg-stone-800/40 transition-colors">
                      <td className="py-3 px-3">
                        <button
                          onClick={() => handleToggleMaterial(mat.id)}
                          className={`p-1 rounded-md transition-colors ${
                            mat.purchased ? 'text-emerald-400 bg-emerald-950/60' : 'text-stone-500 hover:text-stone-300'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="py-3 px-3 font-semibold text-stone-100">{mat.item}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-stone-800 text-stone-300 border border-stone-700">
                          {mat.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono">{mat.quantity}</td>
                      <td className="py-3 px-3 font-bold text-amber-400">${mat.estimatedCost}</td>
                      <td className="py-3 px-3 text-stone-400">{mat.supplierOrSource || 'Local Supply'}</td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => handleDeleteMaterial(mat.id)}
                          className="text-stone-500 hover:text-rose-400 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SEASONAL SCHEDULE & WEATHER CHECKPOINTS */}
      {activeTab === 'schedule' && (
        <div className="space-y-6">
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  Seasonal Schedule & Weather-Dependent Windows ({project.hemisphere} Hemisphere)
                </h2>
                <p className="text-xs text-stone-400">
                  Calibrated for {project.location || 'your region'} ({project.timezone}). Incorporates frost dates, thermal curing limits, and solar angle variance.
                </p>
              </div>

              <div className="flex items-center gap-3 text-[11px] bg-stone-900/80 px-3 py-1.5 rounded-lg border border-stone-800">
                <span className="flex items-center gap-1 text-sky-400">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500"></span> Primary Phase / Sowing
                </span>
                <span className="flex items-center gap-1 text-emerald-400">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span> Core Build / Direct
                </span>
                <span className="flex items-center gap-1 text-amber-400">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500"></span> Peak Operations / Harvest
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border border-stone-800 rounded-xl overflow-hidden">
                <thead className="bg-stone-900 text-stone-300 font-semibold text-center">
                  <tr>
                    <th className="text-left py-3 px-4 min-w-[180px] bg-stone-850">Component / Element</th>
                    {months.map((m, mIdx) => (
                      <th key={mIdx} className="py-3 px-2 border-l border-stone-800 min-w-[50px]">
                        {m}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800">
                  {componentsList.map((comp) => {
                    const primaryStr = (comp.primaryWindowOrPhase || (comp as any).indoorSowWindow || '').toLowerCase();
                    const secStr = (comp.secondaryWindowOrPhase || (comp as any).directSowWindow || '').toLowerCase();
                    const maintStr = (comp.maintenanceWindow || (comp as any).harvestOrBloomWindow || '').toLowerCase();

                    return (
                      <tr key={comp.id} className="hover:bg-stone-800/40">
                        <td className="py-3 px-4 font-semibold text-stone-200 bg-stone-850/60">
                          <div>{comp.name}</div>
                          <div className="text-[10px] text-stone-400 font-normal">
                            {comp.primaryWindowOrPhase || 'Phase 1'}
                          </div>
                        </td>
                        {months.map((month, mIdx) => {
                          const mLower = month.toLowerCase();
                          const isPrimary = primaryStr.includes(mLower);
                          const isSec = secStr.includes(mLower);
                          const isMaint = maintStr.includes(mLower);

                          return (
                            <td key={mIdx} className="py-2 px-1 text-center border-l border-stone-800/80">
                              {isPrimary && (
                                <div className="h-5 rounded bg-sky-500/80 text-white font-mono text-[9px] flex items-center justify-center mb-0.5">
                                  ●
                                </div>
                              )}
                              {isSec && (
                                <div className="h-5 rounded bg-emerald-500/80 text-white font-mono text-[9px] flex items-center justify-center mb-0.5">
                                  ▲
                                </div>
                              )}
                              {isMaint && (
                                <div className="h-5 rounded bg-amber-500/80 text-stone-900 font-bold text-[9px] flex items-center justify-center">
                                  ★
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: OPERATIONAL & MAINTENANCE REMINDERS */}
      {activeTab === 'maintenance' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-emerald-400" />
                Seasonal Maintenance & Operational Reminders
              </h2>
              <p className="text-xs text-stone-400">
                Weather-aware inspection protocols spanning all 4 seasons for {project.location || 'your site'}.
              </p>
            </div>

            <button
              onClick={() => setShowAddTaskModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {['Spring', 'Summer', 'Autumn', 'Winter'].map((season) => {
              const seasonTasks = project.maintenanceTasks.filter(t => t.season === season || t.season === 'Year-round');
              const seasonDone = seasonTasks.filter(t => t.completed).length;
              const seasonPct = seasonTasks.length > 0 ? Math.round((seasonDone / seasonTasks.length) * 100) : 0;

              return (
                <div key={season} className="bg-stone-850/80 border border-stone-800 rounded-2xl p-5 shadow-md flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-bold text-stone-100 text-sm flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${
                          season === 'Spring' ? 'bg-emerald-400' :
                          season === 'Summer' ? 'bg-amber-400' :
                          season === 'Autumn' ? 'bg-orange-400' : 'bg-cyan-400'
                        }`} />
                        {season} Protocol
                      </h3>
                      <span className="text-[11px] text-stone-400 font-mono">
                        {seasonDone}/{seasonTasks.length} Done ({seasonPct}%)
                      </span>
                    </div>

                    <div className="w-full bg-stone-800 h-1.5 rounded-full overflow-hidden mb-4">
                      <div
                        className="bg-emerald-500 h-full transition-all duration-300"
                        style={{ width: `${seasonPct}%` }}
                      />
                    </div>

                    <div className="space-y-2.5">
                      {seasonTasks.map((task) => (
                        <div
                          key={task.id}
                          className={`p-3 rounded-xl border transition-all ${
                            task.completed
                              ? 'bg-stone-900/40 border-stone-800/60 opacity-60'
                              : 'bg-stone-800/80 border-stone-750 hover:border-emerald-500/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5">
                              <button
                                onClick={() => handleToggleTask(task.id)}
                                className={`mt-0.5 p-0.5 rounded transition-colors ${
                                  task.completed ? 'text-emerald-400' : 'text-stone-500 hover:text-stone-300'
                                }`}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <div>
                                <span className={`text-xs font-semibold block ${task.completed ? 'line-through text-stone-400' : 'text-stone-200'}`}>
                                  {task.title}
                                </span>
                                <p className="text-[11px] text-stone-400 mt-0.5 leading-relaxed">
                                  {task.instructions}
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={() => handleDeleteTask(task.id)}
                              className="text-stone-500 hover:text-rose-400 p-1"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="mt-2 flex items-center gap-2 text-[10px]">
                            <span className="text-stone-400 font-mono">{task.frequency}</span>
                            {task.targetMonth && (
                              <span className="text-sky-400 font-medium">• {task.targetMonth}</span>
                            )}
                            <span className={`ml-auto font-medium ${
                              task.priority === 'High' ? 'text-rose-400' :
                              task.priority === 'Medium' ? 'text-amber-400' : 'text-stone-400'
                            }`}>
                              {task.priority} Priority
                            </span>
                          </div>
                        </div>
                      ))}

                      {seasonTasks.length === 0 && (
                        <div className="text-center py-6 text-stone-500 text-xs italic">
                          No tasks scheduled for {season}.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: STEP-BY-STEP IMPLEMENTATION GUIDE */}
      {activeTab === 'guide' && (
        <div className="space-y-6">
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md">
            <h2 className="text-base font-bold text-stone-100 flex items-center gap-2 mb-4">
              <Wrench className="w-4 h-4 text-emerald-400" />
              Phased Execution & Assembly Guide
            </h2>
            <div className="space-y-3">
              {project.constructionGuide.map((step, idx) => (
                <div key={idx} className="flex items-start gap-3 p-3.5 bg-stone-800/70 border border-stone-750 rounded-xl">
                  <div className="w-6 h-6 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                    {idx + 1}
                  </div>
                  <div className="text-xs sm:text-sm text-stone-200 leading-relaxed">
                    {step}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-amber-950/20 border border-amber-800/50 rounded-2xl p-6 shadow-md">
            <h2 className="text-base font-bold text-amber-200 flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              Technical Warnings & Pitfalls to Avoid
            </h2>
            <div className="space-y-2.5">
              {project.tipsAndPitfalls.map((tip, idx) => (
                <div key={idx} className="flex items-start gap-2.5 text-xs text-amber-100/90 leading-relaxed">
                  <span className="text-amber-400 font-bold">•</span>
                  <span>{tip}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: SQLITE CONSOLE */}
      {activeTab === 'sqlite' && (
        <div className="space-y-6">
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <Database className="w-4 h-4 text-amber-400" />
                  Live SQLite Database Engine (WASM + Rusqlite)
                </h2>
                <p className="text-xs text-stone-400">
                  Full relational SQLite storage running in-memory and synced to local binary file & Google Drive.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportSQLiteFile}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 rounded-lg text-xs font-medium transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  Export .sqlite
                </button>
                <label className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 rounded-lg text-xs font-medium cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  <span>Import .sqlite</span>
                  <input type="file" accept=".sqlite,.db" onChange={handleImportSQLiteFile} className="hidden" />
                </label>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-400">
                <span>SQL Query Editor</span>
                <span className="font-mono text-[11px]">Tables: projects, components, materials, maintenance_tasks, citations</span>
              </div>
              <textarea
                rows={3}
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                className="w-full font-mono text-xs p-3 bg-stone-900 border border-stone-750 rounded-xl text-amber-300 focus:outline-none focus:border-amber-500 shadow-inner"
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSqlQuery(`SELECT * FROM projects WHERE id = '${project.id}';`)}
                    className="text-[11px] text-stone-400 hover:text-stone-200 bg-stone-800 px-2 py-1 rounded"
                  >
                    Select Project
                  </button>
                  <button
                    onClick={() => setSqlQuery(`SELECT name, type, specifications FROM components WHERE project_id = '${project.id}';`)}
                    className="text-[11px] text-stone-400 hover:text-stone-200 bg-stone-800 px-2 py-1 rounded"
                  >
                    Select Components
                  </button>
                  <button
                    onClick={() => setSqlQuery(`SELECT item, category, estimated_cost, purchased FROM materials WHERE project_id = '${project.id}';`)}
                    className="text-[11px] text-stone-400 hover:text-stone-200 bg-stone-800 px-2 py-1 rounded"
                  >
                    Select Materials
                  </button>
                </div>

                <button
                  onClick={handleRunSQL}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-stone-900 font-bold rounded-lg text-xs transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Execute Query
                </button>
              </div>
            </div>

            {sqlError && (
              <div className="mt-4 p-3 bg-rose-950/80 border border-rose-800 text-rose-300 text-xs rounded-xl">
                {sqlError}
              </div>
            )}

            {sqlResults && sqlResults.length > 0 && (
              <div className="mt-5 space-y-3">
                <div className="text-xs font-semibold text-stone-300">
                  Query Results ({sqlResults[0].values.length} rows):
                </div>
                <div className="overflow-x-auto border border-stone-800 rounded-xl bg-stone-900">
                  <table className="w-full text-left text-xs divide-y divide-stone-800 font-mono">
                    <thead className="bg-stone-950 text-stone-400 text-[11px]">
                      <tr>
                        {sqlResults[0].columns.map((col, idx) => (
                          <th key={idx} className="py-2 px-3">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800 text-stone-300">
                      {sqlResults[0].values.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-stone-800/40">
                          {row.map((val, cIdx) => (
                            <td key={cIdx} className="py-2 px-3 truncate max-w-xs">
                              {val !== null ? String(val) : <span className="text-stone-600">NULL</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: MCP SERVER INSPECTOR */}
      {activeTab === 'mcp' && (
        <div className="space-y-6">
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-emerald-400" />
                  Model Context Protocol (MCP) Server
                </h2>
                <p className="text-xs text-stone-400">
                  Standard JSON-RPC 2.0 & SSE transport endpoint running at <code className="text-emerald-400 font-mono">/api/mcp</code>
                </p>
              </div>

              <button
                onClick={handleCopyConfig}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 rounded-lg text-xs font-medium transition-colors"
              >
                {copiedConfig ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedConfig ? 'Copied' : 'Copy Claude Desktop Config'}</span>
              </button>
            </div>

            <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-stone-200 flex items-center gap-2">
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                Interactive MCP Tool Execution Playground
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Tool Method</label>
                  <select
                    value={mcpSelectedTool}
                    onChange={(e) => setMcpSelectedTool(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-200 focus:outline-none"
                  >
                    <option value="search_multi_engine">search_multi_engine</option>
                    <option value="rig_provider_agent">rig_provider_agent</option>
                    <option value="generate_seasonal_schedule">generate_seasonal_schedule</option>
                    <option value="sync_sqlite_db">sync_sqlite_db</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-stone-400 mb-1">Query Argument</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={mcpQueryInput}
                      onChange={(e) => setMcpQueryInput(e.target.value)}
                      placeholder="Enter query argument..."
                      className="flex-1 px-3 py-2 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-200 focus:outline-none"
                    />
                    <button
                      onClick={handleRunMcpTool}
                      disabled={isCallingMcp}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Play className="w-3 h-3" />
                      <span>{isCallingMcp ? 'Calling...' : 'Call'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {mcpToolResult && (
                <div className="mt-3">
                  <div className="text-[11px] text-stone-400 mb-1 font-mono">JSON-RPC 2.0 Response Result:</div>
                  <pre className="p-3 bg-black/60 rounded-lg font-mono text-[11px] text-emerald-400 overflow-x-auto max-h-48 border border-stone-800">
                    {JSON.stringify(mcpToolResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: RIG.RS ARCHITECTURE */}
      {activeTab === 'rig' && (
        <div className="space-y-6">
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-amber-400" />
                  Rig.rs AI Provider Framework Integration
                </h2>
                <p className="text-xs text-stone-400">
                  Built with <a href="https://rig.rs/" target="_blank" rel="noopener noreferrer" className="text-amber-400 underline">rig.rs</a> (crate: <code className="text-amber-300">rig-core = "0.47"</code>) for unified LLM provider switching in Rust.
                </p>
              </div>

              <button
                onClick={onOpenRigModal}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs transition-colors"
              >
                Open Rig Hub
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-stone-900 border border-stone-750 rounded-xl space-y-2">
                <span className="font-bold text-amber-300 block">Rig Provider Client in Rust</span>
                <p className="text-stone-400 text-[11px]">
                  Reads <code className="text-stone-300">GEMINI_API_KEY</code> from the environment and instantiates completion models with type-safe tool execution.
                </p>
                <pre className="p-2.5 bg-black/60 rounded-lg font-mono text-[11px] text-amber-300 border border-stone-800">
{`let client = Gemini::from_env()?;
let model = client.completion("gemini-2.5-flash");
let agent = AgentBuilder::new(model)
    .preamble("Technical architect")
    .build();`}
                </pre>
              </div>

              <div className="p-4 bg-stone-900 border border-stone-750 rounded-xl space-y-2">
                <span className="font-bold text-emerald-300 block">Multi-Provider Switching</span>
                <p className="text-stone-400 text-[11px]">
                  Easily swap between Gemini, OpenAI, Anthropic, or local offline Ollama models without modifying prompt templates.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  <span className="px-2 py-1 rounded bg-stone-800 text-stone-300 text-[10px] font-mono border border-stone-700">rig::providers::gemini</span>
                  <span className="px-2 py-1 rounded bg-stone-800 text-stone-300 text-[10px] font-mono border border-stone-700">rig::providers::anthropic</span>
                  <span className="px-2 py-1 rounded bg-stone-800 text-stone-300 text-[10px] font-mono border border-stone-700">rig::providers::openai</span>
                  <span className="px-2 py-1 rounded bg-stone-800 text-stone-300 text-[10px] font-mono border border-stone-700">rig::providers::ollama</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: TAURI & RUST HUB */}
      {activeTab === 'tauri' && (
        <div className="space-y-6">
          <div className="bg-stone-850/80 border border-stone-800 rounded-2xl p-6 shadow-md space-y-5">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-stone-100 flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-cyan-400" />
                  Cross-Platform Tauri & Rust Native Backend
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800 font-mono">
                  Windows • macOS • Linux
                </span>
              </div>
              <p className="text-xs text-stone-400 mt-1">
                PlanTerra includes a complete, high-performance Rust backend in <code className="text-cyan-300 font-mono">src-tauri/</code> with native rusqlite persistence and native MCP server capabilities.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-stone-900 border border-stone-750 rounded-xl space-y-2">
                <h3 className="font-bold text-xs text-cyan-300">Run Desktop App with Tauri</h3>
                <p className="text-[11px] text-stone-400">
                  Prerequisites: Rust toolchain (<code className="text-stone-200">curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh</code>)
                </p>
                <pre className="p-3 bg-black/60 rounded-lg text-xs font-mono text-cyan-400 border border-stone-800">
                  # Run in desktop dev mode{"\n"}
                  cargo tauri dev{"\n\n"}
                  # Build native installer (.msi, .dmg, .AppImage){"\n"}
                  cargo tauri build
                </pre>
              </div>

              <div className="p-4 bg-stone-900 border border-stone-750 rounded-xl space-y-2">
                <h3 className="font-bold text-xs text-amber-300">Native Rust Backend Architecture</h3>
                <ul className="text-[11px] text-stone-400 space-y-1.5 list-disc list-inside">
                  <li><code className="text-stone-200">src-tauri/Cargo.toml</code>: Tauri 2.0, Rig-core 0.47, Rusqlite 0.31</li>
                  <li><code className="text-stone-200">src-tauri/src/rig_agent.rs</code>: Rig.rs Gemini & multi-provider agent</li>
                  <li><code className="text-stone-200">src-tauri/src/main.rs</code>: Native command handlers & state</li>
                  <li><code className="text-stone-200">src-tauri/src/mcp_server.rs</code>: Native Rust MCP JSON-RPC 2.0</li>
                  <li><code className="text-stone-200">src-tauri/src/db.rs</code>: Rusqlite tables & relational queries</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD COMPONENT */}
      {showAddComponentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-stone-900 border border-stone-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="font-bold text-stone-100 text-sm">Add Custom Component / Element</h3>
            <form onSubmit={handleAddComponent} className="space-y-3">
              <div>
                <label className="block text-[11px] text-stone-400 mb-1">Component Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 400W Monocrystalline PV Panel or 2x8 Timber"
                  value={newComponent.name}
                  onChange={(e) => setNewComponent({ ...newComponent, name: e.target.value })}
                  className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Classification Type</label>
                  <select
                    value={newComponent.type}
                    onChange={(e) => setNewComponent({ ...newComponent, type: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  >
                    <option value="structural">Structural</option>
                    <option value="hardware">Hardware</option>
                    <option value="electrical">Electrical / Solar</option>
                    <option value="biological">Biological / Flora</option>
                    <option value="aquatic">Aquatic</option>
                    <option value="vegetable">Vegetable / Crop</option>
                    <option value="component">Component</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Specifications</label>
                  <input
                    type="text"
                    placeholder="e.g. 48V, Kiln-dried, Full Sun"
                    value={newComponent.specifications}
                    onChange={(e) => setNewComponent({ ...newComponent, specifications: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Phase / Timing Window</label>
                  <input
                    type="text"
                    placeholder="e.g. Phase 1 - Framing or Apr - May"
                    value={newComponent.primaryWindowOrPhase}
                    onChange={(e) => setNewComponent({ ...newComponent, primaryWindowOrPhase: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Spacing / Quantity</label>
                  <input
                    type="text"
                    placeholder="e.g. 16 in O.C. or 4 units"
                    value={newComponent.spacingOrQuantity}
                    onChange={(e) => setNewComponent({ ...newComponent, spacingOrQuantity: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-stone-400 mb-1">Technical Notes</label>
                <textarea
                  rows={2}
                  placeholder="Tolerances, electrical circuit notes, companion species..."
                  value={newComponent.notes}
                  onChange={(e) => setNewComponent({ ...newComponent, notes: e.target.value })}
                  className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddComponentModal(false)}
                  className="px-3 py-1.5 text-xs text-stone-400 hover:text-stone-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium"
                >
                  Add Component
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD MATERIAL */}
      {showAddMaterialModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-stone-900 border border-stone-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="font-bold text-stone-100 text-sm">Add Material / Supply</h3>
            <form onSubmit={handleAddMaterial} className="space-y-3">
              <div>
                <label className="block text-[11px] text-stone-400 mb-1">Item Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 50A Circuit Breaker or 3-inch Deck Screws"
                  value={newMaterial.item}
                  onChange={(e) => setNewMaterial({ ...newMaterial, item: e.target.value })}
                  className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Category</label>
                  <select
                    value={newMaterial.category}
                    onChange={(e) => setNewMaterial({ ...newMaterial, category: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  >
                    <option value="Lumber & Timber">Lumber & Timber</option>
                    <option value="Hardware & Fasteners">Hardware & Fasteners</option>
                    <option value="Electrical & Solar">Electrical & Solar</option>
                    <option value="Plumbing & Piping">Plumbing & Piping</option>
                    <option value="Finishes & Sealants">Finishes & Sealants</option>
                    <option value="Soil & Compost">Soil & Compost</option>
                    <option value="Liner & Filtration">Liner & Filtration</option>
                    <option value="Tools & Equipment">Tools & Equipment</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Quantity</label>
                  <input
                    type="text"
                    placeholder="e.g. 2 boxes or 100 ft"
                    value={newMaterial.quantity}
                    onChange={(e) => setNewMaterial({ ...newMaterial, quantity: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Estimated Cost ($)</label>
                  <input
                    type="number"
                    value={newMaterial.estimatedCost}
                    onChange={(e) => setNewMaterial({ ...newMaterial, estimatedCost: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Supplier / Store</label>
                  <input
                    type="text"
                    placeholder="e.g. Electrical Wholesaler"
                    value={newMaterial.supplierOrSource}
                    onChange={(e) => setNewMaterial({ ...newMaterial, supplierOrSource: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddMaterialModal(false)}
                  className="px-3 py-1.5 text-xs text-stone-400 hover:text-stone-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium"
                >
                  Add Material
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD TASK */}
      {showAddTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-stone-900 border border-stone-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="font-bold text-stone-100 text-sm">Add Operational / Maintenance Task</h3>
            <form onSubmit={handleAddTask} className="space-y-3">
              <div>
                <label className="block text-[11px] text-stone-400 mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Check solar array battery electrolyte / clean panels"
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Season</label>
                  <select
                    value={newTask.season}
                    onChange={(e) => setNewTask({ ...newTask, season: e.target.value as any })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  >
                    <option value="Spring">Spring</option>
                    <option value="Summer">Summer</option>
                    <option value="Autumn">Autumn</option>
                    <option value="Winter">Winter</option>
                    <option value="Year-round">Year-round</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Frequency</label>
                  <select
                    value={newTask.frequency}
                    onChange={(e) => setNewTask({ ...newTask, frequency: e.target.value })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  >
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Seasonal startup">Seasonal startup</option>
                    <option value="Winterization">Winterization</option>
                    <option value="Annual inspection">Annual inspection</option>
                    <option value="Once">Once</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Priority</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({ ...newTask, priority: e.target.value as any })}
                    className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-stone-400 mb-1">Instructions / Specific Steps</label>
                <textarea
                  rows={2}
                  placeholder="Clear dust, verify terminal torque values, test ground fault circuit..."
                  value={newTask.instructions}
                  onChange={(e) => setNewTask({ ...newTask, instructions: e.target.value })}
                  className="w-full px-3 py-1.5 bg-stone-800 border border-stone-700 rounded-lg text-xs text-stone-100 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddTaskModal(false)}
                  className="px-3 py-1.5 text-xs text-stone-400 hover:text-stone-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium"
                >
                  Add Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
