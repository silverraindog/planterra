import React, { useMemo, useState } from 'react';
import {
  Citation,
  DistillationMode,
  LocalInstructionProfile,
  Project,
  ResearchGuide,
  ResearchTemplatePreset,
} from '../types/project';
import {
  OllamaConfig,
  OllamaModelInfo,
  fetchOllamaModels,
} from '../services/ollamaService';
import {
  RESEARCH_TEMPLATES,
  buildOllamaModelfile,
  buildResearchCitation,
  distillResearchGuides,
  exportSkillBundleMarkdown,
  formatResearchAsSkillMarkdown,
  loadActiveInstructionProfileId,
  loadInstructionProfiles,
  normalizeTags,
  runWebResearch,
  sanitizeResearchUrl,
  saveActiveInstructionProfileId,
  saveInstructionProfiles,
} from '../services/researchService';
import {
  BookOpen,
  Check,
  CheckSquare,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  FlaskConical,
  Globe,
  Globe2,
  HelpCircle,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Tag,
  Trash2,
  X,
  Flag,
  Wrench,
} from 'lucide-react';
import { ToastTone } from './FeedbackUI';

interface ResearchLibraryPanelProps {
  project: Project;
  allProjects?: Project[];
  globalSkills?: ResearchGuide[];
  instructionProfiles?: LocalInstructionProfile[];
  activeInstructionProfileId?: string;
  onSaveInstructionProfiles?: (profiles: LocalInstructionProfile[], activeId: string) => void;
  onToggleGlobalSkill?: (doc: ResearchGuide, share: boolean) => void;
  onAddStepsToTasks?: (steps: string[], docTitle: string) => void;
  onAddStepsToGuide?: (steps: string[], docTitle: string) => void;
  onAddSkillMilestone?: (doc: ResearchGuide) => void;
  onUseSkillInRefine?: (doc: ResearchGuide) => void;
  ollamaConfig?: OllamaConfig;
  ollamaModels?: OllamaModelInfo[];
  onUpdateOllamaConfig?: (next: OllamaConfig) => void;
  onUpdateOllamaModels?: (models: OllamaModelInfo[]) => void;
  onUpdateResearchDocs: (docs: ResearchGuide[]) => void;
  onAddCitation?: (citation: Citation) => void;
  onOpenSettings?: () => void;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

type ManagerView = 'crawl' | 'library' | 'instructions';

export const ResearchLibraryPanel: React.FC<ResearchLibraryPanelProps> = ({
  project,
  allProjects = [],
  globalSkills = [],
  instructionProfiles,
  activeInstructionProfileId,
  onSaveInstructionProfiles,
  onToggleGlobalSkill,
  onAddStepsToTasks,
  onAddStepsToGuide,
  onAddSkillMilestone,
  onUseSkillInRefine,
  ollamaConfig,
  ollamaModels = [],
  onUpdateOllamaConfig,
  onUpdateOllamaModels,
  onUpdateResearchDocs,
  onAddCitation,
  onOpenSettings,
  onNotify,
}) => {
  const docs = useMemo(() => project.researchDocs || [], [project.researchDocs]);
  const [libraryScope, setLibraryScope] = useState<'project' | 'global'>('project');

  const [localProfiles, setLocalProfiles] = useState<LocalInstructionProfile[]>(() =>
    instructionProfiles && instructionProfiles.length > 0 ? instructionProfiles : loadInstructionProfiles(),
  );
  const [localActiveProfileId, setLocalActiveProfileId] = useState<string>(() => {
    const initialList = instructionProfiles && instructionProfiles.length > 0 ? instructionProfiles : loadInstructionProfiles();
    return activeInstructionProfileId && initialList.some((p) => p.id === activeInstructionProfileId)
      ? activeInstructionProfileId
      : loadActiveInstructionProfileId(initialList);
  });

  const profiles = instructionProfiles && instructionProfiles.length > 0 ? instructionProfiles : localProfiles;
  const activeProfileId =
    activeInstructionProfileId && profiles.some((p) => p.id === activeInstructionProfileId)
      ? activeInstructionProfileId
      : localActiveProfileId;

  const globalSkillIds = useMemo(() => new Set(globalSkills.map((g) => g.id)), [globalSkills]);

  // Unified library combining shared global skills + other projects' docs
  const combinedGlobalEntries = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ doc: ResearchGuide; originLabel: string; isGlobalShared: boolean; isInCurrentProject: boolean }> = [];
    const currentIds = new Set(docs.map((d) => d.id));

