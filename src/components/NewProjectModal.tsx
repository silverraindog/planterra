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

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (params: GenerateProjectParams) => Promise<void>;
  isGenerating: boolean;
}

const TEMPLATES = [
  {
    name: 'Timber Frame Workshop & Storage Shed',
    category: 'Carpentry & Workshop',
    description: 'A 12x16 ft insulated timber-frame workshop with heavy-duty workbench, dust extraction ducting, French cleat tool walls, and weather-sealed double doors.',
    dimensions: '12 ft x 16 ft (192 sq ft footprint, 10 ft ridge height)',
    environmentConditions: 'Outdoor gravel pad footer / partially shaded site',
    primaryMedium: 'Rough-sawn Douglas Fir, 2x6 framing, galvanized hardware'
  },
  {
    name: 'Off-Grid 5kW Solar & LiFePO4 Battery Setup',
    category: 'Renewable Energy & Solar',
    description: 'Ground-mounted 5kW bifacial photovoltaic array connected to an MPPT hybrid inverter and 48V 200Ah lithium iron phosphate battery bank for independent workshop power.',
    dimensions: '12 panels (approx. 24 ft x 12 ft ground rack footprint)',
    environmentConditions: 'Full Sun (unobstructed southern/northern sky view)',
    primaryMedium: 'Anodized aluminum racking, copper wiring, LiFePO4 cells'
  },
  {
    name: 'Rainwater Harvesting & Multi-Stage Filtration',
    category: 'Rainwater & Greywater',
    description: 'A 1,500-gallon gravity-fed roof catchment system with first-flush diverter, vortex pre-filter, sediment cascade, and 12V pressure pump for irrigation and workshop supply.',
    dimensions: '3x 500-gallon food-grade IBC totes on reinforced cinder block plinth',
    environmentConditions: 'Sheltered north/south wall adjacent to roof guttering',
    primaryMedium: 'Food-grade polyethylene tanks, 3-inch PVC piping, sediment filters'
  },
  {
    name: 'Natural Wildlife Ecosystem Pond & Bog',
    category: 'Pond & Water Feature',
    description: 'A 14x20 ft natural pond with rock waterfall aeration, multi-tier marginal bog shelves, and shallow pebble beach to support local biodiversity.',
    dimensions: '14 ft x 20 ft, depth graduated from 6 in to 32 in',
    environmentConditions: 'Partial Shade (4-6 hours direct sun)',
    primaryMedium: '45-mil EPDM membrane, granite coping boulders, aquatic compost'
  },
  {
    name: 'Permaculture Raised Bed Kitchen Guild',
    category: 'Garden & Agriculture',
    description: 'Modular cedar raised beds utilizing companion planting guilds with automated drip irrigation, organic composting, and vertical trellis netting.',
    dimensions: '4 beds @ 4x8 ft each (128 sq ft total)',
    environmentConditions: 'Full Sun (6+ hours)',
    primaryMedium: 'Aged cedar timber, organic worm compost, rich loam'
  },
  {
    name: 'Automated Aquaponics & Indoor Grow Microclimate',
    category: 'Custom Maker & Engineering',
    description: 'Closed-loop flood-and-drain aquaponics system pairing tilapia/carp tank with expanded clay pebble grow beds, siphon plumbing, and full-spectrum LED lighting.',
    dimensions: '8 ft x 4 ft indoor / greenhouse footprint',
    environmentConditions: 'Insulated indoor space or unheated greenhouse (18-24°C)',
    primaryMedium: 'HDPE reservoir tanks, expanded clay hydroton, bell siphon plumbing'
  }
];

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isGenerating,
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
  const [generationStep, setGenerationStep] = useState(0);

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

  const handleApplyTemplate = (tmpl: typeof TEMPLATES[0]) => {
    setName(tmpl.name);
    setCategory(tmpl.category);
    setDescription(tmpl.description);
    setDimensions(tmpl.dimensions);
    setEnvironmentConditions(tmpl.environmentConditions);
    setPrimaryMedium(tmpl.primaryMedium);
  };

  const handleDetectLocation = () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const detectedHemisphere = lat < 0 ? 'Southern' : 'Northern';
          setHemisphere(detectedHemisphere);
          setLocation(`Lat: ${lat.toFixed(2)}, Lon: ${pos.coords.longitude.toFixed(2)} (${detectedHemisphere})`);
        },
        () => {}
      );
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
            {/* Quick Inspiration Presets across domains */}
            <div>
              <label className="text-xs font-semibold text-stone-800 dark:text-stone-300 mb-2 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Inspiration Presets (Any Domain / Ambiguous)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TEMPLATES.map((tmpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyTemplate(tmpl)}
                    className="p-2.5 text-left rounded-xl bg-white hover:bg-paper-100 dark:bg-stone-800/70 dark:hover:bg-stone-700/70 border border-paper-300 dark:border-stone-700/80 hover:border-emerald-500/60 transition-all text-xs group"
                  >
                    <div className="font-semibold text-stone-800 dark:text-stone-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 truncate">
                      {tmpl.name}
                    </div>
                    <div className="text-[10px] text-stone-600 dark:text-stone-400 mt-0.5 truncate">{tmpl.category}</div>
                  </button>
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
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200">
                  <Compass className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Geographic Context &amp; Seasonal Timezone</span>
                </div>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  className="text-[11px] text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 font-medium flex items-center gap-1"
                >
                  <MapPin className="w-3 h-3" />
                  Auto-Detect GPS
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-stone-600 dark:text-stone-400 mb-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-stone-500 dark:text-stone-400" />
                    Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. London or Johannesburg"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-500"
                  />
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

            {/* MCP & Rig.rs Banner */}
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-3 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
              <Search className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">Rig.rs &amp; MCP Multi-Engine Search Active:</span> The agent will consult Google Search and technical domain databases to synthesize a project blueprint with verified citations and seasonal schedules.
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
