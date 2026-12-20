import React, { useState, useEffect } from 'react';
import { GenerateProjectParams } from '../services/geminiService';
import {
  X,
  Sparkles,
  MapPin,
  Clock,
  Compass,
  Layers,
  Wrench,
  Droplet,
  Search,
  CheckCircle2,
  Loader2,
  Wand2,
  Sun,
  Cpu
} from 'lucide-react';

import { PROJECT_TEMPLATES, ProjectTemplateDefinition } from '../services/projectTemplatesService';
import { detectRegionWithGps, lookupLocationByName } from '../services/regionService';
import { OllamaConfig } from '../services/ollamaService';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (params: GenerateProjectParams) => Promise<void>;
  onCreateFromTemplate?: (template: ProjectTemplateDefinition, overrides: { location: string; timezone: string; hemisphere: 'Northern' | 'Southern'; includeBudget?: boolean }) => Promise<void> | void;
  isGenerating: boolean;
  ollamaConfig?: OllamaConfig;
  onUpdateOllamaConfig?: (next: OllamaConfig) => void;
  onOpenOllamaSettings?: () => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onCreateFromTemplate,
  isGenerating,
  ollamaConfig,
  onUpdateOllamaConfig,
  onOpenOllamaSettings,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Carpentry & Workshop');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [timezone, setTimezone] = useState('');
  const [hemisphere, setHemisphere] = useState<'Northern' | 'Southern'>('Northern');
  const [dimensions, setDimensions] = useState('12 ft x 16 ft');
  const [environmentConditions, setEnvironmentConditions] = useState('Outdoor / Workshop site');
  const [primaryMedium, setPrimaryMedium] = useState('Timber, hardware, electrical');
  const [includeBudget, setIncludeBudget] = useState(true);
  const [generationStep, setGenerationStep] = useState(0);
  const [isLocating, setIsLocating] = useState(false);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setTimezone(detectedTz);

      const southernTimezones = ['Africa/Johannesburg', 'Australia', 'America/Sao_Paulo', 'America/Buenos_Aires', 'Pacific/Auckland', 'Africa/Cape_Town'];
      const isSouth = southernTimezones.some(tz => detectedTz.includes(tz));
      setHemisphere(isSouth ? 'Southern' : 'Northern');

      const city = detectedTz.split('/').pop()?.replace(/_/g, ' ') || 'Local Climate';
      setLocation(city);
    } catch {
      setTimezone('UTC');
      setHemisphere('Northern');
      setLocation('Local Region');
    }
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isGenerating) {
      setGenerationStep(1);
      interval = setInterval(() => {
        setGenerationStep((prev) => (prev < 4 ? prev + 1 : prev));
      }, 2200);
    } else {
      setGenerationStep(0);
    }
    return () => clearInterval(interval);
  }, [isGenerating]);

  if (!isOpen) return null;

  const handleApplyTemplate = (tmpl: ProjectTemplateDefinition) => {
    setName(tmpl.name);
    setCategory(tmpl.category);
    setDescription(tmpl.description);
    setDimensions(tmpl.dimensions);
    setEnvironmentConditions(tmpl.environmentConditions);
    setPrimaryMedium(tmpl.primaryMedium);
  };

  const handleDetectLocation = async () => {
    setLocationError(null);
    setIsLocating(true);
    try {
      const result = await detectRegionWithGps();
      setHemisphere(result.latitude < 0 ? 'Southern' : 'Northern');
      setLocation(result.label || result.city || result.countryName || `${result.latitude.toFixed(2)}, ${result.longitude.toFixed(2)}`);
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) setTimezone(tz);
      } catch {
        // Keep existing timezone if browser cannot detect one
      }
    } catch (err: unknown) {
      setLocationError(err instanceof Error ? err.message : 'Unable to detect your location. Try searching by city name.');
    } finally {
      setIsLocating(false);
    }
  };

  const handleFindLocation = async () => {
    setLocationError(null);
    setIsSearchingLocation(true);
    try {
      const result = await lookupLocationByName(location);
      setLocation(result.label || result.city);
      setHemisphere(result.hemisphere);
      if (result.timezone) setTimezone(result.timezone);
    } catch (err: unknown) {
      setLocationError(err instanceof Error ? err.message : 'No matching location found.');
    } finally {
      setIsSearchingLocation(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) return;

    await onSubmit({
      name,
      category,
      description,
      location: location || 'Local Area',
      timezone: timezone || 'UTC',
      hemisphere,
      dimensions,
      environmentConditions,
      primaryMedium,
      includeBudget,
    });
  };

  const stepsText = [
    'Connecting to Model Context Protocol (MCP) server & Rig.rs agent...',
    'Performing multi-engine web search for technical standards & citations...',
    `Calculating seasonal timelines & weather-dependent constraints (${hemisphere} hemisphere)...`,
    'Synthesizing components inventory, bill of materials, and phased guide...',
    'Persisting into relational SQLite database...'
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">Create New Project Plan</h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Rig.rs agent researches any engineering, crafting, outdoor, or biological project
              </p>
            </div>
          </div>
          {!isGenerating && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Loading Overlay */}
        {isGenerating ? (
          <div className="p-8 sm:p-12 text-center flex flex-col items-center justify-center space-y-6">
            <div className="relative">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/40 flex items-center justify-center animate-pulse">
                <Loader2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 animate-spin" />
              </div>
              <Cpu className="w-5 h-5 text-amber-600 dark:text-amber-400 absolute -top-1 -right-1 animate-bounce" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">Synthesizing Project Specifications</h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 max-w-sm mx-auto">
                MCP server is querying multi-engine technical data, verified citations, and weather constraints.
              </p>
            </div>

            <div className="w-full max-w-md bg-paper-100 dark:bg-stone-800/80 rounded-xl p-4 border border-paper-300 dark:border-stone-700/80 text-left space-y-2.5">
              {stepsText.map((step, idx) => {
                const isPassed = generationStep > idx;
                const isCurrent = generationStep === idx;
                return (
                  <div key={idx} className="flex items-center gap-2.5 text-xs">
                    {isPassed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : isCurrent ? (
                      <Loader2 className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin shrink-0" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-stone-400 dark:border-stone-600 shrink-0" />
                    )}
                    <span className={isCurrent ? 'text-amber-800 dark:text-amber-300 font-medium' : isPassed ? 'text-stone-800 dark:text-stone-300' : 'text-stone-500 dark:text-stone-400'}>
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            {ollamaConfig && onUpdateOllamaConfig && (
              <div className="flex items-center justify-between gap-3 flex-wrap px-3 py-2.5 rounded-xl bg-paper-100/80 dark:bg-stone-850/60 border border-paper-300 dark:border-stone-750">
                <div className="flex items-center gap-2 min-w-0">
                  <Cpu className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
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

            {/* Curated Project Templates (Instant Start or AI Preset) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="text-xs font-semibold text-stone-800 dark:text-stone-300 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Starter Project Templates
                </label>
                <span className="text-[10px] text-stone-500 dark:text-stone-400">
                  Launch instantly or load into AI form
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PROJECT_TEMPLATES.map((tmpl) => (
                  <div
                    key={tmpl.id}
                    className="p-2.5 rounded-xl bg-white dark:bg-stone-800/70 border border-paper-300 dark:border-stone-700/80 hover:border-emerald-500/60 transition-all text-xs flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-semibold text-stone-800 dark:text-stone-200 truncate">
                          {tmpl.name}
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-paper-200/80 dark:bg-stone-750 text-stone-600 dark:text-stone-300 shrink-0">
                          {tmpl.badge}
                        </span>
                      </div>
                      <div className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">
                        {tmpl.components.length} components · {tmpl.materials.length} materials · {tmpl.risks.length} risks
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-paper-200 dark:border-stone-700/60">
                      {onCreateFromTemplate && (
                        <button
                          type="button"
                          onClick={() =>
                            onCreateFromTemplate(tmpl, {
                              location: location || 'Local Climate',
                              timezone: timezone || 'UTC',
                              hemisphere,
                              includeBudget,
                            })
                          }
                          className="flex-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold transition-colors"
                        >
                          Use Template
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleApplyTemplate(tmpl)}
                        className="px-2 py-1 rounded-lg bg-paper-100 hover:bg-paper-200 dark:bg-stone-750 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-[10px] font-medium transition-colors"
                      >
                        Fill AI
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Basic Info: Title & Domain Category */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-stone-800 dark:text-stone-300 mb-1">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Timber Frame Woodworking Shed or Solar Microgrid"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-800 dark:text-stone-300 mb-1">
                  Domain / Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                >
                  <option value="Carpentry & Workshop">Carpentry &amp; Workshop</option>
                  <option value="Renewable Energy & Solar">Renewable Energy &amp; Solar</option>
                  <option value="Rainwater & Greywater">Rainwater &amp; Greywater</option>
                  <option value="Pond & Water Feature">Pond &amp; Water Feature</option>
                  <option value="Garden & Agriculture">Garden &amp; Agriculture</option>
                  <option value="Greenhouse & Microclimate">Greenhouse &amp; Microclimate</option>
                  <option value="Home Automation & IoT">Home Automation &amp; IoT</option>
                  <option value="Custom Maker & Engineering">Custom Maker &amp; Engineering</option>
                </select>
              </div>
            </div>

            {/* Detailed Description */}
            <div>
              <label className="block text-xs font-medium text-stone-800 dark:text-stone-300 mb-1">
                Project Vision &amp; Scope *
              </label>
              <textarea
                required
                rows={3}
                placeholder="Describe what you plan to build or create, operational requirements, materials preferences, and constraints..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
              />
            </div>

            {/* Location & Timezone (For Seasonal Weather Awareness) */}
            <div className="bg-paper-100/80 dark:bg-stone-850/60 p-3.5 rounded-xl border border-paper-300 dark:border-stone-750 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200">
                  <Compass className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Geographic Context &amp; Seasonal Timezone</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDetectLocation()}
                  disabled={isLocating || isSearchingLocation}
                  className="text-[11px] text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 font-medium flex items-center gap-1 disabled:opacity-50"
                >
                  {isLocating ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <MapPin className="w-3 h-3" />
                  )}
                  {isLocating ? 'Detecting…' : 'Auto-Detect GPS'}
                </button>
              </div>

              {locationError && (
                <p role="alert" className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  {locationError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-stone-600 dark:text-stone-400 mb-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-stone-500 dark:text-stone-400" />
                    Location
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="e.g. London or Cape Town"
                      value={location}
                      onChange={(e) => {
                        setLocation(e.target.value);
                        if (locationError) setLocationError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleFindLocation();
                        }
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handleFindLocation()}
                      disabled={isSearchingLocation || isLocating || location.trim().length < 2}
                      title="Look up city timezone and hemisphere"
                      className="px-2 py-1.5 rounded-lg bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-[11px] font-medium flex items-center gap-1 shrink-0 disabled:opacity-50"
                    >
                      {isSearchingLocation ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Search className="w-3 h-3" />
                      )}
                      <span>Find</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-stone-600 dark:text-stone-400 mb-1 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-stone-500 dark:text-stone-400" />
                    Timezone
                  </label>
                  <input
                    type="text"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                    Hemisphere (Reverses Seasons)
                  </label>
                  <div className="flex rounded-lg overflow-hidden border border-paper-300 dark:border-stone-700 text-xs">
                    <button
                      type="button"
                      onClick={() => setHemisphere('Northern')}
                      className={`flex-1 py-1.5 text-center transition-colors ${
                        hemisphere === 'Northern'
                          ? 'bg-sky-600 text-white font-medium'
                          : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      North (US/EU)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHemisphere('Southern')}
                      className={`flex-1 py-1.5 text-center transition-colors ${
                        hemisphere === 'Southern'
                          ? 'bg-amber-600 text-white font-medium'
                          : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      South (ZA/AU)
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Dimensions, Space & Primary Medium */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-stone-800 dark:text-stone-300 mb-1 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Dimensions / Scale
                </label>
                <input
                  type="text"
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  placeholder="e.g. 12x16 ft or 5kW capacity"
                  className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-stone-800 dark:text-stone-300 mb-1 flex items-center gap-1">
                  <Wrench className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Environment / Conditions
                </label>
                <input
                  type="text"
                  value={environmentConditions}
                  onChange={(e) => setEnvironmentConditions(e.target.value)}
                  placeholder="e.g. Outdoor pad, unheated shed, full sun"
                  className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-stone-800 dark:text-stone-300 mb-1 flex items-center gap-1">
                  <Droplet className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  Primary Medium / Substrate
                </label>
                <input
                  type="text"
                  value={primaryMedium}
                  onChange={(e) => setPrimaryMedium(e.target.value)}
                  placeholder="e.g. Timber, solar PV, freshwater, loam"
                  className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Optional Costing / Budget Toggle */}
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-paper-100/80 dark:bg-stone-850/60 border border-paper-300 dark:border-stone-750 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={includeBudget}
                onChange={(e) => setIncludeBudget(e.target.checked)}
                className="mt-0.5 rounded accent-emerald-600"
              />
              <div>
                <span className="font-semibold text-stone-900 dark:text-stone-100 block">
                  Include Budget &amp; Cost Tracking (optional)
                </span>
                <span className="text-[11px] text-stone-600 dark:text-stone-400">
                  {includeBudget
                    ? 'Generates estimated material pricing and enables the Budget & Expense tracker.'
                    : 'Materials & quantities checklist only — hides prices, budgets, and expense tracking.'}
                </span>
              </div>
            </label>

            {/* MCP & Rig.rs Banner */}
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-3 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
              <Search className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">Rig.rs &amp; MCP Multi-Engine Search Active:</span> The agent will consult Google Search and web visual references to synthesize a project blueprint with verified citations, internet photos, and seasonal schedules.
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="pt-3 border-t border-paper-300 dark:border-stone-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim() || !description.trim()}
                className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-medium text-xs px-5 py-2.5 rounded-xl shadow-md shadow-emerald-600/20 dark:shadow-emerald-950/50 transition-all hover:scale-[1.01]"
              >
                <Sparkles className="w-4 h-4" />
                Generate Project Blueprint
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