    for (const g of globalSkills) {
      if (seen.has(g.id)) continue;
      seen.add(g.id);
      list.push({
        doc: g,
        originLabel: 'Global Library',
        isGlobalShared: true,
        isInCurrentProject: currentIds.has(g.id),
      });
    }
    for (const p of allProjects) {
      for (const d of p.researchDocs || []) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        list.push({
          doc: d,
          originLabel: p.id === project.id ? 'This project' : p.name,
          isGlobalShared: globalSkillIds.has(d.id),
          isInCurrentProject: p.id === project.id || currentIds.has(d.id),
        });
      }
    }
    return list;
  }, [globalSkills, allProjects, docs, project.id, globalSkillIds]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0],
    [profiles, activeProfileId],
  );

  const [managerView, setManagerView] = useState<ManagerView>(() =>
    docs.length > 0 || globalSkills.length > 0 ? 'library' : 'crawl',
  );

  // Crawl & Research form state
  const [sourceMode, setSourceMode] = useState<'url' | 'paste'>('url');
  const [urlInput, setUrlInput] = useState('');
  const [maxPages, setMaxPages] = useState<1 | 3 | 5>(1);
  const [titleHint, setTitleHint] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [tags, setTags] = useState<string[]>(() => [...(activeProfile?.defaultTags || [])]);
  const [selectedTemplate, setSelectedTemplate] = useState<ResearchTemplatePreset>(
    () => activeProfile?.defaultTemplate || 'skill-md',
  );
  const [criteria, setCriteria] = useState<string[]>(() => {
    const tpl = RESEARCH_TEMPLATES.find((t) => t.id === (activeProfile?.defaultTemplate || 'skill-md'));
    return [...(tpl?.criteria || RESEARCH_TEMPLATES[0].criteria)];
  });
  const [newCriterion, setNewCriterion] = useState('');

  // Execution status
  const [isWorking, setIsWorking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);

  // Library & Distillation state
  const [selectedDocId, setSelectedDocId] = useState<string | null>(() => docs[0]?.id || null);
  const [checkedDocIds, setCheckedDocIds] = useState<string[]>([]);
  const [distillTitleDraft, setDistillTitleDraft] = useState('');
  const [readerView, setReaderView] = useState<'guide' | 'markdown' | 'source'>('guide');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTagFilter, setActiveTagFilter] = useState<string>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingTagDraft, setEditingTagDraft] = useState('');

  // Instruction editor selection
  const [editingProfileId, setEditingProfileId] = useState<string>(activeProfileId);
  const editingProfile = useMemo(
    () => profiles.find((p) => p.id === editingProfileId) || activeProfile,
    [profiles, editingProfileId, activeProfile],
  );

  const usingOllama = ollamaConfig?.engine === 'ollama';
  const ollamaReady = Boolean(ollamaConfig?.endpoint && (activeProfile?.model || ollamaConfig?.selectedModel));

  const persistProfiles = (next: LocalInstructionProfile[], nextActiveId?: string) => {
    const resolvedActive = nextActiveId || activeProfileId || next[0]?.id || '';
    setLocalProfiles(next);
    saveInstructionProfiles(next);
    if (resolvedActive) {
      setLocalActiveProfileId(resolvedActive);
      saveActiveInstructionProfileId(resolvedActive);
    }
    onSaveInstructionProfiles?.(next, resolvedActive);
  };

  const handleSelectActiveProfile = (id: string) => {
    setLocalActiveProfileId(id);
    saveActiveInstructionProfileId(id);
    onSaveInstructionProfiles?.(profiles, id);
    const chosen = profiles.find((p) => p.id === id);
    if (chosen) {
      setSelectedTemplate(chosen.defaultTemplate);
      const tpl = RESEARCH_TEMPLATES.find((t) => t.id === chosen.defaultTemplate);
      if (tpl) setCriteria([...tpl.criteria]);
      setTags((prev) => normalizeTags([...prev, ...chosen.defaultTags]));
    }
  };

  const handleRefreshOllamaModels = async () => {
    const endpoint = ollamaConfig?.endpoint?.trim();
    if (!endpoint) {
      onOpenSettings?.();
      return;
    }
    setIsRefreshingModels(true);
    try {
      const models = await fetchOllamaModels(endpoint);
      onUpdateOllamaModels?.(models);
      if (models.length > 0 && !ollamaConfig?.selectedModel && onUpdateOllamaConfig) {
        onUpdateOllamaConfig({
          ...ollamaConfig,
          endpoint,
          selectedModel: models[0].name,
        });
      }
      onNotify?.(`Detected ${models.length} local Ollama model${models.length === 1 ? '' : 's'}.`, 'success', 'Ollama Connected');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to reach Ollama.', 'warning', 'Ollama Offline');
    } finally {
      setIsRefreshingModels(false);
    }
  };

  const visibleDocs = useMemo(
    () => (libraryScope === 'global' ? combinedGlobalEntries.map((e) => e.doc) : docs),
    [libraryScope, combinedGlobalEntries, docs],
  );

  const allTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const doc of visibleDocs) {
      for (const t of doc.tags || []) {
        const key = t.toLowerCase();
        if (!map.has(key)) map.set(key, t);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [visibleDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleDocs.filter((doc) => {
      if (activeTagFilter !== 'all') {
        const hasTag = (doc.tags || []).some((t) => t.toLowerCase() === activeTagFilter.toLowerCase());
        if (!hasTag) return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.overview.toLowerCase().includes(q) ||
        doc.url.toLowerCase().includes(q) ||
        (doc.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [visibleDocs, searchQuery, activeTagFilter]);

  const activeDoc = useMemo(() => {
    if (selectedDocId) {
      const found = filteredDocs.find((d) => d.id === selectedDocId) || visibleDocs.find((d) => d.id === selectedDocId);
      if (found) return found;
    }
    return filteredDocs[0] || visibleDocs[0] || null;
  }, [selectedDocId, filteredDocs, visibleDocs]);

  const activeDocIsInProject = useMemo(
    () => Boolean(activeDoc && docs.some((d) => d.id === activeDoc.id)),
    [activeDoc, docs],
  );

  const handleCopyDocToProject = (doc: ResearchGuide) => {
    if (docs.some((d) => d.id === doc.id)) {
      onNotify?.(`"${doc.title}" is already in this project.`, 'info');
      return;
    }
    const clone: ResearchGuide = {
      ...doc,
      id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      updatedAt: new Date().toISOString(),
    };
    onUpdateResearchDocs([clone, ...docs]);
    setLibraryScope('project');
    setSelectedDocId(clone.id);
    onNotify?.(`Copied "${doc.title}" into "${project.name}".`, 'success', 'Skill Imported');
  };

  const handleSelectTemplate = (preset: ResearchTemplatePreset) => {
    setSelectedTemplate(preset);
    const tpl = RESEARCH_TEMPLATES.find((t) => t.id === preset);
    if (tpl) setCriteria([...tpl.criteria]);
  };

  const commitTagsFromText = (raw: string) => {
    const incoming = raw.split(',').map((t) => t.trim()).filter(Boolean);
    if (incoming.length === 0) return;
    setTags((prev) => normalizeTags([...prev, ...incoming]));
    setTagDraft('');
  };

  const handleAddCriterion = () => {
    const trimmed = newCriterion.trim().slice(0, 140);
    if (!trimmed) return;
    setCriteria((prev) => (prev.length >= 10 ? prev : [...prev, trimmed]));
    setNewCriterion('');
    if (selectedTemplate !== 'custom') setSelectedTemplate('custom');
  };

  const handleRunResearch = async (e?: React.FormEvent, recrawlSource?: ResearchGuide) => {
    e?.preventDefault();
    setErrorMessage(null);
    setStatusMessage('Preparing research agent...');

    const pendingTags = recrawlSource
      ? recrawlSource.tags
      : normalizeTags([...tags, ...tagDraft.split(',')]);

    const targetUrl = recrawlSource ? recrawlSource.url : sourceMode === 'url' ? urlInput.trim() : '';
    const targetText = recrawlSource ? '' : sourceMode === 'paste' ? pastedText.trim() : '';
    const targetTitle = recrawlSource ? recrawlSource.title : titleHint.trim();
    const targetCriteria = recrawlSource ? recrawlSource.criteria : criteria;
    const targetTemplate = recrawlSource ? recrawlSource.template : selectedTemplate;
    const targetDepth = recrawlSource ? Math.min(5, Math.max(1, recrawlSource.crawledUrls?.length || 1)) : maxPages;

    if (!targetUrl && !targetText) {
      setErrorMessage(
        sourceMode === 'url'
          ? 'Enter a website URL starting with https:// or http://.'
          : 'Paste reference article text to analyze.',
      );
      setStatusMessage(null);
      return;
    }

    setIsWorking(true);
    try {
      const result = await runWebResearch(
        {
          project,
          url: targetUrl,
          maxPages: targetDepth,
          pastedText: targetText,
          titleHint: targetTitle,
          tags: pendingTags,
          criteria: targetCriteria,
          template: targetTemplate,
          instructionProfile: activeProfile,
          onStatus: (msg) => setStatusMessage(msg),
        },
        ollamaConfig,
      );

      if (recrawlSource) {
        const updated = docs.map((d) =>
          d.id === recrawlSource.id
            ? { ...result, id: recrawlSource.id, createdAt: recrawlSource.createdAt }
            : d,
        );
        onUpdateResearchDocs(updated);
        setSelectedDocId(recrawlSource.id);
        onNotify?.(`Re-crawled & updated "${result.title}".`, 'success', 'Skill Updated');
      } else {
        onUpdateResearchDocs([result, ...docs]);
        setSelectedDocId(result.id);
        setUrlInput('');
        setTitleHint('');
        setPastedText('');
        setTagDraft('');
        setManagerView('library');
        setReaderView('guide');
        onNotify?.(
          `Saved "${result.title}" (${result.crawledUrls?.length || 1} page${(result.crawledUrls?.length || 1) === 1 ? '' : 's'}) via ${result.engineUsed === 'ollama' ? 'Local Ollama' : 'Cloud AI'}.`,
          'success',
          'SKILL.md Cached',
        );
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to complete research right now.');
    } finally {
      setIsWorking(false);
      setStatusMessage(null);
    }
  };

  const handleDistillSelected = async (targetDocs: ResearchGuide[]) => {
    if (!targetDocs.length || !activeProfile) return;
    setErrorMessage(null);
    setStatusMessage(`Starting knowledge distillation with "${activeProfile.name}"...`);
    setIsWorking(true);
    try {
      const distilled = await distillResearchGuides({
        project,
        docs: targetDocs,
        instructionProfile: activeProfile,
        titleOverride: targetDocs.length > 1 ? distillTitleDraft.trim() || undefined : undefined,
        ollamaConfig,
        onStatus: (msg) => setStatusMessage(msg),
      });
      onUpdateResearchDocs([distilled, ...docs]);
      setSelectedDocId(distilled.id);
      setCheckedDocIds([]);
      setDistillTitleDraft('');
      setManagerView('library');
      setReaderView('guide');
      onNotify?.(
        `Distilled ${targetDocs.length} cached document${targetDocs.length === 1 ? '' : 's'} into "${distilled.title}".`,
        'success',
        'Distillation Complete',
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Knowledge distillation failed.');
    } finally {
      setIsWorking(false);
      setStatusMessage(null);
    }
  };

  const toggleDocChecked = (id: string) => {
    setCheckedDocIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleDeleteDoc = (docId: string) => {
    const next = docs.filter((d) => d.id !== docId);
    onUpdateResearchDocs(next);
    setCheckedDocIds((prev) => prev.filter((x) => x !== docId));
    if (selectedDocId === docId) setSelectedDocId(next[0]?.id || null);
    onNotify?.('Removed cached SKILL.md document.', 'info', 'Deleted');
  };

  const rebuildDocMarkdown = (doc: ResearchGuide, patch: Partial<ResearchGuide>): ResearchGuide => {
    const merged = { ...doc, ...patch, updatedAt: new Date().toISOString() };
    const markdown = formatResearchAsSkillMarkdown({
      title: merged.title,
      url: merged.url,
      crawledUrls: merged.crawledUrls,
      tags: merged.tags,
      template: merged.template,
      overview: merged.overview,
      howToSteps: merged.howToSteps,
      sections: merged.sections,
      ambiguousNotes: merged.ambiguousNotes,
      instructionProfileName: merged.instructionProfileName,
      engineUsed: merged.engineUsed,
      modelUsed: merged.modelUsed,
      updatedAt: merged.updatedAt,
    });
    return { ...merged, markdown };
  };

  const handleAddTagToDoc = (doc: ResearchGuide) => {
    const incoming = editingTagDraft.split(',').map((t) => t.trim()).filter(Boolean);
    if (incoming.length === 0) return;
    const nextTags = normalizeTags([...(doc.tags || []), ...incoming]);
    onUpdateResearchDocs(docs.map((d) => (d.id === doc.id ? rebuildDocMarkdown(d, { tags: nextTags }) : d)));
    setEditingTagDraft('');
  };

  const handleRemoveTagFromDoc = (doc: ResearchGuide, tagToRemove: string) => {
    const nextTags = (doc.tags || []).filter((t) => t !== tagToRemove);
    onUpdateResearchDocs(docs.map((d) => (d.id === doc.id ? rebuildDocMarkdown(d, { tags: nextTags }) : d)));
  };

  const handleUpdateMarkdown = (doc: ResearchGuide, nextMarkdown: string) => {
    onUpdateResearchDocs(
      docs.map((d) =>
        d.id === doc.id ? { ...d, markdown: nextMarkdown, updatedAt: new Date().toISOString() } : d,
      ),
    );
  };

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
      onNotify?.(`Copied ${label} to clipboard.`, 'success', 'Copied');
    } catch {
      onNotify?.('Clipboard access unavailable. Copy the text manually.', 'warning');
    }
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objUrl);
  };

  const handleDownloadSkill = (doc: ResearchGuide) => {
    const slug = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'skill';
    downloadFile(`${slug}-SKILL.md`, doc.markdown);
    onNotify?.(`Downloaded ${slug}-SKILL.md`, 'success', 'Exported');
  };

  const handleDownloadBundle = () => {
    const pool = checkedDocIds.length > 0 ? docs.filter((d) => checkedDocIds.includes(d.id)) : filteredDocs;
    if (pool.length === 0) return;
    downloadFile(`planterra-skills-bundle-${new Date().toISOString().slice(0, 10)}.md`, exportSkillBundleMarkdown(pool, `${project.name} Skills Bundle`));
    onNotify?.(`Exported ${pool.length} cached skill document${pool.length === 1 ? '' : 's'}.`, 'success', 'Bundle Exported');
  };

  const handleSaveToCitations = (doc: ResearchGuide) => {
    const citation = buildResearchCitation(doc);
    if (!citation || !onAddCitation) return;
    if ((project.citations || []).some((c) => c.url === citation.url)) {
      onNotify?.('Already saved in Project Citations.', 'info');
      return;
    }
    onAddCitation(citation);
    onNotify?.(`Saved "${citation.title}" to Project Citations.`, 'success', 'Citation Added');
  };

  // Profile CRUD helpers
  const handleCreateProfile = () => {
    const newProf: LocalInstructionProfile = {
      id: `prof_${Date.now()}`,
      name: `Custom Profile ${profiles.length + 1}`,
      description: 'Reusable system prompt and distillation rules for local Ollama models.',
      model: ollamaConfig?.selectedModel || '',
      systemInstruction:
        'Break down crawled pages into concise SKILL.md steps, preserve verified facts, and document uncertainties under ambiguousNotes.',
      defaultTemplate: 'skill-md',
      defaultTags: ['custom'],
      distillationMode: 'structured',
      updatedAt: new Date().toISOString(),
    };
    const next = [...profiles, newProf];
    persistProfiles(next, newProf.id);
    setEditingProfileId(newProf.id);
    onNotify?.(`Created instruction profile "${newProf.name}".`, 'success');
  };

  const handleUpdateProfileField = <K extends keyof LocalInstructionProfile>(
    id: string,
    field: K,
    value: LocalInstructionProfile[K],
  ) => {
    const next = profiles.map((p) =>
      p.id === id ? { ...p, [field]: value, updatedAt: new Date().toISOString() } : p,
    );
    persistProfiles(next);
  };

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) {
      onNotify?.('Keep at least one instruction profile.', 'warning');
      return;
    }
    const next = profiles.filter((p) => p.id !== id);
    const nextActive = activeProfileId === id ? next[0].id : activeProfileId;
    persistProfiles(next, nextActive);
    setEditingProfileId(nextActive);
  };

  const checkedDocs = useMemo(
    () => docs.filter((d) => checkedDocIds.includes(d.id)),
    [docs, checkedDocIds],
  );

  return (
    <div className="space-y-5">
      {/* Manager Header + Inline Ollama Control Bar */}
      <div className="bg-paper-50 dark:bg-stone-900/70 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100">
                Ollama Research &amp; Skills Manager
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
              Manage local model instructions, crawl URLs into cached <span className="font-mono text-[11px] px-1 py-0.5 rounded bg-paper-200 dark:bg-stone-800">SKILL.md</span> handbooks, and run local LLM knowledge distillation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onUpdateOllamaConfig && (
              <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 p-0.5 bg-paper-100 dark:bg-stone-950">
                <button
                  type="button"
                  onClick={() => onUpdateOllamaConfig({ ...(ollamaConfig || { endpoint: 'http://localhost:11434', selectedModel: '' }), engine: 'ollama' })}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    usingOllama ? 'bg-emerald-700 text-white' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  Local Ollama
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateOllamaConfig({ ...(ollamaConfig || { endpoint: '', selectedModel: '' }), engine: 'cloud' })}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    !usingOllama ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  Cloud AI
                </button>
              </div>
            )}

            {usingOllama && ollamaModels.length > 0 && onUpdateOllamaConfig && (
              <select
                value={ollamaConfig?.selectedModel || ''}
                onChange={(e) => onUpdateOllamaConfig({ ...ollamaConfig!, selectedModel: e.target.value })}
                aria-label="Active Ollama model"
                className="rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono text-stone-800 dark:text-stone-200 focus:outline-none focus:border-emerald-600"
              >
                {ollamaModels.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}

            {usingOllama && (
              <button
                type="button"
                onClick={() => void handleRefreshOllamaModels()}
                disabled={isRefreshingModels}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingModels ? 'animate-spin' : ''}`} />
                Models
              </button>
            )}

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
              >
                <Settings className="w-3.5 h-3.5" />
                Ollama Settings
              </button>
            )}
          </div>
        </div>

        {/* Sub-view navigation + Active Profile Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-paper-200 dark:border-stone-800">
          <div className="inline-flex flex-wrap rounded-xl border border-paper-300 dark:border-stone-700 p-0.5 bg-paper-100 dark:bg-stone-950">
            {([
              { id: 'crawl', label: 'Crawl & Research', icon: Globe },
              { id: 'library', label: `Cached Skills (${docs.length})`, icon: Layers },
              { id: 'instructions', label: `Model Instructions (${profiles.length})`, icon: SlidersHorizontal },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              const isActive = managerView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setManagerView(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-stone-500 dark:text-stone-400 shrink-0">Active Profile:</span>
            <select
              value={activeProfile?.id || ''}
              onChange={(e) => handleSelectActiveProfile(e.target.value)}
              className="rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs font-medium text-stone-800 dark:text-stone-200 focus:outline-none focus:border-emerald-600"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Global status / error alerts */}
      {usingOllama && !ollamaReady && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <span>
            Local Ollama is selected, but no endpoint or model is configured yet. Open Ollama Settings or pick a model in your instruction profile.
          </span>
          {onOpenSettings && (
            <button type="button" onClick={onOpenSettings} className="font-semibold underline underline-offset-2 shrink-0">
              Configure Ollama
            </button>
          )}
        </div>
      )}

      {errorMessage && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="shrink-0 opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* VIEW 1: CRAWL & RESEARCH AGENT */}
      {managerView === 'crawl' && (
        <form
          onSubmit={(e) => void handleRunResearch(e)}
          className="bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-200 dark:border-stone-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Crawl Website &amp; Build SKILL.md Breakdown
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Extracts plain text, caches it locally in SQLite for offline re-distillation, and separates actionable steps from ambiguous notes.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 p-0.5 bg-paper-100 dark:bg-stone-950">
              <button
                type="button"
                onClick={() => setSourceMode('url')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  sourceMode === 'url'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  Crawl URL
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('paste')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  sourceMode === 'paste'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Paste Text
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-4">
              {sourceMode === 'url' ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Target Website or Wiki URL
                    </label>
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://docs.example.com/guide or https://wiki.example.com/topic"
                      className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Same-Domain Crawl Depth
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { val: 1 as const, label: 'Single page', sub: 'Fastest' },
                        { val: 3 as const, label: 'Up to 3 pages', sub: 'Follow links' },
                        { val: 5 as const, label: 'Up to 5 pages', sub: 'Deep wiki crawl' },
                      ]).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setMaxPages(opt.val)}
                          className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                            maxPages === opt.val
                              ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500'
                              : 'border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 hover:bg-paper-100 dark:hover:bg-stone-800/60'
                          }`}
                        >
                          <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">{opt.label}</div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">{opt.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Reference Article or Documentation Text
                  </label>
                  <textarea
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    rows={6}
                    placeholder="Paste documentation, wiki text, or field notes for offline Local Ollama analysis..."
                    className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 resize-y"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Title (optional)
                  </label>
                  <input
                    type="text"
                    value={titleHint}
                    onChange={(e) => setTitleHint(e.target.value)}
                    placeholder="Auto-detected from page"
                    className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                {sourceMode === 'paste' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Source URL (optional)
                    </label>
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">Tags</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        commitTagsFromText(tagDraft);
                      }
                    }}
                    onBlur={() => {
                      if (tagDraft.trim()) commitTagsFromText(tagDraft);
                    }}
                    placeholder="e.g. wiki, technical, howto, solar (press Enter)"
                    className="flex-1 rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => commitTagsFromText(tagDraft)}
                    className="px-3 py-2 rounded-xl border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                  >
                    Add
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                      >
                        <Tag className="w-3 h-3" />
                        {t}
                        <button type="button" onClick={() => setTags((prev) => prev.filter((x) => x !== t))}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  SKILL.md Template
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {RESEARCH_TEMPLATES.map((tpl) => {
                    const active = selectedTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectTemplate(tpl.id)}
                        className={`text-left rounded-xl border p-2.5 transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500'
                            : 'border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 hover:bg-paper-100 dark:hover:bg-stone-800/60'
                        }`}
                      >
                        <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">{tpl.label}</div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2 mt-0.5">{tpl.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Breakdown Criteria ({criteria.length}/10 sections)
                </label>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {criteria.map((item, idx) => (
                    <div
                      key={`${idx}-${item}`}
                      className="flex items-center gap-2 rounded-lg border border-paper-200 dark:border-stone-800 bg-paper-50 dark:bg-stone-950 px-2.5 py-1.5"
                    >
                      <span className="text-[11px] font-mono text-stone-400 w-4">{idx + 1}.</span>
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCriteria((prev) => prev.map((c, i) => (i === idx ? val : c)));
                          if (selectedTemplate !== 'custom') setSelectedTemplate('custom');
                        }}
                        className="flex-1 bg-transparent text-xs text-stone-800 dark:text-stone-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-stone-400 hover:text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newCriterion}
                    onChange={(e) => setNewCriterion(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCriterion();
                      }
                    }}
                    placeholder="Add section heading..."
                    className="flex-1 rounded-lg border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={handleAddCriterion}
                    disabled={criteria.length >= 10}
                    className="inline-flex items-center gap-1 rounded-lg border border-paper-300 dark:border-stone-700 px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-paper-200 dark:border-stone-800">
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Using profile <strong className="text-stone-700 dark:text-stone-200">{activeProfile?.name}</strong> · Always separates documented facts from folklore or unverified claims.
            </span>
            <button
              type="submit"
              disabled={isWorking}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              {isWorking ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {statusMessage || 'Analyzing...'}
                </>
              ) : (
                <>
                  <BookOpen className="w-3.5 h-3.5" />
                  Crawl &amp; Generate SKILL.md
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* VIEW 2: CACHED SKILLS LIBRARY & KNOWLEDGE DISTILLATION */}
      {managerView === 'library' && (
        <div className="space-y-4">
          {/* Scope Switcher + Batch Distillation Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 p-0.5 bg-paper-100 dark:bg-stone-950">
                <button
                  type="button"
                  onClick={() => {
                    setLibraryScope('project');
                    setCheckedDocIds([]);
                    setActiveTagFilter('all');
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    libraryScope === 'project'
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  This Project ({docs.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryScope('global');
                    setCheckedDocIds([]);
                    setActiveTagFilter('all');
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    libraryScope === 'global'
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  All Projects &amp; Global ({combinedGlobalEntries.length})
                </button>
              </div>
              <div className="hidden xl:flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                <FlaskConical className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>
                  {checkedDocs.length > 0
                    ? `${checkedDocs.length} selected for distillation`
                    : 'Check docs to distill into one SKILL.md'}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {checkedDocs.length > 1 && (
                <input
                  type="text"
                  value={distillTitleDraft}
                  onChange={(e) => setDistillTitleDraft(e.target.value)}
                  placeholder="Combined title (optional)"
                  className="rounded-lg border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-600"
                />
              )}
              {checkedDocs.length > 0 && (
                <button
                  type="button"
                  disabled={isWorking}
                  onClick={() => void handleDistillSelected(checkedDocs)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {isWorking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FlaskConical className="w-3.5 h-3.5" />}
                  {isWorking && statusMessage ? statusMessage : `Distill (${checkedDocs.length})`}
                </button>
              )}
              {visibleDocs.length > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadBundle}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-paper-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Bundle
                </button>
              )}
            </div>
          </div>

          {visibleDocs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-paper-300 dark:border-stone-800 bg-paper-50/70 dark:bg-stone-900/40 px-6 py-12 text-center space-y-3">
              <Layers className="w-8 h-8 mx-auto text-stone-400" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                  {libraryScope === 'global' ? 'No shared or cross-project skills yet' : 'No cached SKILL.md documents yet'}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
                  Crawl a URL or paste documentation text to build your local skills cache, then share useful playbooks globally across projects or distill them with Ollama.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagerView('crawl')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white"
              >
                <Globe className="w-3.5 h-3.5" />
                Crawl First URL
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left list */}
              <div className="lg:col-span-4 space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter cached skills..."
                    className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                {allTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveTagFilter('all')}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border ${
                        activeTagFilter === 'all'
                          ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900 dark:border-stone-100'
                          : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700'
                      }`}
                    >
                      All ({visibleDocs.length})
                    </button>
                    {allTags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setActiveTagFilter((prev) => (prev === t ? 'all' : t))}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border ${
                          activeTagFilter.toLowerCase() === t.toLowerCase()
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700 hover:border-emerald-500'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
                  {filteredDocs.map((doc) => {
                    const isSelected = activeDoc?.id === doc.id;
                    const isChecked = checkedDocIds.includes(doc.id);
                    const safeHost = (() => {
                      try {
                        if (doc.sourceType === 'distillation') return 'Distilled bundle';
                        return doc.url ? new URL(doc.url).hostname : 'Pasted text';
                      } catch {
                        return 'Reference';
                      }
                    })();
                    return (
                      <div
                        key={doc.id}
                        className={`rounded-xl border p-3 transition-colors flex items-start gap-2.5 ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 dark:border-emerald-500'
                            : 'border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-900 hover:bg-paper-50 dark:hover:bg-stone-800/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleDocChecked(doc.id)}
                          className="mt-0.5 text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-400 shrink-0"
                          aria-label={`Select ${doc.title} for distillation`}
                        >
                          {isChecked ? <CheckSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> : <Square className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDocId(doc.id);
                            setReaderView('guide');
                          }}
                          className="flex-1 text-left space-y-1 min-w-0"
                        >
                          <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 line-clamp-2">
                            {doc.title}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                            <span className="truncate">{safeHost}</span>
                            <span className="font-mono shrink-0 ml-2">
                              {doc.engineUsed === 'ollama' ? 'Ollama' : 'Cloud'}
                            </span>
                          </div>
                          {doc.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {doc.tags.slice(0, 4).map((t) => (
                                <span
                                  key={t}
                                  className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-paper-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right detail reader */}
              <div className="lg:col-span-8">
                {activeDoc && (
                  <div className="bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-2xl overflow-hidden">
                    <div className="p-5 border-b border-paper-200 dark:border-stone-800 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100 break-words">
                            {activeDoc.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                            <span>
                              {activeDoc.engineUsed === 'ollama' ? `Local Ollama${activeDoc.modelUsed ? ` (${activeDoc.modelUsed})` : ''}` : `Cloud AI${activeDoc.modelUsed ? ` (${activeDoc.modelUsed})` : ''}`}
                            </span>
                            {activeDoc.instructionProfileName && <span>Profile: {activeDoc.instructionProfileName}</span>}
                            {(activeDoc.crawledUrls?.length || 0) > 1 && (
                              <span>{activeDoc.crawledUrls!.length} pages cached</span>
                            )}
                            {sanitizeResearchUrl(activeDoc.url) && (
                              <a
                                href={sanitizeResearchUrl(activeDoc.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Source
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {!activeDocIsInProject && (
                            <button
                              type="button"
                              onClick={() => handleCopyDocToProject(activeDoc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
                              title="Import this shared skill into the current project"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add to Project
                            </button>
                          )}
                          {onToggleGlobalSkill && (
                            <button
                              type="button"
                              onClick={() => onToggleGlobalSkill(activeDoc, !globalSkillIds.has(activeDoc.id))}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                                globalSkillIds.has(activeDoc.id)
                                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                                  : 'border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800'
                              }`}
                              title="Share or unshare this skill across all projects in SQLite & Google Drive"
                            >
                              <Globe2 className="w-3.5 h-3.5" />
                              {globalSkillIds.has(activeDoc.id) ? 'Global' : 'Share'}
                            </button>
                          )}
                          {onUseSkillInRefine && (
                            <button
                              type="button"
                              onClick={() => onUseSkillInRefine(activeDoc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                              title="Feed this SKILL.md document as context into AI Refine"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              AI Refine
                            </button>
                          )}
                          {onAddSkillMilestone && (
                            <button
                              type="button"
                              onClick={() => onAddSkillMilestone(activeDoc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                              title="Create a Gantt milestone from this skill playbook"
                            >
                              <Flag className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              Milestone
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isWorking}
                            onClick={() => void handleDistillSelected([activeDoc])}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-xs font-semibold text-white"
                            title="Re-distill from cached text using the active local instruction profile"
                          >
                            <FlaskConical className="w-3.5 h-3.5" />
                            Distill
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText(activeDoc.id, activeDoc.markdown, 'SKILL.md')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                          >
                            {copiedKey === activeDoc.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSkill(activeDoc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                          >
                            <Download className="w-3.5 h-3.5" />
                            .md
                          </button>
                          {onAddCitation && sanitizeResearchUrl(activeDoc.url) && (
                            <button
                              type="button"
                              onClick={() => handleSaveToCitations(activeDoc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              Cite
                            </button>
                          )}
                          {sanitizeResearchUrl(activeDoc.url) && activeDocIsInProject && (
                            <button
                              type="button"
                              disabled={isWorking}
                              onClick={() => void handleRunResearch(undefined, activeDoc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800 disabled:opacity-50"
                              title="Re-crawl URL and refresh cache"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isWorking ? 'animate-spin' : ''}`} />
                              Re-crawl
                            </button>
                          )}
                          {activeDocIsInProject && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDoc(activeDoc.id)}
                              className="inline-flex items-center p-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-stone-500 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Tags */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(activeDoc.tags || []).map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
                          >
                            {t}
                            <button type="button" onClick={() => handleRemoveTagFromDoc(activeDoc, t)}>
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                        <input
                          type="text"
                          value={editingTagDraft}
                          onChange={(e) => setEditingTagDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ',') {
                              e.preventDefault();
                              handleAddTagToDoc(activeDoc);
                            }
                          }}
                          placeholder="+ add tag"
                          className="w-24 bg-transparent text-[11px] text-stone-700 dark:text-stone-300 border-b border-dashed border-stone-300 dark:border-stone-700 focus:outline-none focus:border-emerald-600 px-1 py-0.5"
                        />
                      </div>

                      <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 p-0.5 bg-paper-100 dark:bg-stone-950">
                        {([
                          { id: 'guide', label: 'Skill Breakdown', icon: BookOpen },
                          { id: 'markdown', label: 'SKILL.md Editor', icon: FileCode2 },
                          { id: 'source', label: 'Cached Source', icon: FileText },
                        ] as const).map((tab) => {
                          const Icon = tab.icon;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setReaderView(tab.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium ${
                                readerView === tab.id
                                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                                  : 'text-stone-600 dark:text-stone-400'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-5 space-y-5">
                      {readerView === 'guide' && (
                        <>
                          {activeDoc.overview && (
                            <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300 bg-paper-50 dark:bg-stone-950/60 border border-paper-200 dark:border-stone-800 rounded-xl p-4">
                              {activeDoc.overview}
                            </p>
                          )}

                          {activeDoc.howToSteps && activeDoc.howToSteps.length > 0 && (
                            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-900 dark:text-emerald-300">
                                  <ListChecks className="w-4 h-4" />
                                  Actionable How-To Steps ({activeDoc.howToSteps.length})
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {onAddStepsToTasks && (
                                    <button
                                      type="button"
                                      onClick={() => onAddStepsToTasks(activeDoc.howToSteps!, activeDoc.title)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                                    >
                                      <Plus className="w-3 h-3" />
                                      Add All to Tasks
                                    </button>
                                  )}
                                  {onAddStepsToGuide && (
                                    <button
                                      type="button"
                                      onClick={() => onAddStepsToGuide(activeDoc.howToSteps!, activeDoc.title)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                                    >
                                      <Wrench className="w-3 h-3" />
                                      Add All to Guide
                                    </button>
                                  )}
                                </div>
                              </div>
                              <ol className="list-decimal pl-5 space-y-2 text-sm text-stone-800 dark:text-stone-200">
                                {activeDoc.howToSteps.map((step, i) => (
                                  <li key={i} className="group">
                                    <div className="flex items-start justify-between gap-2">
                                      <span>{step}</span>
                                      {(onAddStepsToTasks || onAddStepsToGuide) && (
                                        <span className="inline-flex items-center gap-1 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                                          {onAddStepsToTasks && (
                                            <button
                                              type="button"
                                              onClick={() => onAddStepsToTasks([step], activeDoc.title)}
                                              className="px-1.5 py-0.5 rounded border border-emerald-300/80 dark:border-emerald-700 text-[10px] font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                                              title="Add this step as a maintenance task"
                                            >
                                              +Task
                                            </button>
                                          )}
                                          {onAddStepsToGuide && (
                                            <button
                                              type="button"
                                              onClick={() => onAddStepsToGuide([step], activeDoc.title)}
                                              className="px-1.5 py-0.5 rounded border border-emerald-300/80 dark:border-emerald-700 text-[10px] font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                                              title="Add this step to the implementation guide"
                                            >
                                              +Guide
                                            </button>
                                          )}
                                        </span>
                                      )}
                                    </div>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}

                          {activeDoc.sections.map((section, idx) => (
                            <section key={`${idx}-${section.heading}`} className="space-y-2 border-b border-paper-200 dark:border-stone-800 pb-4 last:border-b-0 last:pb-0">
                              <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                                {section.heading}
                              </h4>
                              {section.content && (
                                <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300 whitespace-pre-line">
                                  {section.content}
                                </p>
                              )}
                              {section.bullets && section.bullets.length > 0 && (
                                <ul className="list-disc pl-5 space-y-1 text-sm text-stone-700 dark:text-stone-300">
                                  {section.bullets.map((bullet, bIdx) => (
                                    <li key={bIdx}>{bullet}</li>
                                  ))}
                                </ul>
                              )}
                            </section>
                          ))}

                          {activeDoc.ambiguousNotes && activeDoc.ambiguousNotes.length > 0 && (
                            <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-2">
                              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300">
                                <HelpCircle className="w-4 h-4" />
                                Ambiguous Exploration Notes &amp; Open Questions
                              </div>
                              <ul className="list-disc pl-5 space-y-1 text-sm text-stone-800 dark:text-stone-200">
                                {activeDoc.ambiguousNotes.map((note, i) => (
                                  <li key={i}>{note}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </>
                      )}

                      {readerView === 'markdown' && (
                        <div className="space-y-2">
                          <div className="text-xs text-stone-500 dark:text-stone-400">
                            Changes save automatically to SQLite and can be downloaded as <span className="font-mono">SKILL.md</span>.
                          </div>
                          <textarea
                            value={activeDoc.markdown}
                            onChange={(e) => handleUpdateMarkdown(activeDoc, e.target.value)}
                            rows={18}
                            className="w-full font-mono text-xs leading-relaxed rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 p-4 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                          />
                        </div>
                      )}

                      {readerView === 'source' && (
                        <div className="space-y-3">
                          {(activeDoc.crawledUrls?.length || 0) > 0 && (
                            <div className="space-y-1">
                              <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                                Cached URLs ({activeDoc.crawledUrls!.length})
                              </div>
                              <ul className="space-y-1 text-xs">
                                {activeDoc.crawledUrls!.map((u) => {
                                  const safe = sanitizeResearchUrl(u);
                                  return safe ? (
                                    <li key={u}>
                                      <a href={safe} target="_blank" rel="noopener noreferrer" className="text-emerald-700 dark:text-emerald-400 hover:underline break-all">
                                        {safe}
                                      </a>
                                    </li>
                                  ) : null;
                                })}
                              </ul>
                            </div>
                          )}
                          <div className="text-xs text-stone-500 dark:text-stone-400">
                            Cached plain text ({(activeDoc.cachedText || activeDoc.sourceExcerpt || '').length.toLocaleString()} chars) used for offline re-distillation.
                          </div>
                          <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed rounded-xl border border-paper-200 dark:border-stone-800 bg-paper-50 dark:bg-stone-950 p-4 text-stone-700 dark:text-stone-300 max-h-[460px] overflow-y-auto">
                            {activeDoc.cachedText || activeDoc.sourceExcerpt || 'No cached source text saved.'}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: LOCAL MODEL INSTRUCTIONS & MODELFILE EXPORT */}
      {managerView === 'instructions' && editingProfile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                Instruction Profiles
              </h3>
              <button
                type="button"
                onClick={handleCreateProfile}
                className="inline-flex items-center gap-1 rounded-lg border border-paper-300 dark:border-stone-700 px-2.5 py-1 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
              >
                <Plus className="w-3.5 h-3.5" />
                New Profile
              </button>
            </div>
            <div className="space-y-2">
              {profiles.map((prof) => {
                const isEditing = prof.id === editingProfile.id;
                const isActive = prof.id === activeProfileId;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setEditingProfileId(prof.id)}
                    className={`w-full text-left rounded-xl border p-3.5 space-y-1 transition-colors ${
                      isEditing
                        ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 dark:border-emerald-500'
                        : 'border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-900 hover:bg-paper-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {prof.name}
                      </span>
                      {isActive && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-700 text-white shrink-0">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2">
                      {prof.description}
                    </p>
                    <div className="text-[11px] font-mono text-stone-400">
                      {prof.distillationMode} · {prof.model || ollamaConfig?.selectedModel || 'default model'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-200 dark:border-stone-800 pb-3">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Edit Local Model Instruction Profile
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {editingProfile.id !== activeProfileId && (
                  <button
                    type="button"
                    onClick={() => handleSelectActiveProfile(editingProfile.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Set Active
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      `mf_${editingProfile.id}`,
                      buildOllamaModelfile(editingProfile, ollamaConfig?.selectedModel || 'llama3.2'),
                      'Ollama Modelfile',
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-paper-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                >
                  {copiedKey === `mf_${editingProfile.id}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy Modelfile
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      'Modelfile',
                      buildOllamaModelfile(editingProfile, ollamaConfig?.selectedModel || 'llama3.2'),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-paper-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Modelfile
                </button>
                {profiles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteProfile(editingProfile.id)}
                    className="inline-flex items-center p-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-stone-500 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">Profile Name</label>
                <input
                  type="text"
                  value={editingProfile.name}
                  onChange={(e) => handleUpdateProfileField(editingProfile.id, 'name', e.target.value)}
                  className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Target Ollama Model (optional override)
                </label>
                <input
                  type="text"
                  list="ollama-models-datalist"
                  value={editingProfile.model || ''}
                  onChange={(e) => handleUpdateProfileField(editingProfile.id, 'model', e.target.value)}
                  placeholder={ollamaConfig?.selectedModel || 'e.g. llama3.2, qwen2.5:14b'}
                  className="w-full font-mono rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600"
                />
                <datalist id="ollama-models-datalist">
                  {ollamaModels.map((m) => (
                    <option key={m.name} value={m.name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">Description</label>
              <input
                type="text"
                value={editingProfile.description}
                onChange={(e) => handleUpdateProfileField(editingProfile.id, 'description', e.target.value)}
                className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">Default Template</label>
                <select
                  value={editingProfile.defaultTemplate}
                  onChange={(e) =>
                    handleUpdateProfileField(editingProfile.id, 'defaultTemplate', e.target.value as ResearchTemplatePreset)
                  }
                  className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600"
                >
                  {RESEARCH_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">Distillation Mode</label>
                <select
                  value={editingProfile.distillationMode}
                  onChange={(e) =>
                    handleUpdateProfileField(editingProfile.id, 'distillationMode', e.target.value as DistillationMode)
                  }
                  className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600"
                >
                  <option value="concise">Concise (cheat-sheet, temp 0.2)</option>
                  <option value="structured">Structured (SKILL.md, temp 0.3)</option>
                  <option value="detailed">Detailed (101 handbook, temp 0.4)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                System Instructions (fed into Ollama &amp; Modelfile export)
              </label>
              <textarea
                value={editingProfile.systemInstruction}
                onChange={(e) => handleUpdateProfileField(editingProfile.id, 'systemInstruction', e.target.value)}
                rows={6}
                className="w-full font-mono text-xs leading-relaxed rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 p-3.5 text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="rounded-xl border border-paper-200 dark:border-stone-800 bg-paper-50 dark:bg-stone-950/70 p-3.5 space-y-1.5">
              <div className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                Exported Modelfile Preview (run <span className="font-mono">ollama create planterra-research -f Modelfile</span>)
              </div>
              <pre className="whitespace-pre-wrap font-mono text-[11px] text-stone-700 dark:text-stone-300 max-h-40 overflow-y-auto">
                {buildOllamaModelfile(editingProfile, ollamaConfig?.selectedModel || 'llama3.2')}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
