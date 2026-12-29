import React, { useEffect, useState } from 'react';
import {
  Project,
  ProjectComponent,
  MaterialItem,
  MaintenanceTask,
  ProjectRisk,
  ResearchGuide,
  isBudgetEnabled,
} from '../types/project';
import { refineProjectWithAI, ProjectRefinementResult, SkillContextExcerpt } from '../services/geminiService';
import { OllamaConfig } from '../services/ollamaService';
import {
  X,
  Sparkles,
  Loader2,
  Check,
  AlertCircle,
  Wrench,
  Package,
  CheckSquare,
  ShieldAlert,
  ListChecks,
  Lightbulb,
  BookOpen,
} from 'lucide-react';

interface AIRefineModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  onApplyRefinement: (updates: {
    newGuideSteps: string[];
    newTips: string[];
    newComponents: ProjectComponent[];
    newMaterials: MaterialItem[];
    newTasks: MaintenanceTask[];
    newRisks: ProjectRisk[];
  }) => void;
  ollamaConfig?: OllamaConfig;
  onUpdateOllamaConfig?: (next: OllamaConfig) => void;
  onOpenOllamaSettings?: () => void;
  initialInstruction?: string;
  globalSkills?: ResearchGuide[];
  initialSkillIds?: string[];
}

const REFINE_PRESETS = [
  { id: 'balanced', label: 'Expand Full Plan', prompt: 'Identify gaps across steps, components, materials, seasonal maintenance tasks, and risks to make this plan build-ready.' },
  { id: 'materials', label: 'BOM & Hardware', prompt: 'Suggest missing fasteners, consumables, safety gear, and tools needed to execute this project without extra hardware runs.' },
  { id: 'risks', label: 'Risks & Safety', prompt: 'Identify top safety, weather, code-compliance, and supply-chain risks with practical mitigations.' },
  { id: 'maintenance', label: 'Seasonal Care', prompt: 'Add realistic seasonal startup, mid-season check, and winterization/inspection tasks adapted to the hemisphere.' },
  { id: 'steps', label: 'Detailed Steps', prompt: 'Add specific follow-up commissioning, quality verification, and finishing steps.' },
];

