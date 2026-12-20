import React, { useMemo, useState } from 'react';
import { Project, ProjectIdea } from '../types/project';
import { generateIdeasWithAI } from '../services/geminiService';
import { OllamaConfig } from '../services/ollamaService';
import {
  WebImageCandidate,
  deriveFallbackImageQuery,
  sanitizeExternalLink,
  sanitizeIdeaImageUrl,
  searchInternetImagesClient,
} from '../services/webIdeasService';
import {
  ExternalLink,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { ToastTone } from './FeedbackUI';

interface IdeasAndImagesPanelProps {
  project: Project;
  ollamaConfig?: OllamaConfig;
  onUpdateIdeas: (ideas: ProjectIdea[]) => void;
  onRefineWithIdea?: (idea: ProjectIdea) => void;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

const MAX_LOCAL_IMAGE_DATA_URL_BYTES = 1_500_000;

export const IdeasAndImagesPanel: React.FC<IdeasAndImagesPanelProps> = ({
  project,
  ollamaConfig,
  onUpdateIdeas,
  onRefineWithIdea,
  onNotify,
}) => {
  const [aiPrompt, setAiPrompt] = useState('');
  const [includeWebImages, setIncludeWebImages] = useState(true);
  const [ideaCount, setIdeaCount] = useState<number>(3);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [webSearchQuery, setWebSearchQuery] = useState(() =>
    deriveFallbackImageQuery(project.name, project.category),
  );
  const [isSearchingWeb, setIsSearchingWeb] = useState(false);
  const [webCandidates, setWebCandidates] = useState<WebImageCandidate[]>([]);
  const [webSearchError, setWebSearchError] = useState<string | null>(null);

  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [customTags, setCustomTags] = useState('');

  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [brokenImgIds, setBrokenImgIds] = useState<Record<string, boolean>>({});

  const ideas = project.ideas || [];
  const activeEngineLabel = ollamaConfig?.engine === 'ollama'
    ? `Local Ollama (${ollamaConfig.selectedModel || 'Configure model'})`
    : 'Cloud AI + Web Search';

  const quickPrompts = useMemo(() => {
    const cat = (project.category || '').toLowerCase();
    if (cat.includes('pond') || cat.includes('water')) {
      return [
        'Natural rock waterfall & bog filter',
        'Wildlife pebble beach & marginal plants',
        'Subtle low-voltage underwater lighting',
      ];
    }
    if (cat.includes('solar') || cat.includes('energy')) {
      return [
        'Shaded pergola solar canopy array',
        'Clean ventilated battery wall rack',
        'Off-grid tool charging workstation',
      ];
    }
    if (cat.includes('garden') || cat.includes('greenhouse')) {
      return [
        'Raised cedar beds with trellises',
        'Drip irrigation & gravel walkways',
        'Passive solar cold-frame & potting bench',
      ];
    }
    return [
      'Modular storage & ergonomic layout',
      'Weather-resistant outdoor finishes & overhangs',
      'Integrated rainwater, solar, or ambient lighting',
    ];
  }, [project.category]);

  const handleGenerateAiIdeas = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setGenError(null);
    try {
      const res = await generateIdeasWithAI(
        {
          project,
          prompt: aiPrompt.trim() || quickPrompts[0],
          count: ideaCount,
          includeImages: includeWebImages,
        },
        ollamaConfig,
      );
      if (res.ideas.length === 0) {
        setGenError('No ideas were returned. Try a more descriptive prompt.');
        return;
      }
      onUpdateIdeas([...res.ideas, ...ideas]);
      setAiPrompt('');
      onNotify?.(
        `Added ${res.ideas.length} AI idea${res.ideas.length === 1 ? '' : 's'}${includeWebImages ? ' with web images' : ''}.`,
        'success',
        'Ideas Added',
      );
    } catch (err: unknown) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate ideas right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSearchWebPhotos = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = webSearchQuery.trim() || deriveFallbackImageQuery(project.name, project.category);
    setIsSearchingWeb(true);
    setWebSearchError(null);
    try {
      const hits = await searchInternetImagesClient(q, 8);
      setWebCandidates(hits);
      if (hits.length === 0) {
        setWebSearchError(`No internet photos matched "${q}". Try shorter 1–2 word keywords.`);
      }
    } catch (err: unknown) {
      setWebSearchError(err instanceof Error ? err.message : 'Unable to search web images right now.');
    } finally {
      setIsSearchingWeb(false);
    }
  };

  const handleAddCandidateAsIdea = (hit: WebImageCandidate) => {
    const created: ProjectIdea = {
      id: `idea_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: hit.title || 'Web Visual Reference',
      description: `Reference photo sourced online for "${hit.queryUsed}".`,
      imageUrl: hit.imageUrl,
      sourceUrl: hit.sourceUrl,
      credit: hit.credit,
      searchQuery: hit.queryUsed,
      source: 'ai-web',
      tags: [project.category, ...hit.queryUsed.split(/\s+/).slice(0, 2)].filter(Boolean),
      createdAt: new Date().toISOString(),
    };
    onUpdateIdeas([created, ...ideas]);
    onNotify?.(`Added "${created.title}" to project ideas.`, 'success', 'Reference Saved');
  };

  const handleSwapIdeaImage = async (idea: ProjectIdea) => {
    const query = (idea.searchQuery || idea.title || deriveFallbackImageQuery(project.name, project.category)).trim();
    setSwappingId(idea.id);
    try {
      const hits = await searchInternetImagesClient(query, 8);
      if (hits.length === 0) {
        onNotify?.(`No alternate web photos found for "${query}".`, 'info');
        return;
      }
      const next = hits.find((h) => h.imageUrl !== idea.imageUrl) || hits[0];
      setBrokenImgIds((prev) => ({ ...prev, [idea.id]: false }));
      onUpdateIdeas(
        ideas.map((it) =>
          it.id === idea.id
            ? {
                ...it,
                imageUrl: next.imageUrl,
                sourceUrl: next.sourceUrl,
                credit: next.credit,
                searchQuery: next.queryUsed,
              }
            : it,
        ),
      );
    } catch {
      onNotify?.('Could not reach web image search right now.', 'error');
    } finally {
      setSwappingId(null);
    }
  };

  const handleUploadCustomImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('Please select an image file (PNG, JPG, WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url || url.length > MAX_LOCAL_IMAGE_DATA_URL_BYTES) {
        onNotify?.('Image is too large for inline storage. Pick an image under 1 MB or paste a web URL.', 'error');
        return;
      }
      setCustomImageUrl(url);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCustomIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    const safeImg = sanitizeIdeaImageUrl(customImageUrl);
    if (customImageUrl.trim() && !safeImg) {
      onNotify?.('Enter a valid http:// or https:// image URL.', 'error');
      return;
    }
    const tags = customTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);

    const created: ProjectIdea = {
      id: `idea_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: customTitle.trim(),
      description: customDesc.trim() || 'Custom design idea and reference.',
      imageUrl: safeImg,
      source: 'user',
      tags: tags.length > 0 ? tags : [project.category || 'Idea'],
      createdAt: new Date().toISOString(),
    };
    onUpdateIdeas([created, ...ideas]);
    setCustomTitle('');
    setCustomDesc('');
    setCustomImageUrl('');
    setCustomTags('');
    setShowAddDrawer(false);
    onNotify?.(`Added "${created.title}" to Ideas & Images.`, 'success', 'Idea Saved');
  };

  const handleDeleteIdea = (id: string) => {
    onUpdateIdeas(ideas.filter((it) => it.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* AI Idea & Web Image Studio Header */}
      <div className="bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>AI Ideas &amp; Web Image Studio</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
              Ask AI to brainstorm design concepts and pull matching real photos from the internet, or save your own moodboard references.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700">
              {activeEngineLabel}
            </span>
            <button
              type="button"
              onClick={() => setShowAddDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors"
            >
              {showAddDrawer ? <X className="w-3.5 h-3.5" /> : <ImagePlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />}
              <span>{showAddDrawer ? 'Close Web Search / Custom' : 'Browse Web Photos / Add'}</span>
            </button>
          </div>
        </div>

        {/* AI Generator Form */}
        <form onSubmit={handleGenerateAiIdeas} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Pergola privacy lattice, rainwater planter edge, solar tool wall..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-all shrink-0"
            >
              {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              <span>{isGenerating ? 'Pulling Ideas & Images…' : 'Generate Ideas & Pull Images'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap text-[11px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-stone-500 dark:text-stone-400">Prompts:</span>
              {quickPrompts.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setAiPrompt(chip)}
                  className="px-2 py-0.5 rounded-md bg-paper-100 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={includeWebImages}
                  onChange={(e) => setIncludeWebImages(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                <span>Pull photos from internet</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                <span>Count:</span>
                <select
                  value={ideaCount}
                  onChange={(e) => setIdeaCount(Number(e.target.value))}
                  aria-label="Number of ideas to generate"
                  className="px-1.5 py-0.5 rounded bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200"
                >
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                </select>
              </label>
            </div>
          </div>

          {genError && (
            <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg px-3 py-2">
              {genError}
            </p>
          )}
        </form>
      </div>

      {/* Expandable Web Image Browser & Custom Idea Drawer */}
      {showAddDrawer && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm">
          {/* Live Internet Photo Finder */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Search Real Photos Online (Wikimedia Commons)</span>
            </h3>
            <form onSubmit={handleSearchWebPhotos} className="flex gap-2">
              <input
                type="text"
                value={webSearchQuery}
                onChange={(e) => setWebSearchQuery(e.target.value)}
                placeholder="e.g. cedar pergola, koi pond, solar panels..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
              />
              <button
                type="submit"
                disabled={isSearchingWeb}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {isSearchingWeb ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Search Web</span>
              </button>
            </form>

            {webSearchError && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300">{webSearchError}</p>
            )}

            {webCandidates.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
                {webCandidates.map((hit, idx) => (
                  <div
                    key={`${hit.imageUrl}-${idx}`}
                    className="group relative rounded-lg overflow-hidden border border-paper-300 dark:border-stone-700 bg-paper-100 dark:bg-stone-900"
                  >
                    <img
                      src={hit.imageUrl}
                      alt={hit.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                      loading="lazy"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCandidateAsIdea(hit)}
                      className="w-full py-1 px-1.5 text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span className="truncate">Add Photo</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom Idea / Paste Image URL */}
          <form onSubmit={handleSaveCustomIdea} className="space-y-3 border-t lg:border-t-0 lg:border-l border-paper-300 dark:border-stone-800 pt-4 lg:pt-0 lg:pl-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Add Custom Idea or Image Link</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Idea title *"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
              />
              <input
                type="text"
                placeholder="Tags (comma-separated)"
                value={customTags}
                onChange={(e) => setCustomTags(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Notes on how this idea fits your build..."
              value={customDesc}
              onChange={(e) => setCustomDesc(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
            />
            <div className="flex items-center gap-2">
              <input
                type="url"
                placeholder="Paste image URL (https://...)"
                value={customImageUrl.startsWith('data:') ? '' : customImageUrl}
                onChange={(e) => setCustomImageUrl(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
              />
              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-paper-200/80 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input type="file" accept="image/*" onChange={handleUploadCustomImage} className="hidden" />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!customTitle.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Idea</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Saved Ideas & Images Grid */}
      {ideas.length === 0 ? (
        <div className="bg-paper-50 dark:bg-stone-850/70 border border-dashed border-paper-300 dark:border-stone-700 rounded-2xl p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl mx-auto bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">No ideas or visual references saved yet</h3>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 max-w-md mx-auto">
              Use the generator bar above to ask AI for design ideas and pull matching real photos from the internet, or add your own reference links.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ideas.map((idea) => {
            const safeImg = sanitizeIdeaImageUrl(idea.imageUrl);
            const showFallbackVisual = !safeImg || brokenImgIds[idea.id];
            const safeLink = sanitizeExternalLink(idea.sourceUrl);
            return (
              <article
                key={idea.id}
                className="group flex flex-col bg-paper-50 dark:bg-stone-850 border border-paper-300 dark:border-stone-800 rounded-2xl overflow-hidden shadow-sm hover:border-emerald-500/60 transition-all"
              >
                <div className="relative h-48 bg-paper-200 dark:bg-stone-900 overflow-hidden">
                  {showFallbackVisual ? (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-500/10 via-teal-500/10 to-amber-500/10 text-stone-500 dark:text-stone-400 p-4 text-center">
                      <Lightbulb className="w-7 h-7 text-amber-600 dark:text-amber-400" />
                      <span className="text-[11px] font-medium">No image attached — click Swap Photo to fetch one online</span>
                    </div>
                  ) : (
                    <img
                      src={safeImg}
                      alt={idea.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={() => setBrokenImgIds((prev) => ({ ...prev, [idea.id]: true }))}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleSwapIdeaImage(idea)}
                      disabled={swappingId === idea.id}
                      title="Pull another internet image for this idea"
                      className="px-2 py-1 rounded-lg bg-black/65 hover:bg-black/85 text-white text-[10px] font-medium inline-flex items-center gap-1 backdrop-blur-xs"
                    >
                      {swappingId === idea.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>Swap Photo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteIdea(idea.id)}
                      title="Remove idea"
                      aria-label={`Delete ${idea.title}`}
                      className="p-1.5 rounded-lg bg-black/65 hover:bg-rose-600 text-white backdrop-blur-xs transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap gap-1 pointer-events-none">
                    {(idea.tags || []).slice(0, 4).map((tag, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full text-stone-100 border border-white/10"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <h3 className="font-bold text-stone-900 dark:text-stone-100 text-xs sm:text-sm leading-snug">
                      {idea.title}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                      {idea.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-paper-200 dark:border-stone-800 flex items-center justify-between gap-2 text-[10px] text-stone-500 dark:text-stone-400">
                    <div className="min-w-0 truncate">
                      {safeLink ? (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:underline truncate"
                          title={idea.credit || safeLink}
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{idea.credit || 'Web source'}</span>
                        </a>
                      ) : (
                        <span>{idea.source === 'user' ? 'Saved by you' : 'Design concept'}</span>
                      )}
                    </div>

                    {onRefineWithIdea && (
                      <button
                        type="button"
                        onClick={() => onRefineWithIdea(idea)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/60 shrink-0 transition-colors"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Apply to Plan</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
