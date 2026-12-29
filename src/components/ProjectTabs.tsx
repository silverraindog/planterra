import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Project,
  ProjectComponent,
  MaterialItem,
  MaintenanceTask,
  Citation,
  TaskStatus,
  ProjectLayout,
  ProjectTimeline,
  WeatherForecast,
  CurrencyCode,
  ExchangeRateSnapshot,
  ExpenseEntry,
  ProjectBudgetConfig,
  ProjectIdea,
  computeBudgetSummaryAndAlerts,
  getCurrencyMeta,
  getTaskStatus,
  isBudgetEnabled,
  normalizeBudgetConfig,
  toLocalIsoDate,
} from '../types/project';
import { MaintenanceKanbanBoard } from './MaintenanceKanbanBoard';
import { ProjectLayoutPlanner } from './ProjectLayoutPlanner';
import { BudgetBreakdownChart } from './BudgetBreakdownChart';
import { WeatherForecastWidget } from './WeatherForecastWidget';
import { ProjectGanttChart } from './ProjectGanttChart';
import { BudgetExpenseTracker } from './BudgetExpenseTracker';
import { WorkPhotosGallery } from './WorkPhotosGallery';
import { RisksMilestonesPanel } from './RisksMilestonesPanel';
import { IdeasAndImagesPanel } from './IdeasAndImagesPanel';
import { ResearchLibraryPanel } from './ResearchLibraryPanel';
import { ConfirmDialogOptions, ToastTone } from './FeedbackUI';
import { OllamaConfig } from '../services/ollamaService';
import { sanitizeIdeaImageUrl } from '../services/webIdeasService';
import {
  fetchExchangeRates,
  formatMoney,
  getCachedExchangeRates,
  isSnapshotFresh,
  resolveConversionRate,
} from '../services/currencyService';
import { ResolvedRegion } from '../services/regionService';
import {
  FileText,
  Table,
  Calendar,
  Camera,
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
  FileDown,
  Columns3,
  LayoutGrid,
  Grid2x2,
  GanttChartSquare,
  Wallet,
  ShieldAlert,
  Edit3,
  X,
  Flag,
  Sparkles,
  Lightbulb,
  BookOpen
} from 'lucide-react';
import { executeRawQuery, exportDatabaseBinary, importDatabaseBinary } from '../services/sqliteService';
import { callMCPMethod } from '../services/geminiService';

interface ProjectTabsProps {
  project: Project;
  theme?: 'dark' | 'light';
  resolvedRegion: ResolvedRegion;
  ollamaConfig?: OllamaConfig;
  onUpdateProject: (updated: Project) => void;
  onDeleteProject: (id: string) => void;
  onOpenDriveModal: () => void;
  onOpenRigModal?: () => void;
  onOpenExportModal?: () => void;
  onOpenSettingsModal?: () => void;
  onOpenRefineModal?: () => void;
  onOpenRefineWithIdea?: (idea: ProjectIdea) => void;
  onDuplicateProject?: () => void;
  requestedTab?: { tab: 'overview' | 'ideas' | 'research' | 'tables' | 'budget' | 'photos' | 'layout' | 'gantt' | 'schedule' | 'maintenance' | 'risks' | 'guide' | 'sqlite' | 'mcp' | 'rig' | 'tauri'; nonce: number } | null;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
  onConfirm?: (options: ConfirmDialogOptions) => Promise<boolean>;
}