export const AIRefineModal: React.FC<AIRefineModalProps> = ({
  isOpen,
  onClose,
  project,
  onApplyRefinement,
  ollamaConfig,
  onUpdateOllamaConfig,
  onOpenOllamaSettings,
  initialInstruction,
  globalSkills = [],
  initialSkillIds,
}) => {
  const [selectedPreset, setSelectedPreset] = useState('balanced');
  const [prompt, setPrompt] = useState(REFINE_PRESETS[0].prompt);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [isRefining, setIsRefining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectRefinementResult | null>(null);

  // Selection toggles for proposed items
  const [pickGuide, setPickGuide] = useState<Record<number, boolean>>({});
  const [pickTips, setPickTips] = useState<Record<number, boolean>>({});
  const [pickComponents, setPickComponents] = useState<Record<number, boolean>>({});
  const [pickMaterials, setPickMaterials] = useState<Record<number, boolean>>({});
  const [pickTasks, setPickTasks] = useState<Record<number, boolean>>({});
  const [pickRisks, setPickRisks] = useState<Record<number, boolean>>({});

  const availableSkills = React.useMemo(() => {
    const map = new Map<string, { doc: ResearchGuide; scope: 'project' | 'global' }>();
    for (const d of project.researchDocs || []) {
      map.set(d.id, { doc: d, scope: 'project' });
    }
    for (const g of globalSkills) {
      if (!map.has(g.id)) {
        map.set(g.id, { doc: g, scope: 'global' });
      }
    }
    return Array.from(map.values());
  }, [project.researchDocs, globalSkills]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setResult(null);
    setSelectedSkillIds(initialSkillIds ? [...initialSkillIds] : []);
    if (initialInstruction && initialInstruction.trim()) {
      setSelectedPreset('custom');
      setPrompt(initialInstruction.trim());
    } else {
      setSelectedPreset('balanced');
      setPrompt(REFINE_PRESETS[0].prompt);
    }
  }, [isOpen, project.id, initialInstruction, initialSkillIds]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRefining) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isRefining, onClose]);

  if (!isOpen) return null;

  const trackCosts = isBudgetEnabled(project);

  const initChecks = (len: number) => Object.fromEntries(Array.from({ length: len }, (_, i) => [i, true]));

  const handleRunRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setIsRefining(true);
    setError(null);
    setResult(null);
    try {
      const skillContext: SkillContextExcerpt[] = availableSkills
        .filter((entry) => selectedSkillIds.includes(entry.doc.id))
        .slice(0, 5)
        .map((entry) => ({
          title: entry.doc.title,
          overview: entry.doc.overview || '',
          howToSteps: entry.doc.howToSteps || [],
          ambiguousNotes: entry.doc.ambiguousNotes || [],
        }));
      const data = await refineProjectWithAI(
        {
          project,
          focus: selectedPreset,
          instruction: prompt.trim(),
          ...(skillContext.length > 0 ? { skillContext } : {}),
        },
        ollamaConfig,
      );
      setResult(data);
      setPickGuide(initChecks(data.constructionGuide.length));
      setPickTips(initChecks(data.tipsAndPitfalls.length));
      setPickComponents(initChecks(data.components.length));
      setPickMaterials(initChecks(data.materials.length));
      setPickTasks(initChecks(data.maintenanceTasks.length));
      setPickRisks(initChecks(data.risks.length));
    } catch (err: any) {
      setError(err?.message || 'Unable to generate refinement suggestions.');
    } finally {
      setIsRefining(false);
    }
  };

  const countPicked = (map: Record<number, boolean>) => Object.values(map).filter(Boolean).length;
  const totalPicked = result
    ? countPicked(pickGuide) +
      countPicked(pickTips) +
      countPicked(pickComponents) +
      countPicked(pickMaterials) +
      countPicked(pickTasks) +
      countPicked(pickRisks)
    : 0;

  const handleApply = () => {
    if (!result || totalPicked === 0) return;
    const nowIso = new Date().toISOString();
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

    onApplyRefinement({
      newGuideSteps: result.constructionGuide.filter((_, i) => pickGuide[i]),
      newTips: result.tipsAndPitfalls.filter((_, i) => pickTips[i]),
      newComponents: result.components
        .filter((_, i) => pickComponents[i])
        .map((c, idx) => ({ ...c, id: `c-ai-${idx}-${suffix}`, isReadyOrInstalled: false })),
      newMaterials: result.materials
        .filter((_, i) => pickMaterials[i])
        .map((m, idx) => ({
          ...m,
          id: `m-ai-${idx}-${suffix}`,
          estimatedCost: trackCosts ? Number(m.estimatedCost) || 0 : 0,
          purchased: false,
        })),
      newTasks: result.maintenanceTasks
        .filter((_, i) => pickTasks[i])
        .map((t, idx) => ({ ...t, id: `t-ai-${idx}-${suffix}`, completed: false, status: 'todo' })),
      newRisks: result.risks
        .filter((_, i) => pickRisks[i])
        .map((r, idx) => ({
          ...r,
          id: `risk-ai-${idx}-${suffix}`,
          status: 'Open',
          createdAt: nowIso,
          updatedAt: nowIso,
        })),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/50 dark:bg-black/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Refine project with AI"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRefining) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl overflow-hidden text-stone-900 dark:text-stone-100 my-6 flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">AI Refine Project Plan</h2>
              <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
                Expand &ldquo;{project.name}&rdquo; — review every suggestion before applying (undoable)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRefining}
            onClick={onClose}
            aria-label="Close AI refine modal"
            className="p-1.5 text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          <form onSubmit={handleRunRefine} className="space-y-3">
            {ollamaConfig && onUpdateOllamaConfig && (
              <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-xl bg-paper-100/80 dark:bg-stone-850/60 border border-paper-300 dark:border-stone-750">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span className="text-[11px] font-semibold text-stone-800 dark:text-stone-200">AI Engine</span>
                  {ollamaConfig.engine === 'ollama' && (
                    <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400 truncate max-w-[180px]">
                      {ollamaConfig.selectedModel || 'No model set'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg p-0.5 bg-paper-200/80 dark:bg-stone-950 border border-paper-300 dark:border-stone-700">
                    <button
                      type="button"
                      onClick={() => onUpdateOllamaConfig({ ...ollamaConfig, engine: 'cloud' })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        (ollamaConfig.engine || 'cloud') === 'cloud'
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      Cloud AI
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateOllamaConfig({ ...ollamaConfig, engine: 'ollama' })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        ollamaConfig.engine === 'ollama'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      Local Ollama
                    </button>
                  </div>
                  {ollamaConfig.engine === 'ollama' && !ollamaConfig.selectedModel && onOpenOllamaSettings && (
                    <button
                      type="button"
                      onClick={onOpenOllamaSettings}
                      className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Configure
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {REFINE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedPreset(preset.id);
                    setPrompt(preset.prompt);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    selectedPreset === preset.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-paper-300 dark:border-stone-700 hover:border-emerald-500'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ai-refine-prompt" className="block font-semibold text-stone-700 dark:text-stone-300">
                What would you like to add or strengthen?
              </label>
              <textarea
                id="ai-refine-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe any specific gaps, weather conditions, codes, or tools you want covered…"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>

            {availableSkills.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-paper-300 dark:border-stone-750 bg-paper-100/70 dark:bg-stone-850/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-800 dark:text-stone-200">
                    <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Attach Cached SKILL.md Context ({selectedSkillIds.length} selected)
                  </span>
                  {selectedSkillIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedSkillIds([])}
                      className="text-[10px] font-medium text-stone-500 hover:text-stone-900 dark:hover:text-stone-200"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-0.5">
                  {availableSkills.map(({ doc, scope }) => {
                    const checked = selectedSkillIds.includes(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() =>
                          setSelectedSkillIds((prev) =>
                            prev.includes(doc.id) ? prev.filter((id) => id !== doc.id) : [...prev, doc.id],
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                          checked
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-paper-300 dark:border-stone-700 hover:border-emerald-500'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                        <span className="max-w-[180px] truncate">{doc.title}</span>
                        {scope === 'global' && (
                          <span className={`text-[9px] uppercase font-mono ${checked ? 'text-emerald-100' : 'text-stone-400'}`}>
                            global
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={isRefining || !prompt.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold shadow-sm disabled:opacity-50 transition-all"
              >
                {isRefining ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{isRefining ? 'Analyzing Plan…' : result ? 'Regenerate Suggestions' : 'Generate Suggestions'}</span>
              </button>
            </div>
          </form>

          {error && (
            <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-4 pt-2 border-t border-paper-300 dark:border-stone-800">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 flex items-start justify-between gap-3">
                <p className="leading-relaxed">{result.rationale}</p>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/80 dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800 shrink-0">
                  {result.source === 'gemini' ? 'Gemini AI' : 'Engineering Heuristics'}
                </span>
              </div>

              {result.components.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="font-bold flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                    <Wrench className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Proposed Components ({countPicked(pickComponents)}/{result.components.length})
                  </h3>
                  <div className="space-y-1.5">
                    {result.components.map((c, i) => (
                      <label key={i} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-800 cursor-pointer hover:border-emerald-500/60">
                        <input
                          type="checkbox"
                          checked={Boolean(pickComponents[i])}
                          onChange={(e) => setPickComponents((p) => ({ ...p, [i]: e.target.checked }))}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold">{c.name} <span className="font-normal text-stone-500">({c.type})</span></div>
                          <div className="text-[11px] text-stone-600 dark:text-stone-400">{c.specifications} · {c.spacingOrQuantity}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              {result.materials.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="font-bold flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                    <Package className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    Proposed Materials ({countPicked(pickMaterials)}/{result.materials.length})
                  </h3>
                  <div className="space-y-1.5">
                    {result.materials.map((m, i) => (
                      <label key={i} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-800 cursor-pointer hover:border-emerald-500/60">
                        <input
                          type="checkbox"
                          checked={Boolean(pickMaterials[i])}
                          onChange={(e) => setPickMaterials((p) => ({ ...p, [i]: e.target.checked }))}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold">{m.item}</div>
                            <div className="text-[11px] text-stone-600 dark:text-stone-400">{m.category} · {m.quantity}</div>
                          </div>
                          {trackCosts && (
                            <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                              ~{m.estimatedCost}
                            </span>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              {result.maintenanceTasks.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="font-bold flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                    <CheckSquare className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    Proposed Tasks ({countPicked(pickTasks)}/{result.maintenanceTasks.length})
                  </h3>
                  <div className="space-y-1.5">
                    {result.maintenanceTasks.map((t, i) => (
                      <label key={i} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-800 cursor-pointer hover:border-emerald-500/60">
                        <input
                          type="checkbox"
                          checked={Boolean(pickTasks[i])}
                          onChange={(e) => setPickTasks((p) => ({ ...p, [i]: e.target.checked }))}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold">{t.title} <span className="font-normal text-stone-500">· {t.season} ({t.targetMonth || t.frequency})</span></div>
                          <div className="text-[11px] text-stone-600 dark:text-stone-400">{t.instructions}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              {result.risks.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="font-bold flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    Proposed Risks &amp; Mitigations ({countPicked(pickRisks)}/{result.risks.length})
                  </h3>
                  <div className="space-y-1.5">
                    {result.risks.map((r, i) => (
                      <label key={i} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-800 cursor-pointer hover:border-emerald-500/60">
                        <input
                          type="checkbox"
                          checked={Boolean(pickRisks[i])}
                          onChange={(e) => setPickRisks((p) => ({ ...p, [i]: e.target.checked }))}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold">
                            <span className="font-mono text-[10px] uppercase text-rose-700 dark:text-rose-400 mr-1.5">[{r.severity}]</span>
                            {r.title}
                          </div>
                          <div className="text-[11px] text-stone-600 dark:text-stone-400">{r.mitigation || r.description}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              {result.constructionGuide.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="font-bold flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                    <ListChecks className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Additional Construction Steps ({countPicked(pickGuide)}/{result.constructionGuide.length})
                  </h3>
                  <div className="space-y-1.5">
                    {result.constructionGuide.map((step, i) => (
                      <label key={i} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-800 cursor-pointer hover:border-emerald-500/60">
                        <input
                          type="checkbox"
                          checked={Boolean(pickGuide[i])}
                          onChange={(e) => setPickGuide((p) => ({ ...p, [i]: e.target.checked }))}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <span className="text-stone-700 dark:text-stone-300">{step}</span>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              {result.tipsAndPitfalls.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="font-bold flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    Extra Tips &amp; Pitfalls ({countPicked(pickTips)}/{result.tipsAndPitfalls.length})
                  </h3>
                  <div className="space-y-1.5">
                    {result.tipsAndPitfalls.map((tip, i) => (
                      <label key={i} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-800 cursor-pointer hover:border-emerald-500/60">
                        <input
                          type="checkbox"
                          checked={Boolean(pickTips[i])}
                          onChange={(e) => setPickTips((p) => ({ ...p, [i]: e.target.checked }))}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <span className="text-stone-700 dark:text-stone-300">{tip}</span>
                      </label>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-paper-300 dark:border-stone-800 bg-paper-100/80 dark:bg-stone-850/60 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            {result ? `${totalPicked} item${totalPicked === 1 ? '' : 's'} selected to merge` : 'Selected changes can be undone with Ctrl/Cmd+Z'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
            >
              Close
            </button>
            {result && (
              <button
                type="button"
                disabled={totalPicked === 0}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm disabled:opacity-50 transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Selected ({totalPicked})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
