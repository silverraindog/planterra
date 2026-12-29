import React, { useMemo, useState } from 'react';
import {
  Citation,
  Project,
  ResearchGuide,
  ResearchTemplatePreset,
} from '../types/project';
import { OllamaConfig } from '../services/ollamaService';
import {
  RESEARCH_TEMPLATES,
  buildResearchCitation,
  formatResearchAsSkillMarkdown,
  normalizeTags,
  runWebResearch,
  sanitizeResearchUrl,
} from '../services/researchService';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { ToastTone } from './FeedbackUI';

interface ResearchLibraryPanelProps {
  project: Project;
  ollamaConfig?: OllamaConfig;
  onUpdateResearchDocs: (docs: ResearchGuide[]) => void;
  onAddCitation?: (citation: Citation) => void;
  onOpenSettings?: () => void;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

export const ResearchLibraryPanel: React.FC<ResearchLibraryPanelProps> = ({
  project,
  ollamaConfig,
  onUpdateResearchDocs,
  onAddCitation,
  onOpenSettings,
  onNotify,
}) => {
  const docs = useMemo(() => project.researchDocs || [], [project.researchDocs]);

  const [sourceMode, setSourceMode] = useState<'url' | 'paste'>('url');
  const [urlInput, setUrlInput] = useState('');
  const [titleHint, setTitleHint] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<ResearchTemplatePreset>('howto-101');
  const [criteria, setCriteria] = useState<string[]>([...RESEARCH_TEMPLATES[0].criteria]);
  const [newCriterion, setNewCriterion] = useState('');

  const [isResearching, setIsResearching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedDocId, setSelectedDocId] = useState<string | null>(() => docs[0]?.id || null);
  const [readerView, setReaderView] = useState<'guide' | 'markdown' | 'source'>('guide');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTagFilter, setActiveTagFilter] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingTagDraft, setEditingTagDraft] = useState('');
  const [isFormCollapsed, setIsFormCollapsed] = useState<boolean>(() => docs.length > 0);

  const usingOllama = ollamaConfig?.engine === 'ollama';
  const ollamaReady = Boolean(ollamaConfig?.endpoint && ollamaConfig?.selectedModel);
  const engineLabel = usingOllama
    ? `Local Ollama (${ollamaConfig?.selectedModel || 'No model selected'})`
    : 'Cloud AI';

  const allTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const doc of docs) {
      for (const t of doc.tags || []) {
        const key = t.toLowerCase();
        if (!map.has(key)) map.set(key, t);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [docs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return docs.filter((doc) => {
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
  }, [docs, searchQuery, activeTagFilter]);

  const activeDoc = useMemo(() => {
    if (selectedDocId) {
      const found = filteredDocs.find((d) => d.id === selectedDocId) || docs.find((d) => d.id === selectedDocId);
      if (found) return found;
    }
    return filteredDocs[0] || docs[0] || null;
  }, [selectedDocId, filteredDocs, docs]);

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

  const handleRunResearch = async (e?: React.FormEvent, rerunSource?: ResearchGuide) => {
    e?.preventDefault();
    setErrorMessage(null);
    setStatusMessage('Preparing research request...');

    const pendingTags = rerunSource
      ? rerunSource.tags
      : normalizeTags([...tags, ...tagDraft.split(',')]);

    const targetUrl = rerunSource ? rerunSource.url : sourceMode === 'url' ? urlInput.trim() : '';
    const targetText = rerunSource ? '' : sourceMode === 'paste' ? pastedText.trim() : '';
    const targetTitle = rerunSource ? rerunSource.title : titleHint.trim();
    const targetCriteria = rerunSource ? rerunSource.criteria : criteria;
    const targetTemplate = rerunSource ? rerunSource.template : selectedTemplate;

    if (!targetUrl && !targetText) {
      setErrorMessage(
        sourceMode === 'url'
          ? 'Enter a website URL starting with https:// or http://.'
          : 'Paste reference article text to analyze.',
      );
      setStatusMessage(null);
      return;
    }

    setIsResearching(true);
    try {
      const result = await runWebResearch(
        {
          project,
          url: targetUrl,
          pastedText: targetText,
          titleHint: targetTitle,
          tags: pendingTags,
          criteria: targetCriteria,
          template: targetTemplate,
          onStatus: (msg) => setStatusMessage(msg),
        },
        ollamaConfig,
      );

      if (rerunSource) {
        const updated = docs.map((d) =>
          d.id === rerunSource.id
            ? { ...result, id: rerunSource.id, createdAt: rerunSource.createdAt }
            : d,
        );
        onUpdateResearchDocs(updated);
        setSelectedDocId(rerunSource.id);
        onNotify?.(`Updated research guide "${result.title}".`, 'success', 'Guide Refreshed');
      } else {
        onUpdateResearchDocs([result, ...docs]);
        setSelectedDocId(result.id);
        setUrlInput('');
        setTitleHint('');
        setPastedText('');
        setTags([]);
        setTagDraft('');
        setIsFormCollapsed(true);
        onNotify?.(`Created "${result.title}" (${result.engineUsed === 'ollama' ? 'Local Ollama' : 'Cloud AI'}).`, 'success', 'Research Saved');
      }
      setReaderView('guide');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to complete research right now.');
    } finally {
      setIsResearching(false);
      setStatusMessage(null);
    }
  };

  const handleDeleteDoc = (docId: string) => {
    const next = docs.filter((d) => d.id !== docId);
    onUpdateResearchDocs(next);
    if (selectedDocId === docId) setSelectedDocId(next[0]?.id || null);
    onNotify?.('Removed guide from Research Library.', 'info', 'Guide Deleted');
  };

  const handleAddTagToDoc = (doc: ResearchGuide) => {
    const incoming = editingTagDraft.split(',').map((t) => t.trim()).filter(Boolean);
    if (incoming.length === 0) return;
    const nextTags = normalizeTags([...(doc.tags || []), ...incoming]);
    const updatedAt = new Date().toISOString();
    const nextMarkdown = formatResearchAsSkillMarkdown({
      title: doc.title,
      url: doc.url,
      tags: nextTags,
      template: doc.template,
      overview: doc.overview,
      sections: doc.sections,
      engineUsed: doc.engineUsed,
      modelUsed: doc.modelUsed,
      updatedAt,
    });
    onUpdateResearchDocs(
      docs.map((d) => (d.id === doc.id ? { ...d, tags: nextTags, markdown: nextMarkdown, updatedAt } : d)),
    );
    setEditingTagDraft('');
  };

  const handleRemoveTagFromDoc = (doc: ResearchGuide, tagToRemove: string) => {
    const nextTags = (doc.tags || []).filter((t) => t !== tagToRemove);
    const updatedAt = new Date().toISOString();
    const nextMarkdown = formatResearchAsSkillMarkdown({
      title: doc.title,
      url: doc.url,
      tags: nextTags,
      template: doc.template,
      overview: doc.overview,
      sections: doc.sections,
      engineUsed: doc.engineUsed,
      modelUsed: doc.modelUsed,
      updatedAt,
    });
    onUpdateResearchDocs(
      docs.map((d) => (d.id === doc.id ? { ...d, tags: nextTags, markdown: nextMarkdown, updatedAt } : d)),
    );
  };

  const handleUpdateMarkdown = (doc: ResearchGuide, nextMarkdown: string) => {
    onUpdateResearchDocs(
      docs.map((d) =>
        d.id === doc.id ? { ...d, markdown: nextMarkdown, updatedAt: new Date().toISOString() } : d,
      ),
    );
  };

  const handleCopyMarkdown = async (doc: ResearchGuide) => {
    try {
      await navigator.clipboard.writeText(doc.markdown);
      setCopiedId(doc.id);
      setTimeout(() => setCopiedId((curr) => (curr === doc.id ? null : curr)), 2000);
      onNotify?.('Copied SKILL.md Markdown to clipboard.', 'success', 'Copied');
    } catch {
      onNotify?.('Could not access clipboard. Select the Markdown text and copy manually.', 'warning');
    }
  };

  const handleDownloadMarkdown = (doc: ResearchGuide) => {
    const slug = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'guide';
    const blob = new Blob([doc.markdown], { type: 'text/markdown;charset=utf-8' });
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = `${slug}-SKILL.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objUrl);
    onNotify?.(`Downloaded ${slug}-SKILL.md`, 'success', 'Exported');
  };

  const handleSaveToCitations = (doc: ResearchGuide) => {
    const citation = buildResearchCitation(doc);
    if (!citation || !onAddCitation) return;
    const alreadyExists = (project.citations || []).some((c) => c.url === citation.url);
    if (alreadyExists) {
      onNotify?.('This website is already saved in Project Citations.', 'info');
      return;
    }
    onAddCitation(citation);
    onNotify?.(`Saved "${citation.title}" to Project Citations.`, 'success', 'Citation Added');
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-paper-50 dark:bg-stone-900/70 border border-paper-300 dark:border-stone-800 rounded-2xl p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100">
              Web Research &amp; SKILL.md Library
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
            Save reference websites with custom tags and turn them into structured 101 handbooks or reusable <span className="font-mono text-[11px] px-1 py-0.5 rounded bg-paper-200 dark:bg-stone-800">SKILL.md</span> guides using your selected AI engine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs font-medium text-stone-700 dark:text-stone-300 bg-paper-200 dark:bg-stone-800 px-3 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700">
            Engine: {engineLabel}
          </span>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              AI Settings
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsFormCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            {isFormCollapsed ? 'Add Website' : 'Hide Form'}
          </button>
        </div>
      </div>

      {/* Ollama warning if selected but unconfigured */}
      {usingOllama && !ollamaReady && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <span>
            Local Ollama is selected as your AI engine, but no endpoint or model is configured yet.
          </span>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="font-semibold underline underline-offset-2 shrink-0 hover:opacity-80"
            >
              Configure Ollama
            </button>
          )}
        </div>
      )}

      {/* Add Website & Research Criteria Form */}
      {!isFormCollapsed && (
        <form
          onSubmit={(e) => void handleRunResearch(e)}
          className="bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-200 dark:border-stone-800 pb-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              New Research Guide
            </h3>
            <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 p-0.5 bg-paper-100 dark:bg-stone-950">
              <button
                type="button"
                onClick={() => setSourceMode('url')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  sourceMode === 'url'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  Fetch Website URL
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('paste')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  sourceMode === 'paste'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Paste Text (Offline)
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-4">
              {sourceMode === 'url' ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Website URL
                  </label>
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://docs.example.com/guide-or-manual"
                    className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                    required
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Source Reference Text
                  </label>
                  <textarea
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    rows={5}
                    placeholder="Paste documentation, article text, or notes to synthesize offline with Local Ollama..."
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
                    className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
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
                      className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                    />
                  </div>
                )}
              </div>

              {/* Tags editor */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Tags
                </label>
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
                    placeholder="e.g. solar, woodworking, setup, history (press Enter)"
                    className="flex-1 rounded-xl border border-paper-300 dark:border-stone-700 bg-paper-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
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
                        <button
                          type="button"
                          onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                          className="hover:text-emerald-950 dark:hover:text-white"
                          aria-label={`Remove tag ${t}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Template & Editable SKILL.md Criteria */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Guide Template (SKILL.md Structure)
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
                        <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                          {tpl.label}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2 mt-0.5">
                          {tpl.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Research Criteria ({criteria.length}/10 sections)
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
                        className="text-stone-400 hover:text-rose-600 dark:hover:text-rose-400"
                        aria-label={`Remove criterion ${idx + 1}`}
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
                    placeholder="Add custom section (e.g. Maintenance schedule)"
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

          {errorMessage && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-paper-200 dark:border-stone-800">
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Fetches public web text safely and separates verified facts from unverified claims.
            </span>
            <button
              type="submit"
              disabled={isResearching}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              {isResearching ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {statusMessage || 'Researching...'}
                </>
              ) : (
                <>
                  <BookOpen className="w-3.5 h-3.5" />
                  Fetch &amp; Build Guide
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Library & Reader Layout */}
      {docs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-paper-300 dark:border-stone-800 bg-paper-50/70 dark:bg-stone-900/40 px-6 py-12 text-center space-y-2">
          <BookOpen className="w-8 h-8 mx-auto text-stone-400" />
          <h3 className="text-sm font-semibold text-stone-800 dark:text-stone-200">
            No research guides saved yet
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            Paste a documentation URL, guide, or reference text above to compile a tagged 101 handbook or exportable <span className="font-mono">SKILL.md</span> file with Local Ollama or Cloud AI.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Guide List + Filters */}
          <div className="lg:col-span-4 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guides, URLs, or tags..."
                className="w-full rounded-xl border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-600"
              />
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTagFilter('all')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    activeTagFilter === 'all'
                      ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900 dark:border-stone-100'
                      : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700'
                  }`}
                >
                  All ({docs.length})
                </button>
                {allTags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setActiveTagFilter((prev) => (prev === t ? 'all' : t))}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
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

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredDocs.map((doc) => {
                const isSelected = activeDoc?.id === doc.id;
                const safeHost = (() => {
                  try {
                    return doc.url ? new URL(doc.url).hostname : 'Pasted text';
                  } catch {
                    return 'Reference';
                  }
                })();
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setReaderView('guide');
                    }}
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors space-y-1.5 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 dark:border-emerald-500'
                        : 'border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-900 hover:bg-paper-50 dark:hover:bg-stone-800/70'
                    }`}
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
                );
              })}
              {filteredDocs.length === 0 && (
                <div className="text-xs text-stone-500 dark:text-stone-400 text-center py-6">
                  No guides match your filter.
                </div>
              )}
            </div>
          </div>

          {/* Right: Structured Reader / SKILL.md Editor */}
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
                          Generated via {activeDoc.engineUsed === 'ollama' ? `Local Ollama${activeDoc.modelUsed ? ` (${activeDoc.modelUsed})` : ''}` : `Cloud AI${activeDoc.modelUsed ? ` (${activeDoc.modelUsed})` : ''}`}
                        </span>
                        <span>Updated {new Date(activeDoc.updatedAt).toLocaleDateString()}</span>
                        {sanitizeResearchUrl(activeDoc.url) && (
                          <a
                            href={sanitizeResearchUrl(activeDoc.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Open Source
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyMarkdown(activeDoc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                      >
                        {copiedId === activeDoc.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadMarkdown(activeDoc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        SKILL.md
                      </button>
                      {onAddCitation && sanitizeResearchUrl(activeDoc.url) && (
                        <button
                          type="button"
                          onClick={() => handleSaveToCitations(activeDoc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800"
                          title="Save URL to Project Citations"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Cite
                        </button>
                      )}
                      {sanitizeResearchUrl(activeDoc.url) && (
                        <button
                          type="button"
                          disabled={isResearching}
                          onClick={() => void handleRunResearch(undefined, activeDoc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-paper-100 dark:hover:bg-stone-800 disabled:opacity-50"
                          title="Re-fetch and regenerate guide"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isResearching ? 'animate-spin' : ''}`} />
                          Re-run
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(activeDoc.id)}
                        className="inline-flex items-center p-1.5 rounded-lg border border-paper-300 dark:border-stone-700 text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete guide"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Tag Management */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(activeDoc.tags || []).map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
                      >
                        {t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTagFromDoc(activeDoc, t)}
                          aria-label={`Remove ${t}`}
                          className="hover:text-rose-600"
                        >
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
                      className="w-24 bg-transparent text-[11px] text-stone-700 dark:text-stone-300 placeholder:text-stone-400 border-b border-dashed border-stone-300 dark:border-stone-700 focus:outline-none focus:border-emerald-600 px-1 py-0.5"
                    />
                  </div>

                  {/* Reader View Switcher */}
                  <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 p-0.5 bg-paper-100 dark:bg-stone-950">
                    {([
                      { id: 'guide', label: 'Structured Guide', icon: BookOpen },
                      { id: 'markdown', label: 'SKILL.md Editor', icon: FileCode2 },
                      { id: 'source', label: 'Source Excerpt', icon: FileText },
                    ] as const).map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setReaderView(tab.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                            readerView === tab.id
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
                </div>

                {/* Body */}
                <div className="p-5">
                  {readerView === 'guide' && (
                    <div className="space-y-5">
                      {activeDoc.overview && (
                        <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300 bg-paper-50 dark:bg-stone-950/60 border border-paper-200 dark:border-stone-800 rounded-xl p-4">
                          {activeDoc.overview}
                        </p>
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
                    </div>
                  )}

                  {readerView === 'markdown' && (
                    <div className="space-y-2">
                      <div className="text-xs text-stone-500 dark:text-stone-400">
                        Edit directly before copying or downloading as <span className="font-mono">SKILL.md</span>. Changes save automatically to SQLite.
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
                    <div className="space-y-2">
                      <div className="text-xs text-stone-500 dark:text-stone-400">
                        Sanitized plain-text excerpt captured from {activeDoc.sourceType === 'paste' ? 'manual paste' : activeDoc.url || 'the source page'}.
                      </div>
                      <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed rounded-xl border border-paper-200 dark:border-stone-800 bg-paper-50 dark:bg-stone-950 p-4 text-stone-700 dark:text-stone-300 max-h-[480px] overflow-y-auto">
                        {activeDoc.sourceExcerpt || 'No source excerpt saved for this guide.'}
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
  );
};