export const ProjectTabs: React.FC<ProjectTabsProps> = ({
  project,
  theme = 'dark',
  resolvedRegion,
  ollamaConfig,
  onUpdateProject,
  onDeleteProject,
  onOpenDriveModal,
  onOpenRigModal,
  onOpenExportModal,
  onOpenSettingsModal,
  onOpenRefineModal,
  onOpenRefineWithIdea,
  onDuplicateProject,
  requestedTab,
  onNotify,
  onConfirm,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'ideas' | 'research' | 'tables' | 'budget' | 'photos' | 'layout' | 'gantt' | 'schedule' | 'maintenance' | 'risks' | 'guide' | 'sqlite' | 'mcp' | 'rig' | 'tauri'>('overview');
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const trackCosts = isBudgetEnabled(project);

  useEffect(() => {
    if (requestedTab?.tab) {
      const targetTab = requestedTab.tab === 'budget' && !trackCosts ? 'overview' : requestedTab.tab;
      setActiveTab(targetTab);
      requestAnimationFrame(() => {
        tabRefs.current[targetTab]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
    }
  }, [requestedTab, trackCosts]);

  useEffect(() => {
    if (!trackCosts && activeTab === 'budget') {
      setActiveTab('overview');
    }
  }, [trackCosts, activeTab]);

  const [weatherForecast, setWeatherForecast] = useState<WeatherForecast | null>(null);
  const [showEditProjectModal, setShowEditProjectModal] = useState(false);
  const [editProjectForm, setEditProjectForm] = useState({
    name: project.name,
    category: project.category,
    description: project.description,
    location: project.location,
    timezone: project.timezone,
    hemisphere: project.hemisphere,
    dimensions: project.dimensions,
    hardinessZoneOrClimate: project.hardinessZoneOrClimate || '',
    environmentConditions: project.environmentConditions,
    primaryMedium: project.primaryMedium,
    isSeasonal: project.isSeasonal,
    budgetEnabled: isBudgetEnabled(project),
    summary: project.summary,
  });

  useEffect(() => {
    setEditProjectForm({
      name: project.name,
      category: project.category,
      description: project.description,
      location: project.location,
      timezone: project.timezone,
      hemisphere: project.hemisphere,
      dimensions: project.dimensions,
      hardinessZoneOrClimate: project.hardinessZoneOrClimate || '',
      environmentConditions: project.environmentConditions,
      primaryMedium: project.primaryMedium,
      isSeasonal: project.isSeasonal,
      budgetEnabled: isBudgetEnabled(project),
      summary: project.summary,
    });
  }, [project]);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'info', title?: string) => {
      if (onNotify) onNotify(message, tone, title);
    },
    [onNotify]
  );

  const confirmAction = useCallback(
    async (options: ConfirmDialogOptions): Promise<boolean> => {
      if (onConfirm) return onConfirm(options);
      return true;
    },
    [onConfirm]
  );

  const handleSaveProjectDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProjectForm.name.trim()) return;
    onUpdateProject({
      ...project,
      name: editProjectForm.name.trim(),
      category: editProjectForm.category.trim() || project.category,
      description: editProjectForm.description.trim(),
      location: editProjectForm.location.trim(),
      timezone: editProjectForm.timezone.trim() || project.timezone,
      hemisphere: editProjectForm.hemisphere,
      dimensions: editProjectForm.dimensions.trim(),
      hardinessZoneOrClimate: editProjectForm.hardinessZoneOrClimate.trim() || undefined,
      environmentConditions: editProjectForm.environmentConditions.trim(),
      primaryMedium: editProjectForm.primaryMedium.trim(),
      isSeasonal: editProjectForm.isSeasonal,
      budgetConfig: {
        ...budgetConfig,
        budgetEnabled: editProjectForm.budgetEnabled,
      },
      summary: editProjectForm.summary.trim(),
      updatedAt: new Date().toISOString(),
    });
    setShowEditProjectModal(false);
    notify(`Saved updates to "${editProjectForm.name.trim()}".`, 'success', 'Project Updated');
  };

  const budgetConfig = useMemo(() => normalizeBudgetConfig(project.budgetConfig), [project.budgetConfig]);
  const [exchangeRates, setExchangeRates] = useState<ExchangeRateSnapshot | null>(() =>
    getCachedExchangeRates(normalizeBudgetConfig(project.budgetConfig).baseCurrency)
  );
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const fxReqSeqRef = useRef(0);

  const loadExchangeRates = useCallback(async (base: CurrencyCode, force = false) => {
    const seq = ++fxReqSeqRef.current;
    setIsLoadingRates(true);
    setRatesError(null);
    try {
      const snap = await fetchExchangeRates(base, { force });
      if (seq === fxReqSeqRef.current) {
        setExchangeRates(snap);
      }
    } catch (err: unknown) {
      if (seq === fxReqSeqRef.current) {
        setRatesError(err instanceof Error ? err.message : 'Unable to load live exchange rates.');
      }
    } finally {
      if (seq === fxReqSeqRef.current) {
        setIsLoadingRates(false);
      }
    }
  }, []);

  useEffect(() => {
    const cached = getCachedExchangeRates(budgetConfig.baseCurrency);
    if (cached) {
      setExchangeRates(cached);
    }
    if (!isSnapshotFresh(cached)) {
      void loadExchangeRates(budgetConfig.baseCurrency, false);
    }
  }, [budgetConfig.baseCurrency, loadExchangeRates]);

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

  // Materials filter & add state
  const [materialCategoryFilter, setMaterialCategoryFilter] = useState<string>('all');
  const [materialStatusFilter, setMaterialStatusFilter] = useState<'all' | 'purchased' | 'unpurchased'>('all');
  const [materialSupplierFilter, setMaterialSupplierFilter] = useState<string>('all');
  const [materialSearchQuery, setMaterialSearchQuery] = useState<string>('');
  const [showAddMaterialModal, setShowAddMaterialModal] = useState(false);

  useEffect(() => {
    setMaterialCategoryFilter('all');
    setMaterialStatusFilter('all');
    setMaterialSupplierFilter('all');
    setMaterialSearchQuery('');
    setWeatherForecast(null);
  }, [project.id]);
  const [newMaterial, setNewMaterial] = useState<Partial<MaterialItem>>({
    item: '',
    category: 'Hardware & Fasteners',
    quantity: '1 unit',
    estimatedCost: 25,
    supplierOrSource: ''
  });

  // Maintenance view & task add state
  const [maintenanceView, setMaintenanceView] = useState<'kanban' | 'seasonal'>('kanban');
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [newTask, setNewTask] = useState<Partial<MaintenanceTask>>({
    title: '',
    season: 'Spring',
    frequency: 'Monthly',
    priority: 'Medium',
    status: 'todo',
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
    const toggled = updated.find(c => c.id === compId);
    const updatedTimeline =
      project.timeline && toggled
        ? {
            ...project.timeline,
            items: project.timeline.items.map((item) =>
              item.linkedComponentId === compId
                ? {
                    ...item,
                    progress: toggled.isReadyOrInstalled ? 100 : 0,
                    color: toggled.isReadyOrInstalled ? ('emerald' as const) : item.color,
                  }
                : item
            ),
          }
        : undefined;
    onUpdateProject({
      ...project,
      components: updated,
      plants: updated,
      ...(updatedTimeline ? { timeline: updatedTimeline } : {}),
    });
  };

  const handleDeleteComponent = (compId: string) => {
    const updated = componentsList.filter(c => c.id !== compId);
    const updatedLayout = project.layout
      ? {
          ...project.layout,
          markers: project.layout.markers.map((m) =>
            m.componentId === compId ? { ...m, componentId: undefined } : m
          ),
        }
      : undefined;
    const updatedTimeline = project.timeline
      ? {
          ...project.timeline,
          items: project.timeline.items.map((item) =>
            item.linkedComponentId === compId ? { ...item, linkedComponentId: undefined } : item
          ),
        }
      : undefined;
    onUpdateProject({
      ...project,
      components: updated,
      plants: updated,
      ...(updatedLayout ? { layout: updatedLayout } : {}),
      ...(updatedTimeline ? { timeline: updatedTimeline } : {}),
    });
  };

  const handleUpdateLayout = (layout: ProjectLayout) => {
    onUpdateProject({ ...project, layout });
  };

  const handleUpdateTimeline = (timeline: ProjectTimeline) => {
    // Keep linked component delivery readiness & maintenance task status aligned
    const milestoneByComp = new Map(
      timeline.items.filter((i) => i.linkedComponentId).map((i) => [i.linkedComponentId!, i])
    );
    const itemByTask = new Map(
      timeline.items.filter((i) => i.linkedTaskId).map((i) => [i.linkedTaskId!, i])
    );

    const nextComponents = componentsList.map((comp) => {
      const linked = milestoneByComp.get(comp.id);
      if (!linked || linked.kind !== 'milestone') return comp;
      const shouldBeReady = linked.progress >= 100;
      return Boolean(comp.isReadyOrInstalled) === shouldBeReady
        ? comp
        : { ...comp, isReadyOrInstalled: shouldBeReady };
    });

    const nextTasks = project.maintenanceTasks.map((task) => {
      const linked = itemByTask.get(task.id);
      if (!linked) return task;
      const nextStatus: TaskStatus =
        linked.progress >= 100 ? 'completed' : linked.progress > 0 ? 'in_progress' : 'todo';
      const curStatus = getTaskStatus(task);
      return curStatus === nextStatus
        ? task
        : { ...task, status: nextStatus, completed: nextStatus === 'completed' };
    });

    onUpdateProject({
      ...project,
      components: nextComponents,
      plants: nextComponents,
      maintenanceTasks: nextTasks,
      timeline,
    });
  };

  const handleApplyWeatherLocation = (payload: { location: string; timezone: string; hemisphere: 'Northern' | 'Southern' }) => {
    onUpdateProject({
      ...project,
      location: payload.location,
      timezone: payload.timezone,
      hemisphere: payload.hemisphere,
    });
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
    const updatedExpenses = (project.expenses || []).map((exp) =>
      exp.materialId === matId ? { ...exp, materialId: undefined } : exp
    );
    onUpdateProject({ ...project, materials: updatedMaterials, expenses: updatedExpenses });
  };

  const handleUpdateBudgetConfig = (next: ProjectBudgetConfig) => {
    onUpdateProject({ ...project, budgetConfig: normalizeBudgetConfig(next) });
  };

  const handleSaveExpense = (expense: ExpenseEntry, markMaterialPurchased?: boolean) => {
    const existing = project.expenses || [];
    const idx = existing.findIndex((e) => e.id === expense.id);
    const nextExpenses =
      idx >= 0 ? existing.map((e, i) => (i === idx ? expense : e)) : [expense, ...existing];
    const nextMaterials =
      markMaterialPurchased && expense.materialId
        ? project.materials.map((m) => (m.id === expense.materialId ? { ...m, purchased: true } : m))
        : project.materials;
    onUpdateProject({ ...project, expenses: nextExpenses, materials: nextMaterials });
  };

  const handleDeleteExpense = (expenseId: string) => {
    const nextExpenses = (project.expenses || []).filter((e) => e.id !== expenseId);
    onUpdateProject({ ...project, expenses: nextExpenses });
  };

  const loggedMaterialIds = useMemo(() => {
    const ids = new Set<string>();
    for (const exp of project.expenses || []) {
      if (exp.materialId) ids.add(exp.materialId);
    }
    return ids;
  }, [project.expenses]);

  const unloggedPurchasedMaterials = useMemo(
    () => project.materials.filter((m) => m.purchased && !loggedMaterialIds.has(m.id)),
    [project.materials, loggedMaterialIds],
  );

  const handleLogMaterialAsExpense = (mat: MaterialItem) => {
    if (loggedMaterialIds.has(mat.id)) {
      onNotify?.(`"${mat.item}" is already logged as an expense.`, 'info');
      return;
    }
    const expense: ExpenseEntry = {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      materialId: mat.id,
      title: mat.item,
      category: mat.category || 'Other',
      amount: Math.max(0, Number(mat.estimatedCost) || 0),
      currency: budgetConfig.baseCurrency,
      exchangeRateToBase: 1,
      date: toLocalIsoDate(new Date()),
      vendor: mat.supplierOrSource || undefined,
      notes: mat.quantity ? `Converted from BOM (${mat.quantity})` : 'Converted from BOM',
    };
    handleSaveExpense(expense, true);
    onNotify?.(`Logged "${mat.item}" as an expense and marked purchased.`, 'success', 'Expense Logged');
  };

  const handleLogAllUnloggedPurchased = () => {
    if (unloggedPurchasedMaterials.length === 0) return;
    const nowIso = toLocalIsoDate(new Date());
    const additions: ExpenseEntry[] = unloggedPurchasedMaterials.map((mat, idx) => ({
      id: `exp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      materialId: mat.id,
      title: mat.item,
      category: mat.category || 'Other',
      amount: Math.max(0, Number(mat.estimatedCost) || 0),
      currency: budgetConfig.baseCurrency,
      exchangeRateToBase: 1,
      date: nowIso,
      vendor: mat.supplierOrSource || undefined,
      notes: mat.quantity ? `Batch converted from BOM (${mat.quantity})` : 'Batch converted from BOM',
    }));
    onUpdateProject({ ...project, expenses: [...additions, ...(project.expenses || [])] });
    onNotify?.(
      `Logged ${additions.length} purchased material${additions.length === 1 ? '' : 's'} into the expense tracker.`,
      'success',
      'BOM Expenses Logged',
    );
  };

  const handleUpdateMaterialEstimate = (materialId: string, nextEstimatedCostBase: number) => {
    const nextMaterials = project.materials.map((m) =>
      m.id === materialId ? { ...m, estimatedCost: Math.max(0, nextEstimatedCostBase) } : m
    );
    onUpdateProject({ ...project, materials: nextMaterials });
  };

  const handleChangeBaseCurrency = (nextBase: CurrencyCode, convertExisting: boolean, factor: number) => {
    const oldBase = budgetConfig.baseCurrency;
    if (nextBase === oldBase) return;
    const dec = getCurrencyMeta(nextBase).decimals;
    const safeFactor = convertExisting && Number.isFinite(factor) && factor > 0 ? factor : 1;

    const nextMaterials = convertExisting
      ? project.materials.map((m) => ({
          ...m,
          estimatedCost: Number(((Number(m.estimatedCost) || 0) * safeFactor).toFixed(dec)),
        }))
      : project.materials;

    const nextExpenses = (project.expenses || []).map((exp) => {
      if (exp.currency === nextBase) {
        return { ...exp, exchangeRateToBase: 1 };
      }
      if (convertExisting) {
        const oldRate = exp.currency === oldBase ? 1 : exp.exchangeRateToBase || 1;
        return { ...exp, exchangeRateToBase: Number((oldRate * safeFactor).toFixed(6)) };
      }
      return exp;
    });

    const nextCustomRates: Partial<Record<CurrencyCode, number>> = {};
    if (convertExisting && budgetConfig.customRates) {
      for (const [code, val] of Object.entries(budgetConfig.customRates)) {
        if (code === nextBase || typeof val !== 'number' || !Number.isFinite(val) || val <= 0) continue;
        nextCustomRates[code as CurrencyCode] = Number((val / safeFactor).toFixed(6));
      }
    }

    const nextCap =
      budgetConfig.customBudgetCap !== null
        ? convertExisting
          ? Number((budgetConfig.customBudgetCap * safeFactor).toFixed(dec))
          : budgetConfig.customBudgetCap
        : null;

    onUpdateProject({
      ...project,
      materials: nextMaterials,
      expenses: nextExpenses,
      budgetConfig: normalizeBudgetConfig({
        ...budgetConfig,
        baseCurrency: nextBase,
        displayCurrency: nextBase,
        useAppCurrency: nextBase === resolvedRegion.currency,
        customBudgetCap: nextCap,
        customRates: nextCustomRates,
      }),
    });
  };

  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMaterial.item) return;
    const item: MaterialItem = {
      id: `m-${Date.now()}`,
      item: newMaterial.item,
      category: newMaterial.category || 'Other',
      quantity: newMaterial.quantity || '1',
      estimatedCost: trackCosts ? Number(newMaterial.estimatedCost) || 0 : 0,
      purchased: false,
      supplierOrSource: newMaterial.supplierOrSource || ''
    };
    onUpdateProject({ ...project, materials: [...project.materials, item] });
    setShowAddMaterialModal(false);
    setNewMaterial({ item: '', category: 'Hardware & Fasteners', estimatedCost: 20 });
  };

  const syncTimelineWithTasks = (tasks: MaintenanceTask[]): ProjectTimeline | undefined => {
    if (!project.timeline) return undefined;
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    return {
      ...project.timeline,
      items: project.timeline.items.map((item) => {
        if (!item.linkedTaskId) return item;
        const task = taskMap.get(item.linkedTaskId);
        if (!task) return { ...item, linkedTaskId: undefined };
        const st = getTaskStatus(task);
        const nextProgress = st === 'completed' ? 100 : st === 'in_progress' ? 50 : 0;
        return item.progress === nextProgress ? item : { ...item, progress: nextProgress };
      }),
    };
  };

  const handleToggleTask = (taskId: string) => {
    const updatedTasks = project.maintenanceTasks.map((t) => {
      if (t.id !== taskId) return t;
      const nextStatus: TaskStatus = getTaskStatus(t) === 'completed' ? 'todo' : 'completed';
      return { ...t, status: nextStatus, completed: nextStatus === 'completed' };
    });
    const updatedTimeline = syncTimelineWithTasks(updatedTasks);
    onUpdateProject({ ...project, maintenanceTasks: updatedTasks, ...(updatedTimeline ? { timeline: updatedTimeline } : {}) });
  };

  const handleMoveTask = (taskId: string, targetStatus: TaskStatus, beforeTaskId?: string) => {
    const existing = project.maintenanceTasks.find((t) => t.id === taskId);
    if (!existing) return;

    const updatedTask: MaintenanceTask = {
      ...existing,
      status: targetStatus,
      completed: targetStatus === 'completed',
    };

    const remaining = project.maintenanceTasks.filter((t) => t.id !== taskId);
    let nextTasks: MaintenanceTask[];
    if (beforeTaskId && beforeTaskId !== taskId) {
      const insertIdx = remaining.findIndex((t) => t.id === beforeTaskId);
      nextTasks =
        insertIdx !== -1
          ? [...remaining.slice(0, insertIdx), updatedTask, ...remaining.slice(insertIdx)]
          : [...remaining, updatedTask];
    } else {
      nextTasks = [...remaining, updatedTask];
    }

    const unchanged =
      nextTasks.length === project.maintenanceTasks.length &&
      nextTasks.every(
        (task, idx) =>
          task.id === project.maintenanceTasks[idx].id &&
          getTaskStatus(task) === getTaskStatus(project.maintenanceTasks[idx]) &&
          task.completed === project.maintenanceTasks[idx].completed
      );
    if (unchanged) return;

    const updatedTimeline = syncTimelineWithTasks(nextTasks);
    onUpdateProject({ ...project, maintenanceTasks: nextTasks, ...(updatedTimeline ? { timeline: updatedTimeline } : {}) });
  };

  const handleOpenAddTask = (initialStatus: TaskStatus = 'todo') => {
    setNewTask({
      title: '',
      season: 'Spring',
      frequency: 'Monthly',
      priority: 'Medium',
      status: initialStatus,
      instructions: '',
      targetMonth: '',
    });
    setShowAddTaskModal(true);
  };

  const handleDeleteTask = (taskId: string) => {
    const updatedTasks = project.maintenanceTasks.filter(t => t.id !== taskId);
    const updatedTimeline = syncTimelineWithTasks(updatedTasks);
    onUpdateProject({ ...project, maintenanceTasks: updatedTasks, ...(updatedTimeline ? { timeline: updatedTimeline } : {}) });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title) return;
    const status: TaskStatus = newTask.status || 'todo';
    const task: MaintenanceTask = {
      id: `t-${Date.now()}`,
      title: newTask.title,
      season: newTask.season || 'Spring',
      frequency: newTask.frequency || 'Monthly',
      instructions: newTask.instructions || '',
      status,
      completed: status === 'completed',
      priority: newTask.priority || 'Medium',
      targetMonth: newTask.targetMonth || ''
    };
    onUpdateProject({ ...project, maintenanceTasks: [...project.maintenanceTasks, task] });
    setShowAddTaskModal(false);
    setNewTask({
      title: '',
      season: 'Spring',
      frequency: 'Monthly',
      priority: 'Medium',
      status: 'todo',
      instructions: '',
      targetMonth: ''
    });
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
      notify(`Export error: ${err.message}`, 'error', 'SQLite Export Failed');
    }
  };

  const handleImportSQLiteFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const buffer = reader.result as ArrayBuffer;
        await importDatabaseBinary(new Uint8Array(buffer));
        notify('SQLite database imported successfully. Reloading workspace...', 'success', 'Import Complete');
        setTimeout(() => window.location.reload(), 650);
      } catch (err: any) {
        notify(`Import failed: ${err.message}`, 'error', 'SQLite Import Failed');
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
          location: mcpQueryInput || project.location,
          category: project.category,
          projectName: project.name,
          projectCategory: project.category,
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
  const totalMaterialCount = project.materials.length;
  const purchasedMaterialCount = project.materials.filter((m) => m.purchased).length;
  const percentPurchasedCount = totalMaterialCount > 0 ? Math.round((purchasedMaterialCount / totalMaterialCount) * 100) : 0;
  const percentPurchasedCost = totalCost > 0 ? Math.round((purchasedCost / totalCost) * 100) : 0;

  const materialCategories = useMemo(
    () => Array.from(new Set(project.materials.map((m) => (m.category || 'Other').trim() || 'Other'))).sort(),
    [project.materials]
  );
  const materialSuppliers = useMemo(
    () => Array.from(new Set(project.materials.map((m) => (m.supplierOrSource || 'Unspecified').trim()).filter(Boolean))).sort(),
    [project.materials]
  );

  useEffect(() => {
    if (materialCategoryFilter !== 'all' && !materialCategories.includes(materialCategoryFilter)) {
      setMaterialCategoryFilter('all');
    }
    if (materialSupplierFilter !== 'all' && !materialSuppliers.includes(materialSupplierFilter)) {
      setMaterialSupplierFilter('all');
    }
  }, [materialCategories, materialSuppliers, materialCategoryFilter, materialSupplierFilter]);

  const filteredMaterials = useMemo(() => {
    const q = materialSearchQuery.trim().toLowerCase();
    return project.materials.filter((m) => {
      if (materialCategoryFilter !== 'all' && ((m.category || 'Other').trim() || 'Other') !== materialCategoryFilter) {
        return false;
      }
      if (materialStatusFilter === 'purchased' && !m.purchased) return false;
      if (materialStatusFilter === 'unpurchased' && m.purchased) return false;
      if (materialSupplierFilter !== 'all' && (m.supplierOrSource || 'Unspecified').trim() !== materialSupplierFilter) {
        return false;
      }
      if (q) {
        const hay = `${m.item} ${m.category} ${m.supplierOrSource || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [project.materials, materialCategoryFilter, materialStatusFilter, materialSupplierFilter, materialSearchQuery]);
  const completedTasks = project.maintenanceTasks.filter(t => getTaskStatus(t) === 'completed').length;
  const totalTasks = project.maintenanceTasks.length;
  const tasksPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const layoutMarkerCount = project.layout?.markers.length ?? 0;
  const ganttItemCount =
    project.timeline?.items.length ??
    (project.constructionGuide?.length || 0) + componentsList.length + project.maintenanceTasks.length;

  const budgetSummary = useMemo(
    () => computeBudgetSummaryAndAlerts(project.materials, project.expenses || [], project.budgetConfig),
    [project.materials, project.expenses, project.budgetConfig]
  );
  const desiredDisplayCurrency: CurrencyCode = budgetSummary.config.useAppCurrency
    ? resolvedRegion.currency
    : budgetSummary.config.displayCurrency;
  const displayRateInfo = useMemo(
    () =>
      resolveConversionRate(
        budgetSummary.config.baseCurrency,
        desiredDisplayCurrency,
        budgetSummary.config.baseCurrency,
        exchangeRates,
        budgetSummary.config.customRates
      ),
    [budgetSummary.config.baseCurrency, desiredDisplayCurrency, exchangeRates, budgetSummary.config.customRates]
  );
  const effectiveDisplayCurrency: CurrencyCode = displayRateInfo
    ? desiredDisplayCurrency
    : budgetSummary.config.baseCurrency;
  const effectiveDisplayRate = displayRateInfo ? displayRateInfo.rate : 1;
  const effectiveDisplayLocale =
    effectiveDisplayCurrency === resolvedRegion.currency ? resolvedRegion.locale : undefined;
  const activeRegionLabel = budgetSummary.config.useAppCurrency ? resolvedRegion.countryName : undefined;
  const isAutoRegionCurrency = budgetSummary.config.useAppCurrency && resolvedRegion.mode === 'auto';
  const hasRecordedExpenses = (project.expenses || []).length > 0;
  const urgentBudgetAlertCount = budgetSummary.activeAlerts.filter(
    (a) => a.severity === 'critical' || a.severity === 'warning'
  ).length;
  const componentsReadyCount = componentsList.filter((c) => c.isReadyOrInstalled).length;
  const openRisksCount = (project.risks || []).filter((r) => r.status !== 'Resolved').length;
  const highCriticalRisksCount = (project.risks || []).filter(
    (r) => r.status !== 'Resolved' && (r.severity === 'High' || r.severity === 'Critical')
  ).length;
  const upcomingMilestone = useMemo(() => {
    const items = project.timeline?.items || [];
    const incomplete = items
      .filter((item) => item.progress < 100)
      .slice()
      .sort((a, b) => a.endDate.localeCompare(b.endDate));
    return incomplete[0] || items[0] || null;
  }, [project.timeline]);

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Project Hero Header */}
      <div className="bg-paper-50 dark:bg-stone-850/90 rounded-2xl border border-paper-300 dark:border-stone-800 p-5 sm:p-6 shadow-sm dark:shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/10 dark:bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {project.category}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-sky-50 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                {project.hemisphere} Hemisphere
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                Rig.rs Powered
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700">
                {project.hardinessZoneOrClimate || 'Temperate'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100 mt-2 tracking-tight">
              {project.name}
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-1 max-w-2xl line-clamp-2">
              {project.description}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {onOpenRefineModal && (
              <button
                type="button"
                onClick={onOpenRefineModal}
                className="flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded-xl text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                title="Expand this project plan with AI suggestions"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>AI Refine</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowEditProjectModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              title="Edit project details and metadata"
            >
              <Edit3 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Edit Details</span>
            </button>
            {onDuplicateProject && (
              <button
                type="button"
                onClick={onDuplicateProject}
                className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                title="Duplicate this project"
              >
                <Copy className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span className="hidden sm:inline">Duplicate</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenExportModal}
              className="flex items-center gap-1.5 px-3 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-600/20 dark:shadow-emerald-950/40 transition-all hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              title="Export Report to Markdown, PDF, Release Notes, or Calendar (.ics)"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={onOpenDriveModal}
              className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-sky-700 dark:text-sky-400 border border-paper-300 dark:border-stone-700 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Drive Sync</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const confirmed = await confirmAction({
                  title: 'Delete Project?',
                  message: `Are you sure you want to delete "${project.name}"? This removes it and all associated items from your SQLite database.`,
                  confirmLabel: 'Delete Project',
                  cancelLabel: 'Cancel',
                  tone: 'danger',
                });
                if (confirmed) {
                  onDeleteProject(project.id);
                }
              }}
              className="p-2 text-stone-500 dark:text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl border border-transparent hover:border-rose-200 dark:hover:border-rose-900/50 transition-colors"
              title="Delete Project"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Environmental & Medium Specs Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-paper-300 dark:border-stone-800/80 text-xs">
          <div className="flex items-center gap-2 text-stone-800 dark:text-stone-300">
            <Compass className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <div className="truncate">
              <span className="text-stone-600 dark:text-stone-400 block text-[10px]">Location / Timezone</span>
              <span className="font-medium truncate">{project.location} ({project.timezone})</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-stone-800 dark:text-stone-300">
            <Sun className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <div className="truncate">
              <span className="text-stone-600 dark:text-stone-400 block text-[10px]">Environment / Space</span>
              <span className="font-medium truncate">{project.environmentConditions}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-stone-800 dark:text-stone-300">
            <Droplet className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <div className="truncate">
              <span className="text-stone-600 dark:text-stone-400 block text-[10px]">Primary Medium</span>
              <span className="font-medium truncate">{project.primaryMedium}</span>
            </div>
          </div>

          {trackCosts ? (
            <button
              type="button"
              onClick={() => setActiveTab('budget')}
              className="flex items-center gap-2 text-stone-800 dark:text-stone-300 text-left rounded-lg -m-1 p-1 hover:bg-paper-200/60 dark:hover:bg-stone-800/60 transition-colors"
              title="Open Budget & Expense Tracker"
            >
              <DollarSign className={`w-4 h-4 shrink-0 ${urgentBudgetAlertCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`} />
              <div className="truncate">
                <span className="text-stone-600 dark:text-stone-400 block text-[10px]">
                  {hasRecordedExpenses ? 'Actual / Planned Budget' : 'Bill of Materials'}
                  {urgentBudgetAlertCount > 0 && (
                    <span className="text-rose-700 dark:text-rose-400 font-semibold">
                      {' '}· {urgentBudgetAlertCount} {urgentBudgetAlertCount === 1 ? 'alert' : 'alerts'}
                    </span>
                  )}
                </span>
                <span className="font-medium font-mono tabular-nums truncate">
                  {formatMoney(
                    (hasRecordedExpenses ? budgetSummary.totalActualBase : purchasedCost) * effectiveDisplayRate,
                    effectiveDisplayCurrency,
                    { whole: true, locale: effectiveDisplayLocale }
                  )}{' '}
                  /{' '}
                  {formatMoney(
                    (hasRecordedExpenses ? budgetSummary.effectiveBudgetBase : totalCost) * effectiveDisplayRate,
                    effectiveDisplayCurrency,
                    { whole: true, locale: effectiveDisplayLocale }
                  )}
                </span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('tables')}
              className="flex items-center gap-2 text-stone-800 dark:text-stone-300 text-left rounded-lg -m-1 p-1 hover:bg-paper-200/60 dark:hover:bg-stone-800/60 transition-colors"
              title="Open Materials & Technical Inventory"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <div className="truncate">
                <span className="text-stone-600 dark:text-stone-400 block text-[10px]">
                  Materials Checklist
                </span>
                <span className="font-medium font-mono tabular-nums truncate">
                  {purchasedMaterialCount} / {totalMaterialCount} acquired
                </span>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs (Accessible keyboard navigation + smooth mobile snap scrolling) */}
      <div
        role="tablist"
        aria-label="Project workspace sections"
        onKeyDown={(e) => {
          const allIds = ['overview', 'ideas', 'research', 'tables', 'budget', 'photos', 'layout', 'gantt', 'schedule', 'maintenance', 'risks', 'guide', 'sqlite', 'mcp', 'rig', 'tauri'] as const;
          const ids = allIds.filter((id) => trackCosts || id !== 'budget');
          const idx = ids.indexOf(activeTab);
          let nextIdx = -1;
          if (e.key === 'ArrowRight') nextIdx = (idx + 1) % ids.length;
          else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + ids.length) % ids.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = ids.length - 1;
          if (nextIdx >= 0) {
            e.preventDefault();
            const nextId = ids[nextIdx];
            setActiveTab(nextId);
            const btn = tabRefs.current[nextId];
            btn?.focus();
            btn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }
        }}
        className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto snap-x snap-mandatory pb-1 scrollbar-none border-b border-paper-300 dark:border-stone-800 -mx-1 px-1"
      >
        {[
          { id: 'overview', label: 'Overview & Visuals', icon: FileText },
          {
            id: 'ideas',
            label: 'Ideas & Images',
            icon: Lightbulb,
            count: (project.ideas?.length || 0) > 0 ? `${project.ideas.length}` : undefined,
          },
          {
            id: 'research',
            label: 'Research & SKILL.md',
            icon: BookOpen,
            count: (project.researchDocs?.length || 0) > 0 ? `${project.researchDocs!.length}` : undefined,
          },
          { id: 'tables', label: 'Tables & BOM', icon: Table, count: `${componentsList.length + project.materials.length}` },
          ...(trackCosts
            ? [{
                id: 'budget',
                label: 'Budget & Expenses',
                icon: Wallet,
                count:
                  urgentBudgetAlertCount > 0
                    ? `${urgentBudgetAlertCount}!`
                    : hasRecordedExpenses
                      ? `${Math.round(budgetSummary.spentPct)}%`
                      : undefined,
                alertTone: urgentBudgetAlertCount > 0,
              }]
            : []),
          {
            id: 'photos',
            label: 'Work Photos',
            icon: Camera,
            count:
              (project.workPhotos?.length || 0) + (trackCosts ? project.expenses?.filter((e) => e.workPhotoUrl)?.length || 0 : 0) > 0
                ? `${(project.workPhotos?.length || 0) + (trackCosts ? project.expenses?.filter((e) => e.workPhotoUrl)?.length || 0 : 0)}`
                : undefined,
          },
          { id: 'layout', label: 'Layout Planner', icon: Grid2x2, count: layoutMarkerCount > 0 ? `${layoutMarkerCount}` : undefined },
          { id: 'gantt', label: 'Gantt Chart', icon: GanttChartSquare, count: ganttItemCount > 0 ? `${ganttItemCount}` : undefined },
          { id: 'schedule', label: 'Seasonal Schedule', icon: Calendar, count: `${componentsList.length}` },
          { id: 'maintenance', label: 'Maintenance Tasks', icon: CheckSquare, count: `${tasksPercent}%` },
          {
            id: 'risks',
            label: 'Risks & Milestones',
            icon: ShieldAlert,
            count: openRisksCount > 0 ? `${openRisksCount}` : undefined,
            alertTone: highCriticalRisksCount > 0,
          },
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
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveTab(tab.id as any)}
              className={`snap-start flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2.5 rounded-t-xl text-xs font-semibold whitespace-nowrap transition-all border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 ${
                isActive
                  ? 'bg-paper-50 dark:bg-stone-800/80 text-emerald-700 dark:text-emerald-400 border-emerald-600 dark:border-emerald-500 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200/70 dark:hover:bg-stone-850/50 border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500 dark:text-stone-400'}`} />
              <span>{tab.label}</span>
              {tab.count && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-md tabular-nums ${
                  'alertTone' in tab && tab.alertTone
                    ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                    : isActive
                      ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-400'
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
          {/* Quick Stats KPI Dashboard */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('tables')}
              className="p-3.5 rounded-2xl bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-emerald-500/60 text-left transition-all shadow-xs"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <Layers className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                Components
              </span>
              <span className="block mt-1 text-lg font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                {componentsReadyCount}/{componentsList.length}
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400">Ready / Installed</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('tables')}
              className="p-3.5 rounded-2xl bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-emerald-500/60 text-left transition-all shadow-xs"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                Materials
              </span>
              <span className="block mt-1 text-lg font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                {percentPurchasedCount}%
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400">{purchasedMaterialCount}/{totalMaterialCount} acquired</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('maintenance')}
              className="p-3.5 rounded-2xl bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-emerald-500/60 text-left transition-all shadow-xs"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <CheckSquare className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                Tasks Done
              </span>
              <span className="block mt-1 text-lg font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                {tasksPercent}%
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400">{completedTasks}/{totalTasks} complete</span>
            </button>

            {trackCosts ? (
              <button
                type="button"
                onClick={() => setActiveTab('budget')}
                className="p-3.5 rounded-2xl bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-emerald-500/60 text-left transition-all shadow-xs"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
                  <Wallet className={`w-3 h-3 ${urgentBudgetAlertCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`} />
                  Budget Used
                </span>
                <span className={`block mt-1 text-lg font-extrabold font-mono tabular-nums ${budgetSummary.spentPct > 100 ? 'text-rose-700 dark:text-rose-400' : 'text-stone-900 dark:text-stone-100'}`}>
                  {Math.round(hasRecordedExpenses ? budgetSummary.spentPct : percentPurchasedCost)}%
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 truncate block">
                  {formatMoney(
                    (hasRecordedExpenses ? budgetSummary.totalActualBase : purchasedCost) * effectiveDisplayRate,
                    effectiveDisplayCurrency,
                    { compact: true, locale: effectiveDisplayLocale }
                  )}{' '}
                  of{' '}
                  {formatMoney(
                    (hasRecordedExpenses ? budgetSummary.effectiveBudgetBase : totalCost) * effectiveDisplayRate,
                    effectiveDisplayCurrency,
                    { compact: true, locale: effectiveDisplayLocale }
                  )}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('ideas')}
                className="p-3.5 rounded-2xl bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-amber-500/60 text-left transition-all shadow-xs"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
                  <Lightbulb className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  Ideas &amp; Images
                </span>
                <span className="block mt-1 text-lg font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                  {project.ideas?.length || 0}
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 truncate block">
                  Saved visual concepts
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('risks')}
              className="p-3.5 rounded-2xl bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-amber-500/60 text-left transition-all shadow-xs"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <ShieldAlert className={`w-3 h-3 ${highCriticalRisksCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`} />
                Open Risks
              </span>
              <span className="block mt-1 text-lg font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                {openRisksCount}
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400">
                {highCriticalRisksCount > 0 ? `${highCriticalRisksCount} high/critical` : 'All manageable'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('gantt')}
              className="p-3.5 rounded-2xl bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 hover:border-sky-500/60 text-left transition-all shadow-xs"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <Flag className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                Next Milestone
              </span>
              <span className="block mt-1 text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                {upcomingMilestone ? upcomingMilestone.title : 'Unscheduled'}
              </span>
              <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                {upcomingMilestone ? `${upcomingMilestone.endDate} · ${upcomingMilestone.progress}%` : 'Open Gantt'}
              </span>
            </button>
          </div>

          <WeatherForecastWidget
            project={project}
            forecast={weatherForecast}
            onForecastChange={setWeatherForecast}
            onApplyLocationToProject={handleApplyWeatherLocation}
          />

          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2 mb-3">
              <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Executive AI Project Blueprint
            </h2>
            <div className="text-stone-700 dark:text-stone-300 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
              {project.summary}
            </div>
          </div>

          {trackCosts && (
            <BudgetBreakdownChart
              materials={project.materials}
              theme={theme}
              currencyCode={effectiveDisplayCurrency}
              baseCurrency={budgetSummary.config.baseCurrency}
              exchangeRate={effectiveDisplayRate}
              locale={effectiveDisplayLocale}
              regionLabel={activeRegionLabel}
              isAutoCurrency={isAutoRegionCurrency}
              targetCurrencyCode={desiredDisplayCurrency}
              isLoadingRates={isLoadingRates}
              onOpenSettings={onOpenSettingsModal}
              compact
              onAddMaterial={() => setShowAddMaterialModal(true)}
              onViewAllMaterials={() => setActiveTab('budget')}
            />
          )}

          {/* Work-in-Progress Photos Strip on Overview */}
          {((project.workPhotos && project.workPhotos.length > 0) || (project.expenses && project.expenses.some((e) => e.workPhotoUrl))) && (
            <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Recent Work-in-Progress Photos</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('photos')}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                >
                  <span>View gallery</span>
                  <span>→</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                {[
                  ...(project.workPhotos || []),
                  ...(project.expenses || [])
                    .filter((e) => e.workPhotoUrl)
                    .map((e) => ({
                      id: `exp-${e.id}`,
                      title: e.title,
                      imageUrl: e.workPhotoUrl!,
                      thumbnailUrl: e.workPhotoThumbUrl || e.workPhotoUrl!,
                      date: e.date,
                      stageOrPhase: e.category,
                    })),
                ]
                  .slice(0, 6)
                  .map((photo) => (
                    <div
                      key={photo.id}
                      onClick={() => setActiveTab('photos')}
                      className="group cursor-pointer rounded-xl overflow-hidden border border-paper-300 dark:border-stone-800 bg-paper-100 dark:bg-stone-900 shadow-2xs hover:shadow-sm hover:border-emerald-500/60 transition-all"
                    >
                      <div className="aspect-square relative overflow-hidden">
                        <img
                          src={photo.thumbnailUrl || photo.imageUrl}
                          alt={photo.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        {photo.stageOrPhase && (
                          <span className="absolute bottom-1 left-1 max-w-[90%] truncate text-[9px] font-semibold px-1.5 py-0.5 rounded bg-black/70 text-white backdrop-blur-xs">
                            {photo.stageOrPhase}
                          </span>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="text-[11px] font-medium text-stone-900 dark:text-stone-100 truncate">
                          {photo.title}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {project.ideas && project.ideas.length > 0 ? (
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  Visual References &amp; Technical Concepts
                </h2>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-stone-600 dark:text-stone-400">
                    {project.ideas.length} curated reference{project.ideas.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ideas')}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Open Ideas &amp; Images Studio →
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {project.ideas.slice(0, 6).map((idea) => {
                  const safeImg = sanitizeIdeaImageUrl(idea.imageUrl);
                  return (
                    <div
                      key={idea.id}
                      onClick={() => setActiveTab('ideas')}
                      className="group cursor-pointer bg-paper-50 dark:bg-stone-850 border border-paper-300 dark:border-stone-800 rounded-2xl overflow-hidden shadow-sm dark:shadow-lg hover:border-emerald-500/60 dark:hover:border-emerald-500/40 transition-all"
                    >
                      <div className="relative h-48 overflow-hidden bg-paper-200 dark:bg-stone-900">
                        {safeImg ? (
                          <img
                            src={safeImg}
                            alt={idea.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-500/10 via-teal-500/10 to-amber-500/10">
                            <Lightbulb className="w-7 h-7 text-amber-600 dark:text-amber-400" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-1">
                          {(idea.tags || []).slice(0, 4).map((tag, tIdx) => (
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
                        <h3 className="font-bold text-stone-900 dark:text-stone-200 text-xs sm:text-sm group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
                          {idea.title}
                        </h3>
                        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-3">
                          {idea.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
                  <Lightbulb className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">AI Ideas &amp; Web Image Studio</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                    Generate extra design ideas, pull real reference photos from the internet, or save your own inspiration links.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('ideas')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                Open Ideas &amp; Images Studio →
              </button>
            </div>
          )}

          {/* Real Citations */}
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Research Citations & Verified Sources
              </h2>
              <span className="text-xs text-stone-600 dark:text-stone-400 font-mono">
                {project.citations.length} Verified Sources
              </span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 mb-4">
              The agent grounded its structural recommendations, safety clearances, and seasonal windows using the following authoritative sources:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {project.citations.map((citation, cIdx) => (
                <a
                  key={cIdx}
                  href={citation.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-xl bg-white hover:bg-paper-100 dark:bg-stone-800/80 dark:hover:bg-stone-750 border border-paper-300 dark:border-stone-700/80 hover:border-sky-400 dark:hover:border-sky-500/50 transition-all flex items-start justify-between gap-3 group"
                >
                  <div className="space-y-1 overflow-hidden">
                    <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950 text-sky-800 dark:text-sky-400 border border-sky-200 dark:border-sky-800 inline-block">
                      {citation.sourceEngine || 'Technical Source'}
                    </span>
                    <h3 className="text-xs font-semibold text-stone-900 dark:text-stone-200 group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors truncate">
                      {citation.title}
                    </h3>
                    {citation.snippet && (
                      <p className="text-[11px] text-stone-600 dark:text-stone-400 line-clamp-2">
                        {citation.snippet}
                      </p>
                    )}
                    <span className="text-[10px] text-sky-700 dark:text-sky-400/80 font-mono truncate block">
                      {citation.url}
                    </span>
                  </div>
                  <ExternalLink className="w-4 h-4 text-stone-500 dark:text-stone-400 group-hover:text-sky-700 dark:group-hover:text-sky-400 shrink-0 mt-1 transition-colors" />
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
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm dark:shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>Components & Technical Inventory ({componentsList.length})</span>
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Manage structural units, biological species, electrical modules, and hardware components.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={componentFilter}
                  onChange={(e) => setComponentFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 focus:outline-none focus:border-emerald-500"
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
              <table className="w-full text-left text-xs divide-y divide-paper-200 dark:divide-stone-800">
                <thead className="bg-paper-200/60 dark:bg-stone-900/60 text-stone-600 dark:text-stone-400 font-semibold uppercase text-[10px] tracking-wider">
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
                <tbody className="divide-y divide-paper-200 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
                  {componentsList
                    .filter(c => componentFilter === 'all' || c.type === componentFilter)
                    .map((comp) => (
                      <tr key={comp.id} className="hover:bg-paper-100/90 dark:hover:bg-stone-800/40 transition-colors">
                        <td className="py-3 px-3">
                          <button
                            onClick={() => handleToggleComponent(comp.id)}
                            className={`p-1 rounded-md transition-colors ${
                              comp.isReadyOrInstalled ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-300'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="py-3 px-3 font-semibold text-stone-900 dark:text-stone-100">{comp.name}</td>
                        <td className="py-3 px-3 capitalize">
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700">
                            {comp.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-sky-700 dark:text-sky-400">
                          {comp.primaryWindowOrPhase || (comp as any).indoorSowWindow || 'Active'}
                        </td>
                        <td className="py-3 px-3 text-stone-700 dark:text-stone-300">
                          {comp.specifications || (comp as any).sunlight || 'Standard'}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">
                          {comp.spacingOrQuantity || (comp as any).spacing}
                        </td>
                        <td className="py-3 px-3 text-stone-600 dark:text-stone-400 max-w-xs truncate">{comp.notes}</td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => handleDeleteComponent(comp.id)}
                            className="text-stone-500 hover:text-rose-700 dark:hover:text-rose-400 p-1"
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

          {/* Visual Budget Breakdown Chart */}
          {trackCosts && (
            <BudgetBreakdownChart
              materials={project.materials}
              theme={theme}
              currencyCode={effectiveDisplayCurrency}
              baseCurrency={budgetSummary.config.baseCurrency}
              exchangeRate={effectiveDisplayRate}
              locale={effectiveDisplayLocale}
              regionLabel={activeRegionLabel}
              isAutoCurrency={isAutoRegionCurrency}
              targetCurrencyCode={desiredDisplayCurrency}
              isLoadingRates={isLoadingRates}
              onOpenSettings={onOpenSettingsModal}
              selectedCategory={materialCategoryFilter}
              onSelectCategory={setMaterialCategoryFilter}
              onAddMaterial={() => setShowAddMaterialModal(true)}
            />
          )}

          {/* Materials & Budget Table */}
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>Bill of Materials &amp; Hardware ({filteredMaterials.length}{filteredMaterials.length !== project.materials.length ? ` of ${project.materials.length}` : ''})</span>
                </h2>
                {trackCosts ? (
                  <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums">
                    Total Budget: {formatMoney(totalCost * effectiveDisplayRate, effectiveDisplayCurrency, { whole: true, locale: effectiveDisplayLocale })} • Acquired: {formatMoney(purchasedCost * effectiveDisplayRate, effectiveDisplayCurrency, { whole: true, locale: effectiveDisplayLocale })}
                  </p>
                ) : (
                  <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>{purchasedMaterialCount} of {totalMaterialCount} items acquired</span>
                    <button
                      type="button"
                      onClick={() => setShowEditProjectModal(true)}
                      className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Cost tracking off · Enable in Edit Details
                    </button>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setShowAddMaterialModal(true)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Material</span>
                </button>
              </div>
            </div>

            {/* Summary Progress Bar & Quick Stats */}
            <div className="p-4 rounded-xl bg-paper-100/80 dark:bg-stone-900/70 border border-paper-300 dark:border-stone-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>Acquisition Progress</span>
                  <span className="font-normal text-stone-600 dark:text-stone-400 font-mono">
                    ({purchasedMaterialCount} of {totalMaterialCount} items acquired)
                  </span>
                </span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {percentPurchasedCount}% items{trackCosts ? ` · ${percentPurchasedCost}% cost` : ''}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-paper-200 dark:bg-stone-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-500 rounded-full"
                  style={{ width: `${percentPurchasedCount}%` }}
                />
              </div>
              {trackCosts && (
                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-stone-600 dark:text-stone-400 tabular-nums pt-0.5">
                  <span>Pending spend: {formatMoney((totalCost - purchasedCost) * effectiveDisplayRate, effectiveDisplayCurrency, { whole: true, locale: effectiveDisplayLocale })}</span>
                  <div className="flex items-center gap-3 flex-wrap">
                    <span>Total estimate: {formatMoney(totalCost * effectiveDisplayRate, effectiveDisplayCurrency, { whole: true, locale: effectiveDisplayLocale })}</span>
                    {unloggedPurchasedMaterials.length > 0 && (
                      <button
                        type="button"
                        onClick={handleLogAllUnloggedPurchased}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                      >
                        <DollarSign className="w-3 h-3" />
                        <span>Log {unloggedPurchasedMaterials.length} Purchased</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Filtering & Search Toolbar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              {/* Search input */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-stone-400" />
                <input
                  type="text"
                  placeholder="Search materials…"
                  value={materialSearchQuery}
                  onChange={(e) => setMaterialSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Status Filter */}
              <select
                aria-label="Filter by purchase status"
                value={materialStatusFilter}
                onChange={(e) => setMaterialStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">All Statuses ({totalMaterialCount})</option>
                <option value="purchased">Acquired / Purchased ({purchasedMaterialCount})</option>
                <option value="unpurchased">Pending / Unpurchased ({totalMaterialCount - purchasedMaterialCount})</option>
              </select>

              {/* Supplier Filter */}
              <select
                aria-label="Filter by supplier"
                value={materialSupplierFilter}
                onChange={(e) => setMaterialSupplierFilter(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">All Suppliers / Stores</option>
                {materialSuppliers.map((sup) => (
                  <option key={sup} value={sup}>{sup}</option>
                ))}
              </select>

              {/* Category Filter */}
              <select
                aria-label="Filter by category"
                value={materialCategoryFilter}
                onChange={(e) => setMaterialCategoryFilter(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">All Categories</option>
                {materialCategories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs divide-y divide-paper-200 dark:divide-stone-800">
                <thead className="bg-paper-200/60 dark:bg-stone-900/60 text-stone-600 dark:text-stone-400 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Acquired</th>
                    <th className="py-2.5 px-3">Item Description</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Quantity</th>
                    {trackCosts && <th className="py-2.5 px-3">Est. Cost</th>}
                    <th className="py-2.5 px-3">Supplier / Store</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-200 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
                  {filteredMaterials.map((mat) => (
                    <tr key={mat.id} className="hover:bg-paper-100/90 dark:hover:bg-stone-800/40 transition-colors">
                      <td className="py-3 px-3">
                        <button
                          onClick={() => handleToggleMaterial(mat.id)}
                          className={`p-1 rounded-md transition-colors ${
                            mat.purchased ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-300'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="py-3 px-3 font-semibold text-stone-900 dark:text-stone-100">{mat.item}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700">
                          {mat.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono">{mat.quantity}</td>
                      {trackCosts && (
                        <td className="py-3 px-3 font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          {formatMoney((mat.estimatedCost || 0) * effectiveDisplayRate, effectiveDisplayCurrency, { locale: effectiveDisplayLocale })}
                        </td>
                      )}
                      <td className="py-3 px-3 text-stone-600 dark:text-stone-400">{mat.supplierOrSource || 'Local Supply'}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {trackCosts && (
                            loggedMaterialIds.has(mat.id) ? (
                              <span
                                title="Already logged in Budget & Expenses"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60"
                              >
                                <Check className="w-3 h-3" />
                                <span>Logged</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleLogMaterialAsExpense(mat)}
                                title="Convert this material into an actual expense and mark purchased"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-paper-100 hover:bg-emerald-50 dark:bg-stone-800 dark:hover:bg-emerald-950/50 text-stone-700 hover:text-emerald-800 dark:text-stone-300 dark:hover:text-emerald-300 border border-paper-300 dark:border-stone-700 transition-colors"
                              >
                                <DollarSign className="w-3 h-3" />
                                <span>Log Expense</span>
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteMaterial(mat.id)}
                            aria-label={`Delete ${mat.item}`}
                            className="text-stone-500 hover:text-rose-700 dark:hover:text-rose-400 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredMaterials.length === 0 && (
                    <tr>
                      <td colSpan={trackCosts ? 7 : 6} className="py-6 text-center text-xs text-stone-600 dark:text-stone-400">
                        {project.materials.length === 0
                          ? 'No materials added yet.'
                          : `No materials in "${materialCategoryFilter}".`}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: IDEAS & WEB IMAGES STUDIO */}
      {activeTab === 'ideas' && (
        <IdeasAndImagesPanel
          key={project.id}
          project={project}
          ollamaConfig={ollamaConfig}
          onUpdateIdeas={(updatedIdeas) => {
            onUpdateProject({
              ...project,
              ideas: updatedIdeas,
              updatedAt: new Date().toISOString(),
            });
          }}
          onRefineWithIdea={onOpenRefineWithIdea}
          onNotify={notify}
        />
      )}

      {/* TAB: WEB RESEARCH & SKILL.MD LIBRARY */}
      {activeTab === 'research' && (
        <ResearchLibraryPanel
          key={project.id}
          project={project}
          ollamaConfig={ollamaConfig}
          onUpdateResearchDocs={(updatedDocs) => {
            onUpdateProject({
              ...project,
              researchDocs: updatedDocs,
              updatedAt: new Date().toISOString(),
            });
          }}
          onAddCitation={(citation) => {
            onUpdateProject({
              ...project,
              citations: [...(project.citations || []), citation],
              updatedAt: new Date().toISOString(),
            });
          }}
          onOpenSettings={onOpenSettingsModal}
          onNotify={notify}
        />
      )}

      {/* TAB: DEDICATED BUDGET & EXPENSE TRACKING */}
      {trackCosts && activeTab === 'budget' && (
        <BudgetExpenseTracker
          key={project.id}
          project={project}
          theme={theme}
          resolvedRegion={resolvedRegion}
          exchangeRates={exchangeRates}
          isLoadingRates={isLoadingRates}
          ratesError={ratesError}
          onRefreshRates={() => void loadExchangeRates(budgetConfig.baseCurrency, true)}
          onUpdateBudgetConfig={handleUpdateBudgetConfig}
          onSaveExpense={handleSaveExpense}
          onDeleteExpense={handleDeleteExpense}
          onToggleMaterialPurchased={handleToggleMaterial}
          onUpdateMaterialEstimate={handleUpdateMaterialEstimate}
          onChangeBaseCurrency={handleChangeBaseCurrency}
          onOpenAddMaterial={() => setShowAddMaterialModal(true)}
          onOpenSettings={onOpenSettingsModal}
        />
      )}

      {/* TAB: WORK IN PROGRESS PHOTOS */}
      {activeTab === 'photos' && (
        <WorkPhotosGallery
          key={project.id}
          project={project}
          theme={theme}
          onUpdateWorkPhotos={(updatedPhotos) => {
            onUpdateProject({
              ...project,
              workPhotos: updatedPhotos,
            });
          }}
        />
      )}

      {/* TAB: VISUAL PROJECT LAYOUT PLANNER */}
      {activeTab === 'layout' && (
        <ProjectLayoutPlanner
          key={project.id}
          project={project}
          theme={theme}
          onChangeLayout={handleUpdateLayout}
          onAddComponentClick={() => setShowAddComponentModal(true)}
        />
      )}

      {/* TAB: INTERACTIVE GANTT CHART */}
      {activeTab === 'gantt' && (
        <ProjectGanttChart
          key={project.id}
          project={project}
          theme={theme}
          weatherForecast={weatherForecast}
          onChangeTimeline={handleUpdateTimeline}
        />
      )}

      {/* TAB 3: SEASONAL SCHEDULE & WEATHER CHECKPOINTS */}
      {activeTab === 'schedule' && (
        <div className="space-y-6">
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Seasonal Schedule & Weather-Dependent Windows ({project.hemisphere} Hemisphere)
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Calibrated for {project.location || 'your region'} ({project.timezone}). Incorporates frost dates, thermal curing limits, and solar angle variance.
                </p>
              </div>

              <div className="flex items-center gap-3 flex-wrap text-[11px] bg-paper-100 dark:bg-stone-900/80 px-3 py-1.5 rounded-lg border border-paper-300 dark:border-stone-800">
                <span className="flex items-center gap-1 text-sky-700 dark:text-sky-400">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 dark:bg-sky-500"></span> Primary Phase / Sowing
                </span>
                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-500"></span> Core Build / Direct
                </span>
                <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500"></span> Peak Operations / Harvest
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border border-paper-300 dark:border-stone-800 rounded-xl overflow-hidden">
                <thead className="bg-paper-200/70 dark:bg-stone-900 text-stone-700 dark:text-stone-300 font-semibold text-center">
                  <tr>
                    <th className="text-left py-3 px-4 min-w-[180px] bg-paper-100 dark:bg-stone-850">Component / Element</th>
                    {months.map((m, mIdx) => (
                      <th key={mIdx} className="py-3 px-2 border-l border-paper-300 dark:border-stone-800 min-w-[50px]">
                        {m}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-200 dark:divide-stone-800">
                  {componentsList.map((comp) => {
                    const primaryStr = (comp.primaryWindowOrPhase || (comp as any).indoorSowWindow || '').toLowerCase();
                    const secStr = (comp.secondaryWindowOrPhase || (comp as any).directSowWindow || '').toLowerCase();
                    const maintStr = (comp.maintenanceWindow || (comp as any).harvestOrBloomWindow || '').toLowerCase();

                    return (
                      <tr key={comp.id} className="hover:bg-paper-100/80 dark:hover:bg-stone-800/40">
                        <td className="py-3 px-4 font-semibold text-stone-900 dark:text-stone-200 bg-paper-100/70 dark:bg-stone-850/60">
                          <div>{comp.name}</div>
                          <div className="text-[10px] text-stone-600 dark:text-stone-400 font-normal">
                            {comp.primaryWindowOrPhase || 'Phase 1'}
                          </div>
                        </td>
                        {months.map((month, mIdx) => {
                          const mLower = month.toLowerCase();
                          const isPrimary = primaryStr.includes(mLower);
                          const isSec = secStr.includes(mLower);
                          const isMaint = maintStr.includes(mLower);

                          return (
                            <td key={mIdx} className="py-2 px-1 text-center border-l border-paper-200 dark:border-stone-800/80">
                              {isPrimary && (
                                <div className="h-5 rounded bg-sky-600/90 dark:bg-sky-500/80 text-white font-mono text-[9px] flex items-center justify-center mb-0.5">
                                  ●
                                </div>
                              )}
                              {isSec && (
                                <div className="h-5 rounded bg-emerald-600/90 dark:bg-emerald-500/80 text-white font-mono text-[9px] flex items-center justify-center mb-0.5">
                                  ▲
                                </div>
                              )}
                              {isMaint && (
                                <div className="h-5 rounded bg-amber-400 dark:bg-amber-500/80 text-stone-950 dark:text-stone-900 font-bold text-[9px] flex items-center justify-center">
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
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Maintenance Tasks &amp; Operational Reminders
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Drag tasks across status columns or review seasonal inspection protocols for {project.location || 'your site'}.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800"
                role="tablist"
                aria-label="Maintenance task layout"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={maintenanceView === 'kanban'}
                  onClick={() => setMaintenanceView('kanban')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    maintenanceView === 'kanban'
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  <Columns3 className="w-3.5 h-3.5" />
                  Kanban Board
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={maintenanceView === 'seasonal'}
                  onClick={() => setMaintenanceView('seasonal')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    maintenanceView === 'seasonal'
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Seasonal Grid
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleOpenAddTask('todo')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Task
              </button>
            </div>
          </div>

          {maintenanceView === 'kanban' ? (
            <MaintenanceKanbanBoard
              tasks={project.maintenanceTasks}
              onMoveTask={handleMoveTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onAddTaskInStatus={handleOpenAddTask}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {['Spring', 'Summer', 'Autumn', 'Winter'].map((season) => {
                const seasonTasks = project.maintenanceTasks.filter(t => t.season === season || t.season === 'Year-round');
                const seasonDone = seasonTasks.filter(t => getTaskStatus(t) === 'completed').length;
                const seasonPct = seasonTasks.length > 0 ? Math.round((seasonDone / seasonTasks.length) * 100) : 0;

                return (
                  <div key={season} className="bg-paper-200/55 dark:bg-stone-950/60 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm dark:shadow-md flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${
                            season === 'Spring' ? 'bg-emerald-500 dark:bg-emerald-400' :
                            season === 'Summer' ? 'bg-amber-500 dark:bg-amber-400' :
                            season === 'Autumn' ? 'bg-orange-500 dark:bg-orange-400' : 'bg-cyan-600 dark:bg-cyan-400'
                          }`} />
                          {season} Protocol
                        </h3>
                        <span className="text-[11px] text-stone-600 dark:text-stone-400 font-mono tabular-nums">
                          {seasonDone}/{seasonTasks.length} Done ({seasonPct}%)
                        </span>
                      </div>

                      <div className="w-full bg-paper-300/80 dark:bg-stone-800 h-1.5 rounded-full overflow-hidden mb-4">
                        <div
                          className="bg-emerald-600 dark:bg-emerald-500 h-full transition-all duration-300"
                          style={{ width: `${seasonPct}%` }}
                        />
                      </div>

                      <div className="space-y-2.5">
                        {seasonTasks.map((task) => {
                          const taskStatus = getTaskStatus(task);
                          const isCompleted = taskStatus === 'completed';
                          const isInProgress = taskStatus === 'in_progress';

                          return (
                            <div
                              key={task.id}
                              className={`p-3 rounded-xl border transition-all ${
                                isCompleted
                                  ? 'bg-paper-50/70 dark:bg-stone-900/40 border-paper-300/70 dark:border-stone-800/60 opacity-70 dark:opacity-60'
                                  : isInProgress
                                    ? 'bg-white dark:bg-stone-900 border-amber-400 dark:border-amber-500/40 hover:border-amber-500 dark:hover:border-amber-400/60'
                                    : 'bg-white dark:bg-stone-900 border-paper-300 dark:border-stone-700/70 hover:border-emerald-500/60 dark:hover:border-emerald-500/40'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleTask(task.id)}
                                    className={`mt-0.5 p-0.5 rounded transition-colors ${
                                      isCompleted ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-300'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className={`text-xs font-semibold ${isCompleted ? 'line-through text-stone-500 dark:text-stone-400' : 'text-stone-900 dark:text-stone-200'}`}>
                                        {task.title}
                                      </span>
                                      {isInProgress && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/70">
                                          In Progress
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 leading-relaxed">
                                      {task.instructions}
                                    </p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="text-stone-500 hover:text-rose-700 dark:hover:text-rose-400 p-1"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="mt-2 flex items-center gap-2 text-[10px]">
                                <span className="text-stone-600 dark:text-stone-400 font-mono">{task.frequency}</span>
                                {task.targetMonth && (
                                  <span className="text-sky-700 dark:text-sky-400 font-medium">• {task.targetMonth}</span>
                                )}
                                <span className={`ml-auto font-medium ${
                                  task.priority === 'High' ? 'text-rose-700 dark:text-rose-400' :
                                  task.priority === 'Medium' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-600 dark:text-stone-400'
                                }`}>
                                  {task.priority} Priority
                                </span>
                              </div>
                            </div>
                          );
                        })}

                        {seasonTasks.length === 0 && (
                          <div className="text-center py-6 text-stone-600 dark:text-stone-500 text-xs italic">
                            No tasks scheduled for {season}.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: STEP-BY-STEP IMPLEMENTATION GUIDE */}
      {activeTab === 'guide' && (
        <div className="space-y-6">
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2 mb-4">
              <Wrench className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Phased Execution & Assembly Guide
            </h2>
            <div className="space-y-3">
              {project.constructionGuide.map((step, idx) => (
                <div key={idx} className="flex items-start gap-3 p-3.5 bg-white dark:bg-stone-800/70 border border-paper-300 dark:border-stone-750 rounded-xl">
                  <div className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                    {idx + 1}
                  </div>
                  <div className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
                    {step}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/50 rounded-2xl p-6 shadow-sm dark:shadow-md">
            <h2 className="text-base font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              Technical Warnings & Pitfalls to Avoid
            </h2>
            <div className="space-y-2.5">
              {project.tipsAndPitfalls.map((tip, idx) => (
                <div key={idx} className="flex items-start gap-2.5 text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
                  <span className="text-amber-700 dark:text-amber-400 font-bold">•</span>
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
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Database className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  Live SQLite Database Engine (WASM + Rusqlite)
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Full relational SQLite storage running in-memory and synced to local binary file & Google Drive.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportSQLiteFile}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-lg text-xs font-medium transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  Export .sqlite
                </button>
                <label className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-lg text-xs font-medium cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                  <span>Import .sqlite</span>
                  <input type="file" accept=".sqlite,.db" onChange={handleImportSQLiteFile} className="hidden" />
                </label>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400 flex-wrap gap-1">
                <span>SQL Query Editor</span>
                <span className="font-mono text-[11px]">Tables: projects, components, materials, maintenance_tasks, citations</span>
              </div>
              <textarea
                rows={3}
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                className="w-full font-mono text-xs p-3 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl text-amber-900 dark:text-amber-300 focus:outline-none focus:border-amber-500 shadow-inner"
              />
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => setSqlQuery(`SELECT * FROM projects WHERE id = '${project.id}';`)}
                    className="text-[11px] text-stone-700 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200 bg-paper-200/80 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-transparent px-2 py-1 rounded transition-colors"
                  >
                    Select Project
                  </button>
                  <button
                    onClick={() => setSqlQuery(`SELECT name, type, specifications FROM components WHERE project_id = '${project.id}';`)}
                    className="text-[11px] text-stone-700 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200 bg-paper-200/80 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-transparent px-2 py-1 rounded transition-colors"
                  >
                    Select Components
                  </button>
                  <button
                    onClick={() => setSqlQuery(`SELECT item, category, estimated_cost, purchased FROM materials WHERE project_id = '${project.id}';`)}
                    className="text-[11px] text-stone-700 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200 bg-paper-200/80 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 border border-paper-300 dark:border-transparent px-2 py-1 rounded transition-colors"
                  >
                    Select Materials
                  </button>
                </div>

                <button
                  onClick={handleRunSQL}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-500 hover:bg-amber-400 dark:bg-amber-600 dark:hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Execute Query
                </button>
              </div>
            </div>

            {sqlError && (
              <div className="mt-4 p-3 bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs rounded-xl">
                {sqlError}
              </div>
            )}

            {sqlResults && sqlResults.length > 0 && (
              <div className="mt-5 space-y-3">
                <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Query Results ({sqlResults[0].values.length} rows):
                </div>
                <div className="overflow-x-auto border border-paper-300 dark:border-stone-800 rounded-xl bg-white dark:bg-stone-900">
                  <table className="w-full text-left text-xs divide-y divide-paper-200 dark:divide-stone-800 font-mono">
                    <thead className="bg-paper-200/70 dark:bg-stone-950 text-stone-600 dark:text-stone-400 text-[11px]">
                      <tr>
                        {sqlResults[0].columns.map((col, idx) => (
                          <th key={idx} className="py-2 px-3">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-200 dark:divide-stone-800 text-stone-800 dark:text-stone-300">
                      {sqlResults[0].values.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-paper-100/80 dark:hover:bg-stone-800/40">
                          {row.map((val, cIdx) => (
                            <td key={cIdx} className="py-2 px-3 truncate max-w-xs">
                              {val !== null ? String(val) : <span className="text-stone-500 dark:text-stone-600">NULL</span>}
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
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Model Context Protocol (MCP) Server
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Standard JSON-RPC 2.0 & SSE transport endpoint running at <code className="text-emerald-700 dark:text-emerald-400 font-mono">/api/mcp</code>
                </p>
              </div>

              <button
                onClick={handleCopyConfig}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-lg text-xs font-medium transition-colors"
              >
                {copiedConfig ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedConfig ? 'Copied' : 'Copy Claude Desktop Config'}</span>
              </button>
            </div>

            <div className="bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-stone-900 dark:text-stone-200 flex items-center gap-2">
                <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Interactive MCP Tool Execution Playground
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Tool Method</label>
                  <select
                    value={mcpSelectedTool}
                    onChange={(e) => setMcpSelectedTool(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="search_multi_engine">search_multi_engine</option>
                    <option value="search_weather_forecast">search_weather_forecast</option>
                    <option value="rig_provider_agent">rig_provider_agent</option>
                    <option value="generate_seasonal_schedule">generate_seasonal_schedule</option>
                    <option value="sync_sqlite_db">sync_sqlite_db</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Query Argument</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={mcpQueryInput}
                      onChange={(e) => setMcpQueryInput(e.target.value)}
                      placeholder="Enter query argument..."
                      className="flex-1 px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-200 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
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
                  <div className="text-[11px] text-stone-600 dark:text-stone-400 mb-1 font-mono">JSON-RPC 2.0 Response Result:</div>
                  <pre className="p-3 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-emerald-900 dark:text-emerald-400 overflow-x-auto max-h-48 border border-paper-300 dark:border-stone-800">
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
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  Rig.rs AI Provider Framework Integration
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Built with <a href="https://rig.rs/" target="_blank" rel="noopener noreferrer" className="text-amber-700 dark:text-amber-400 underline">rig.rs</a> (crate: <code className="text-amber-800 dark:text-amber-300">rig-core = "0.47"</code>) for unified LLM provider switching in Rust.
                </p>
              </div>

              <button
                onClick={onOpenRigModal}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 dark:bg-amber-600 dark:hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs transition-colors"
              >
                Open Rig Hub
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
                <span className="font-bold text-amber-800 dark:text-amber-300 block">Rig Provider Client in Rust</span>
                <p className="text-stone-600 dark:text-stone-400 text-[11px]">
                  Reads <code className="text-stone-800 dark:text-stone-300 font-mono">GEMINI_API_KEY</code> from the environment and instantiates completion models with type-safe tool execution.
                </p>
                <pre className="p-2.5 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-stone-800 dark:text-amber-300 border border-paper-300 dark:border-stone-800 overflow-x-auto">
{`let client = Gemini::from_env()?;
let model = client.completion("gemini-2.5-flash");
let agent = AgentBuilder::new(model)
    .preamble("Technical architect")
    .build();`}
                </pre>
              </div>

              <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
                <span className="font-bold text-emerald-800 dark:text-emerald-300 block">Multi-Provider Switching</span>
                <p className="text-stone-600 dark:text-stone-400 text-[11px]">
                  Easily swap between Gemini, OpenAI, Anthropic, or local offline Ollama models without modifying prompt templates.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::gemini</span>
                  <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::anthropic</span>
                  <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::openai</span>
                  <span className="px-2 py-1 rounded bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-300 text-[10px] font-mono border border-paper-300 dark:border-stone-700">rig::providers::ollama</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: TAURI & RUST HUB */}
      {activeTab === 'tauri' && (
        <div className="space-y-6">
          <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md space-y-5">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
                  Cross-Platform Tauri & Rust Native Backend
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800 font-mono">
                  Windows • macOS • Linux
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
                PlanTerra includes a complete, high-performance Rust backend in <code className="text-cyan-800 dark:text-cyan-300 font-mono">src-tauri/</code> with native rusqlite persistence and native MCP server capabilities.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
                <h3 className="font-bold text-xs text-cyan-800 dark:text-cyan-300">Run Desktop App with Tauri</h3>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Prerequisites: Rust toolchain (<code className="text-stone-900 dark:text-stone-200 font-mono">curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh</code>)
                </p>
                <pre className="p-3 bg-paper-200/80 dark:bg-black/60 rounded-lg text-xs font-mono text-stone-800 dark:text-cyan-400 border border-paper-300 dark:border-stone-800 overflow-x-auto">
                  # Run in desktop dev mode{"\n"}
                  cargo tauri dev{"\n\n"}
                  # Build native installer (.msi, .dmg, .AppImage){"\n"}
                  cargo tauri build
                </pre>
              </div>

              <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-xl space-y-2">
                <h3 className="font-bold text-xs text-amber-800 dark:text-amber-300">Native Rust Backend Architecture</h3>
                <ul className="text-[11px] text-stone-700 dark:text-stone-400 space-y-1.5 list-disc list-inside">
                  <li><code className="text-stone-900 dark:text-stone-200">src-tauri/Cargo.toml</code>: Tauri 2.0, Rig-core 0.47, Rusqlite 0.31</li>
                  <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/rig_agent.rs</code>: Rig.rs Gemini & multi-provider agent</li>
                  <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/main.rs</code>: Native command handlers & state</li>
                  <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/mcp_server.rs</code>: Native Rust MCP JSON-RPC 2.0</li>
                  <li><code className="text-stone-900 dark:text-stone-200">src-tauri/src/db.rs</code>: Rusqlite tables & relational queries</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD COMPONENT */}
      {showAddComponentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm">Add Custom Component / Element</h3>
            <form onSubmit={handleAddComponent} className="space-y-3">
              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Component Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 400W Monocrystalline PV Panel or 2x8 Timber"
                  value={newComponent.name}
                  onChange={(e) => setNewComponent({ ...newComponent, name: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Classification Type</label>
                  <select
                    value={newComponent.type}
                    onChange={(e) => setNewComponent({ ...newComponent, type: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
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
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Specifications</label>
                  <input
                    type="text"
                    placeholder="e.g. 48V, Kiln-dried, Full Sun"
                    value={newComponent.specifications}
                    onChange={(e) => setNewComponent({ ...newComponent, specifications: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Phase / Timing Window</label>
                  <input
                    type="text"
                    placeholder="e.g. Phase 1 - Framing or Apr - May"
                    value={newComponent.primaryWindowOrPhase}
                    onChange={(e) => setNewComponent({ ...newComponent, primaryWindowOrPhase: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Spacing / Quantity</label>
                  <input
                    type="text"
                    placeholder="e.g. 16 in O.C. or 4 units"
                    value={newComponent.spacingOrQuantity}
                    onChange={(e) => setNewComponent({ ...newComponent, spacingOrQuantity: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Technical Notes</label>
                <textarea
                  rows={2}
                  placeholder="Tolerances, electrical circuit notes, companion species..."
                  value={newComponent.notes}
                  onChange={(e) => setNewComponent({ ...newComponent, notes: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddComponentModal(false)}
                  className="px-3 py-1.5 text-xs text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm">Add Material / Supply</h3>
            <form onSubmit={handleAddMaterial} className="space-y-3">
              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Item Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 50A Circuit Breaker or 3-inch Deck Screws"
                  value={newMaterial.item}
                  onChange={(e) => setNewMaterial({ ...newMaterial, item: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Category</label>
                  <select
                    value={newMaterial.category}
                    onChange={(e) => setNewMaterial({ ...newMaterial, category: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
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
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Quantity</label>
                  <input
                    type="text"
                    placeholder="e.g. 2 boxes or 100 ft"
                    value={newMaterial.quantity}
                    onChange={(e) => setNewMaterial({ ...newMaterial, quantity: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className={trackCosts ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 gap-2'}>
                {trackCosts && (
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                      Estimated Cost ({budgetConfig.baseCurrency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={newMaterial.estimatedCost}
                      onChange={(e) => setNewMaterial({ ...newMaterial, estimatedCost: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Supplier / Store</label>
                  <input
                    type="text"
                    placeholder="e.g. Electrical Wholesaler"
                    value={newMaterial.supplierOrSource}
                    onChange={(e) => setNewMaterial({ ...newMaterial, supplierOrSource: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddMaterialModal(false)}
                  className="px-3 py-1.5 text-xs text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm">Add Operational / Maintenance Task</h3>
            <form onSubmit={handleAddTask} className="space-y-3">
              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Check solar array battery electrolyte / clean panels"
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Season</label>
                  <select
                    value={newTask.season}
                    onChange={(e) => setNewTask({ ...newTask, season: e.target.value as any })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Spring">Spring</option>
                    <option value="Summer">Summer</option>
                    <option value="Autumn">Autumn</option>
                    <option value="Winter">Winter</option>
                    <option value="Year-round">Year-round</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Frequency</label>
                  <select
                    value={newTask.frequency}
                    onChange={(e) => setNewTask({ ...newTask, frequency: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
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
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Priority</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({ ...newTask, priority: e.target.value as any })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Status</label>
                  <select
                    value={newTask.status || 'todo'}
                    onChange={(e) => setNewTask({ ...newTask, status: e.target.value as TaskStatus })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Target Month</label>
                  <input
                    type="text"
                    placeholder="e.g. April"
                    value={newTask.targetMonth || ''}
                    onChange={(e) => setNewTask({ ...newTask, targetMonth: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Instructions / Specific Steps</label>
                <textarea
                  rows={2}
                  placeholder="Clear dust, verify terminal torque values, test ground fault circuit..."
                  value={newTask.instructions}
                  onChange={(e) => setNewTask({ ...newTask, instructions: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddTaskModal(false)}
                  className="px-3 py-1.5 text-xs text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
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

      {/* TAB: RISKS & LINKED MILESTONES */}
      {activeTab === 'risks' && (
        <RisksMilestonesPanel
          project={project}
          onUpdateProject={onUpdateProject}
          onNotify={notify}
          onConfirm={confirmAction}
          onOpenGanttTab={() => setActiveTab('gantt')}
        />
      )}

      {/* EDIT PROJECT DETAILS MODAL */}
      {showEditProjectModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/50 dark:bg-black/75 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowEditProjectModal(false);
          }}
        >
          <form
            onSubmit={handleSaveProjectDetails}
            className="w-full max-w-2xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl overflow-hidden text-stone-900 dark:text-stone-100 my-6"
          >
            <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/60">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-sm font-bold">Edit Project Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEditProjectModal(false)}
                className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-200 rounded-lg hover:bg-paper-200 dark:hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-3.5 max-h-[70vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Project Name *</label>
                  <input
                    type="text"
                    required
                    value={editProjectForm.name}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Category / Domain</label>
                  <input
                    type="text"
                    value={editProjectForm.category}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={editProjectForm.description}
                  onChange={(e) => setEditProjectForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Location</label>
                  <input
                    type="text"
                    value={editProjectForm.location}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, location: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Timezone</label>
                  <input
                    type="text"
                    value={editProjectForm.timezone}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, timezone: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Hemisphere</label>
                  <select
                    value={editProjectForm.hemisphere}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, hemisphere: e.target.value as 'Northern' | 'Southern' }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  >
                    <option value="Northern">Northern</option>
                    <option value="Southern">Southern</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Dimensions / Scale</label>
                  <input
                    type="text"
                    value={editProjectForm.dimensions}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, dimensions: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Climate / Hardiness Zone</label>
                  <input
                    type="text"
                    value={editProjectForm.hardinessZoneOrClimate}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, hardinessZoneOrClimate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Environment / Conditions</label>
                  <input
                    type="text"
                    value={editProjectForm.environmentConditions}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, environmentConditions: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Primary Medium</label>
                  <input
                    type="text"
                    value={editProjectForm.primaryMedium}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, primaryMedium: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-stone-700 dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={editProjectForm.isSeasonal}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, isSeasonal: e.target.checked }))}
                    className="rounded border-stone-400 accent-emerald-600"
                  />
                  <span>Project has seasonal weather dependencies</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-stone-700 dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={editProjectForm.budgetEnabled}
                    onChange={(e) => setEditProjectForm((p) => ({ ...p, budgetEnabled: e.target.checked }))}
                    className="rounded border-stone-400 accent-emerald-600"
                  />
                  <span>Include budget &amp; cost tracking (hiding preserves saved numbers if turned back on)</span>
                </label>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Executive Blueprint Summary</label>
                <textarea
                  rows={4}
                  value={editProjectForm.summary}
                  onChange={(e) => setEditProjectForm((p) => ({ ...p, summary: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 resize-y leading-relaxed"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-paper-300 dark:border-stone-800 bg-paper-100/70 dark:bg-stone-850/50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEditProjectModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-300 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/70 dark:hover:bg-stone-750"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-colors"
              >
                Save Project Details
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
