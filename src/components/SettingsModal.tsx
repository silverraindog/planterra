import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Globe,
  LocateFixed,
  Moon,
  Package,
  RefreshCw,
  Server,
  Settings,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { CurrencyCode, SUPPORTED_CURRENCIES, getCurrencyMeta, isSupportedCurrency } from '../types/project';
import { formatMoney } from '../services/currencyService';
import {
  RegionPreferences,
  ResolvedRegion,
  SUPPORTED_COUNTRIES,
  detectRegionWithGps,
  getCountryInfo,
} from '../services/regionService';
import {
  APP_VERSION,
  GitHubLatestRelease,
  fetchLatestGitHubRelease,
  formatAssetSize,
  getGitHubUrls,
  normalizeGitHubRepo,
} from '../services/githubService';
import {
  DEFAULT_OLLAMA_ENDPOINT,
  OllamaConfig,
  OllamaModelInfo,
  formatModelSize,
  getOllamaCorsCommand,
  normalizeOllamaEndpoint,
  queryOllamaModels,
} from '../services/ollamaService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  regionPrefs: RegionPreferences;
  resolvedRegion: ResolvedRegion;
  onUpdateRegionPrefs: (next: RegionPreferences) => void;
  onRedetectRegion: () => Promise<void>;
  isRedetectingRegion: boolean;
  activeProjectName?: string | null;
  activeProjectDisplayCurrency?: CurrencyCode | null;
  activeProjectUsesAppCurrency?: boolean;
  overriddenProjectCount: number;
  onResetActiveProjectCurrency?: () => void;
  onResetAllProjectsCurrency?: () => void;
  theme: 'dark' | 'light';
  onSetTheme: (next: 'dark' | 'light') => void;
  githubRepo: string;
  onUpdateGitHubRepo: (repo: string) => void;
  ollamaConfig: OllamaConfig;
  onUpdateOllamaConfig: (next: OllamaConfig) => void;
  ollamaModels: OllamaModelInfo[];
  onOllamaModelsLoaded: (models: OllamaModelInfo[]) => void;
  initialSection?: 'region' | 'ollama' | 'github';
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  regionPrefs,
  resolvedRegion,
  onUpdateRegionPrefs,
  onRedetectRegion,
  isRedetectingRegion,
  activeProjectName,
  activeProjectDisplayCurrency,
  activeProjectUsesAppCurrency = true,
  overriddenProjectCount,
  onResetActiveProjectCurrency,
  onResetAllProjectsCurrency,
  theme,
  onSetTheme,
  githubRepo,
  onUpdateGitHubRepo,
  ollamaConfig,
  onUpdateOllamaConfig,
  ollamaModels,
  onOllamaModelsLoaded,
  initialSection,
}) => {
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [detectionError, setDetectionError] = useState<string | null>(null);
  const [ollamaInput, setOllamaInput] = useState(ollamaConfig.endpoint || DEFAULT_OLLAMA_ENDPOINT);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [ollamaNotice, setOllamaNotice] = useState<string | null>(null);
  const [copiedCors, setCopiedCors] = useState(false);
  const [manualModelInput, setManualModelInput] = useState(ollamaConfig.selectedModel || '');
  const [isQueryingOllama, setIsQueryingOllama] = useState(false);
  const [hasQueriedOllama, setHasQueriedOllama] = useState(ollamaModels.length > 0);
  const [repoInput, setRepoInput] = useState(githubRepo);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [badgeError, setBadgeError] = useState<{ release: boolean; ci: boolean }>({ release: false, ci: false });
  const [latestRelease, setLatestRelease] = useState<GitHubLatestRelease | null>(null);
  const [isCheckingRelease, setIsCheckingRelease] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const ollamaSectionRef = useRef<HTMLElement | null>(null);
  const githubSectionRef = useRef<HTMLElement | null>(null);
  const skipNextOllamaErrorResetRef = useRef(false);

  useEffect(() => {
    setOllamaInput(ollamaConfig.endpoint || DEFAULT_OLLAMA_ENDPOINT);
    if (skipNextOllamaErrorResetRef.current) {
      skipNextOllamaErrorResetRef.current = false;
      return;
    }
    setOllamaError(null);
    setOllamaNotice(null);
  }, [ollamaConfig.endpoint]);

  useEffect(() => {
    setManualModelInput(ollamaConfig.selectedModel || '');
  }, [ollamaConfig.selectedModel]);

  useEffect(() => {
    if (ollamaModels.length > 0) setHasQueriedOllama(true);
  }, [ollamaModels.length]);

  useEffect(() => {
    setRepoInput(githubRepo);
    setBadgeError({ release: false, ci: false });
    setLatestRelease(null);
    setReleaseError(null);
  }, [githubRepo]);

  useEffect(() => {
    if (!isOpen) return;
    setDetectionError(null);
    setOllamaError(null);
    setOllamaNotice(null);
    setCopiedCors(false);
    setRepoError(null);
    const targetRef =
      initialSection === 'github'
        ? githubSectionRef
        : initialSection === 'ollama'
          ? ollamaSectionRef
          : null;
    const timer = targetRef
      ? setTimeout(() => {
          targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60)
      : null;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, initialSection]);

  if (!isOpen) return null;

  const activeCurrencyMeta = getCurrencyMeta(resolvedRegion.currency);
  const previewAmount = formatMoney(1250.5, resolvedRegion.currency, { locale: resolvedRegion.locale });

  const handleSelectMode = (mode: 'auto' | 'manual') => {
    setDetectionError(null);
    if (mode === 'auto') {
      onUpdateRegionPrefs({ ...regionPrefs, mode: 'auto' });
      return;
    }
    const knownCountry = getCountryInfo(resolvedRegion.countryCode);
    onUpdateRegionPrefs({
      ...regionPrefs,
      mode: 'manual',
      manualCountryCode: knownCountry ? knownCountry.code : regionPrefs.manualCountryCode,
      manualCurrency: resolvedRegion.currency,
    });
  };

  const handleRedetect = async () => {
    setDetectionError(null);
    try {
      await onRedetectRegion();
    } catch (err: unknown) {
      setDetectionError(err instanceof Error ? err.message : 'Unable to refresh region detection.');
    }
  };

  const handleDetectGps = async () => {
    setDetectionError(null);
    setIsDetectingGps(true);
    try {
      const result = await detectRegionWithGps();
      const matched = getCountryInfo(result.countryCode);
      onUpdateRegionPrefs({
        ...regionPrefs,
        mode: 'auto',
        gpsCountryCode: result.countryCode,
        gpsCountryName: result.countryName,
        gpsLabel: result.label,
        manualCountryCode: matched ? matched.code : regionPrefs.manualCountryCode,
        manualCurrency: matched ? matched.currency : regionPrefs.manualCurrency,
      });
    } catch (err: unknown) {
      setDetectionError(err instanceof Error ? err.message : 'Could not detect your location.');
    } finally {
      setIsDetectingGps(false);
    }
  };

  const handleClearGps = () => {
    setDetectionError(null);
    const { gpsCountryCode: _c, gpsLabel: _l, gpsCountryName: _n, ...rest } = regionPrefs;
    onUpdateRegionPrefs({ ...rest, mode: 'auto' });
  };

  const handleCountryChange = (nextCode: string) => {
    const country = getCountryInfo(nextCode);
    if (!country) return;
    onUpdateRegionPrefs({
      ...regionPrefs,
      mode: 'manual',
      manualCountryCode: country.code,
      manualCurrency: country.currency,
    });
  };

  const handleCurrencyChange = (nextCurrency: string) => {
    if (!isSupportedCurrency(nextCurrency)) return;
    onUpdateRegionPrefs({
      ...regionPrefs,
      mode: 'manual',
      manualCurrency: nextCurrency,
    });
  };

  const showOverrideRow =
    (activeProjectName && !activeProjectUsesAppCurrency && activeProjectDisplayCurrency) ||
    overriddenProjectCount > 0;

  const ghUrls = getGitHubUrls(githubRepo);

  const corsCommand = getOllamaCorsCommand();

  const handleSaveOllamaEndpoint = (e: React.FormEvent) => {
    e.preventDefault();
    setOllamaError(null);
    setOllamaNotice(null);
    const trimmed = ollamaInput.trim();
    if (!trimmed) {
      onUpdateOllamaConfig({ endpoint: '', selectedModel: '' });
      onOllamaModelsLoaded([]);
      setHasQueriedOllama(false);
      return;
    }
    const normalized = normalizeOllamaEndpoint(trimmed);
    if (!normalized) {
      setOllamaError('Enter a valid http:// or https:// endpoint (for example: http://localhost:11434).');
      return;
    }
    const endpointChanged = normalized !== ollamaConfig.endpoint;
    onUpdateOllamaConfig({
      endpoint: normalized,
      selectedModel: endpointChanged ? '' : ollamaConfig.selectedModel,
    });
    if (endpointChanged) {
      onOllamaModelsLoaded([]);
      setHasQueriedOllama(false);
    }
    setOllamaInput(normalized);
  };

  const handleQueryOllamaModels = async () => {
    setOllamaError(null);
    setOllamaNotice(null);
    setCopiedCors(false);
    const candidate = ollamaInput.trim() || ollamaConfig.endpoint || DEFAULT_OLLAMA_ENDPOINT;
    const normalized = normalizeOllamaEndpoint(candidate);
    if (!normalized) {
      setOllamaError('Enter a valid http:// or https:// endpoint (for example: http://localhost:11434).');
      return;
    }
    const endpointChanged = normalized !== ollamaConfig.endpoint;
    const baseSelected = endpointChanged ? '' : ollamaConfig.selectedModel;
    if (endpointChanged || !ollamaConfig.endpoint) {
      skipNextOllamaErrorResetRef.current = true;
      onUpdateOllamaConfig({ endpoint: normalized, selectedModel: baseSelected });
    }
    setOllamaInput(normalized);
    setIsQueryingOllama(true);
    try {
      const result = await queryOllamaModels(normalized);
      onOllamaModelsLoaded(result.models);
      setHasQueriedOllama(true);
      setOllamaInput(result.endpoint);
      const stillExists = baseSelected && result.models.some((m) => m.name === baseSelected);
      const nextSelected = result.models.length > 0
        ? (stillExists ? baseSelected : result.models[0].name)
        : '';
      if (result.endpoint !== normalized || nextSelected !== baseSelected) {
        skipNextOllamaErrorResetRef.current = true;
        onUpdateOllamaConfig({ endpoint: result.endpoint, selectedModel: nextSelected });
      }
      const notes: string[] = [];
      if (result.usedFallbackHost) {
        notes.push(`Connected via ${result.endpoint} (saved as your active endpoint).`);
      }
      if (result.source === 'openai') {
        notes.push('Loaded models via the OpenAI-compatible /v1/models route.');
      }
      setOllamaNotice(notes.length > 0 ? notes.join(' ') : null);
    } catch (err: unknown) {
      onOllamaModelsLoaded([]);
      setHasQueriedOllama(false);
      setOllamaError(err instanceof Error ? err.message : 'Unable to query Ollama models.');
    } finally {
      setIsQueryingOllama(false);
    }
  };

  const handleSaveManualModel = (e: React.FormEvent) => {
    e.preventDefault();
    const modelName = manualModelInput.trim().slice(0, 200);
    if (!modelName) return;
    const normalized = normalizeOllamaEndpoint(ollamaInput.trim() || ollamaConfig.endpoint || DEFAULT_OLLAMA_ENDPOINT);
    if (!normalized) {
      setOllamaError('Enter a valid http:// or https:// endpoint before saving a model name.');
      return;
    }
    skipNextOllamaErrorResetRef.current = true;
    onUpdateOllamaConfig({ endpoint: normalized, selectedModel: modelName });
    setOllamaInput(normalized);
    setOllamaNotice(`Saved manual model "${modelName}".`);
  };

  const handleCopyCorsCommand = async () => {
    try {
      await navigator.clipboard.writeText(corsCommand);
      setCopiedCors(true);
      setTimeout(() => setCopiedCors(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted frames
    }
  };

  const handleClearOllama = () => {
    setOllamaInput(DEFAULT_OLLAMA_ENDPOINT);
    setManualModelInput('');
    setOllamaError(null);
    setOllamaNotice(null);
    setCopiedCors(false);
    setHasQueriedOllama(false);
    onOllamaModelsLoaded([]);
    onUpdateOllamaConfig({ endpoint: '', selectedModel: '' });
  };

  const handleSaveRepo = (e: React.FormEvent) => {
    e.preventDefault();
    setRepoError(null);
    if (!repoInput.trim()) {
      onUpdateGitHubRepo('');
      return;
    }
    const normalized = normalizeGitHubRepo(repoInput);
    if (!normalized) {
      setRepoError('Enter a valid owner/repo (for example: your-org/planterra).');
      return;
    }
    onUpdateGitHubRepo(normalized);
  };

  const handleCheckLatestRelease = async () => {
    if (!ghUrls) return;
    setIsCheckingRelease(true);
    setReleaseError(null);
    try {
      const data = await fetchLatestGitHubRelease(ghUrls.repo);
      setLatestRelease(data);
    } catch (err: unknown) {
      setLatestRelease(null);
      setReleaseError(err instanceof Error ? err.message : 'Unable to fetch latest release.');
    } finally {
      setIsCheckingRelease(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 shadow-2xl text-stone-900 dark:text-stone-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-paper-200 dark:border-stone-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
              <Settings className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="settings-modal-title" className="text-base font-bold tracking-tight truncate">
                Settings
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Region, appearance, local AI &amp; GitHub
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-paper-200/70 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {/* Country & Currency */}
          <section className="space-y-4" aria-labelledby="settings-region-heading">
            <div>
              <h3 id="settings-region-heading" className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Country &amp; Currency
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                Automatically display budgets in your local currency, or choose a country and currency manually.
              </p>
            </div>

            {/* Mode Segmented Control */}
            <div
              role="radiogroup"
              aria-label="Region detection mode"
              className="grid grid-cols-2 p-1 rounded-xl bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800 gap-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={regionPrefs.mode === 'auto'}
                onClick={() => handleSelectMode('auto')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  regionPrefs.mode === 'auto'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Auto-detect</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={regionPrefs.mode === 'manual'}
                onClick={() => handleSelectMode('manual')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  regionPrefs.mode === 'manual'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Manual</span>
              </button>
            </div>

            {/* Active Region Summary */}
            <div className="rounded-xl bg-paper-100/90 dark:bg-stone-950/60 border border-paper-200 dark:border-stone-800 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className="block text-[11px] text-stone-600 dark:text-stone-400">
                    {regionPrefs.mode === 'auto' ? 'Detected region' : 'Selected region'}
                  </span>
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 mt-0.5 truncate">
                    {resolvedRegion.countryName}
                    <span className="text-stone-500 dark:text-stone-400 font-normal">
                      {' '}({resolvedRegion.countryCode})
                    </span>
                  </p>
                  <p className="text-xs text-stone-700 dark:text-stone-300 mt-0.5">
                    {activeCurrencyMeta.code} — {activeCurrencyMeta.name} ({activeCurrencyMeta.symbol})
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="block text-[11px] text-stone-600 dark:text-stone-400">Format</span>
                  <span className="block text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {previewAmount}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-paper-200 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-400 flex items-center justify-between gap-2 flex-wrap">
                <span>{resolvedRegion.sourceDetail}</span>
                {resolvedRegion.currencyNote && (
                  <span className="text-stone-700 dark:text-stone-300">{resolvedRegion.currencyNote}</span>
                )}
              </div>

              {resolvedRegion.unsupportedLocalCurrency && (
                <div className="flex items-start gap-2 pt-2 border-t border-paper-200 dark:border-stone-800 text-[11px] text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {resolvedRegion.unsupportedLocalCurrency === 'local'
                      ? `Your country's local currency does not have live ECB conversion rates yet, so budgets default to ${resolvedRegion.currency}. Switch to Manual to pick another currency.`
                      : `${resolvedRegion.unsupportedLocalCurrency} does not have live ECB conversion rates yet, so budgets default to ${resolvedRegion.currency}. Switch to Manual to pick another currency.`}
                  </span>
                </div>
              )}
            </div>

            {/* Auto-detect controls */}
            {regionPrefs.mode === 'auto' ? (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleRedetect()}
                  disabled={isRedetectingRegion || isDetectingGps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRedetectingRegion ? 'animate-spin' : ''}`} />
                  <span>Re-detect</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDetectGps()}
                  disabled={isDetectingGps || isRedetectingRegion}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors disabled:opacity-50"
                >
                  <LocateFixed className={`w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 ${isDetectingGps ? 'animate-spin' : ''}`} />
                  <span>{isDetectingGps ? 'Locating…' : 'Detect with GPS'}</span>
                </button>
                {regionPrefs.gpsCountryCode && (
                  <button
                    type="button"
                    onClick={handleClearGps}
                    className="text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 underline underline-offset-2 ml-auto"
                  >
                    Clear GPS
                  </button>
                )}
              </div>
            ) : (
              /* Manual selectors */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="settings-country-select" className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                    Country / Region
                  </label>
                  <select
                    id="settings-country-select"
                    value={regionPrefs.manualCountryCode}
                    onChange={(e) => handleCountryChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    {SUPPORTED_COUNTRIES.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.name} ({country.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="settings-currency-select" className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                    Display currency
                  </label>
                  <select
                    id="settings-currency-select"
                    value={regionPrefs.manualCurrency}
                    onChange={(e) => handleCurrencyChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    {SUPPORTED_CURRENCIES.map((currency) => (
                      <option key={currency.code} value={currency.code}>
                        {currency.code} — {currency.name} ({currency.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {detectionError && (
              <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">
                {detectionError}
              </p>
            )}

            {showOverrideRow && (
              <div className="pt-3 border-t border-paper-200 dark:border-stone-800 flex items-center justify-between gap-3 flex-wrap text-xs">
                <span className="text-stone-600 dark:text-stone-400">
                  {activeProjectName && !activeProjectUsesAppCurrency && activeProjectDisplayCurrency
                    ? `Active project uses ${activeProjectDisplayCurrency} instead of this app setting.`
                    : `${overriddenProjectCount} ${overriddenProjectCount === 1 ? 'project uses' : 'projects use'} a custom currency override.`}
                </span>
                <div className="flex items-center gap-3">
                  {!activeProjectUsesAppCurrency && onResetActiveProjectCurrency && (
                    <button
                      type="button"
                      onClick={onResetActiveProjectCurrency}
                      className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Use app setting
                    </button>
                  )}
                  {overriddenProjectCount > (!activeProjectUsesAppCurrency ? 1 : 0) && onResetAllProjectsCurrency && (
                    <button
                      type="button"
                      onClick={onResetAllProjectsCurrency}
                      className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Apply to all ({overriddenProjectCount})
                    </button>
                  )}
                </div>
              </div>
            )}

            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              Saved material estimates stay in each project&apos;s base currency and are converted live using ECB reference exchange rates.
            </p>
          </section>

          {/* Appearance */}
          <section
            className="pt-5 border-t border-paper-200 dark:border-stone-800 flex items-center justify-between gap-4"
            aria-labelledby="settings-appearance-heading"
          >
            <div>
              <h3 id="settings-appearance-heading" className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Appearance
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                Light paper or dark slate interface
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="Interface theme"
              className="inline-flex p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800 gap-0.5 shrink-0"
            >
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'light'}
                onClick={() => onSetTheme('light')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  theme === 'light'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'dark'}
                onClick={() => onSetTheme('dark')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  theme === 'dark'
                    ? 'bg-stone-800 text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </section>

          {/* Local AI (Ollama) */}
          <section
            ref={ollamaSectionRef}
            className="pt-5 border-t border-paper-200 dark:border-stone-800 space-y-3.5"
            aria-labelledby="settings-ollama-heading"
          >
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 id="settings-ollama-heading" className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Local AI (Ollama)</span>
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                  Choose between Cloud AI and your local Ollama server (desktop builds connect natively with no CORS issues).
                </p>
              </div>
              <div className="inline-flex rounded-lg p-0.5 bg-paper-200/80 dark:bg-stone-950 border border-paper-300 dark:border-stone-700 shrink-0" role="radiogroup" aria-label="Default AI engine">
                <button
                  type="button"
                  role="radio"
                  aria-checked={(ollamaConfig.engine || 'cloud') === 'cloud'}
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
                  role="radio"
                  aria-checked={ollamaConfig.engine === 'ollama'}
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
            </div>

            <form onSubmit={handleSaveOllamaEndpoint} className="flex items-center gap-2">
              <input
                type="text"
                value={ollamaInput}
                onChange={(e) => {
                  setOllamaInput(e.target.value);
                  if (ollamaError) setOllamaError(null);
                }}
                placeholder={DEFAULT_OLLAMA_ENDPOINT}
                aria-label="Local Ollama endpoint URL"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs font-mono bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shrink-0"
              >
                Save
              </button>
              {ollamaConfig.endpoint && (
                <button
                  type="button"
                  onClick={handleClearOllama}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-paper-200/70 dark:hover:bg-stone-800 transition-colors shrink-0"
                >
                  Clear
                </button>
              )}
            </form>

            <div className="rounded-xl bg-paper-100/90 dark:bg-stone-950/60 border border-paper-200 dark:border-stone-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <span className="block text-[11px] text-stone-600 dark:text-stone-400">
                    {ollamaConfig.endpoint ? 'Saved endpoint' : 'Not saved yet'}
                  </span>
                  <span className="block text-xs font-mono text-stone-800 dark:text-stone-200 truncate">
                    {ollamaConfig.endpoint || ollamaInput.trim() || DEFAULT_OLLAMA_ENDPOINT}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleQueryOllamaModels()}
                  disabled={isQueryingOllama}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 transition-colors disabled:opacity-50 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 ${isQueryingOllama ? 'animate-spin' : ''}`} />
                  <span>{isQueryingOllama ? 'Querying…' : 'Query Models'}</span>
                </button>
              </div>

              {ollamaError && (
                <div className="space-y-2">
                  <p role="alert" className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                    {ollamaError}
                  </p>
                  <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700">
                    <code className="flex-1 min-w-0 text-[10px] font-mono text-stone-700 dark:text-stone-300 truncate">
                      {corsCommand}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyCorsCommand()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-paper-100 hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 shrink-0 transition-colors"
                    >
                      {copiedCors ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCors ? 'Copied' : 'Copy command'}</span>
                    </button>
                  </div>
                </div>
              )}

              {ollamaNotice && !ollamaError && (
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  {ollamaNotice}
                </p>
              )}

              {ollamaModels.length > 0 ? (
                <div className="pt-2 border-t border-paper-200 dark:border-stone-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-stone-400">
                    <span>
                      {ollamaModels.length} {ollamaModels.length === 1 ? 'model' : 'models'} available
                    </span>
                    {ollamaConfig.selectedModel && (
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 truncate max-w-[60%]">
                        Selected: {ollamaConfig.selectedModel}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto" role="radiogroup" aria-label="Available Ollama models">
                    {ollamaModels.map((model) => {
                      const isSelected = ollamaConfig.selectedModel === model.name;
                      const meta = [model.parameterSize, model.quantizationLevel, model.family].filter(Boolean).join(' · ');
                      return (
                        <button
                          key={model.name}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() =>
                            onUpdateOllamaConfig({
                              endpoint: ollamaConfig.endpoint || normalizeOllamaEndpoint(ollamaInput) || DEFAULT_OLLAMA_ENDPOINT,
                              selectedModel: model.name,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                            isSelected
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-500 text-stone-900 dark:text-stone-100'
                              : 'bg-white dark:bg-stone-900 border-paper-200 dark:border-stone-800 hover:border-emerald-400 text-stone-800 dark:text-stone-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 border ${
                                isSelected
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-paper-300 dark:border-stone-700'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </span>
                            <div className="min-w-0">
                              <span className="block font-mono text-[11px] font-medium truncate">{model.name}</span>
                              {meta && (
                                <span className="block text-[10px] text-stone-500 dark:text-stone-400 truncate">{meta}</span>
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400 shrink-0">
                            {formatModelSize(model.size)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : hasQueriedOllama && !ollamaError ? (
                <p className="pt-2 border-t border-paper-200 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-400">
                  No models returned by Ollama yet. Pull one locally (for example, <code className="font-mono">ollama pull llama3.2</code>) and click Query Models again.
                </p>
              ) : (
                <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                  {ollamaConfig.selectedModel ? (
                    <>
                      Saved model: <code className="font-mono text-stone-700 dark:text-stone-300">{ollamaConfig.selectedModel}</code>. Click Query Models to refresh from <code className="font-mono">/api/tags</code>.
                    </>
                  ) : (
                    <>
                      Requests run directly from your browser or desktop app to <code className="font-mono">/api/tags</code> (with automatic <code className="font-mono">localhost</code> / <code className="font-mono">127.0.0.1</code> and <code className="font-mono">/v1/models</code> fallback).
                    </>
                  )}
                </p>
              )}

              <form onSubmit={handleSaveManualModel} className="pt-2 border-t border-paper-200 dark:border-stone-800 flex items-center gap-2">
                <input
                  type="text"
                  value={manualModelInput}
                  onChange={(e) => setManualModelInput(e.target.value)}
                  placeholder="Or enter model name manually (e.g. llama3.2:latest)"
                  aria-label="Manual Ollama model name"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
                <button
                  type="submit"
                  disabled={!manualModelInput.trim()}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 transition-colors disabled:opacity-50 shrink-0"
                >
                  Use Model
                </button>
              </form>
            </div>
          </section>

          {/* GitHub Releases & Workflow Status */}
          <section
            ref={githubSectionRef}
            className="pt-5 border-t border-paper-200 dark:border-stone-800 space-y-3.5"
            aria-labelledby="settings-github-heading"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="settings-github-heading" className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>GitHub Releases &amp; Workflow Status</span>
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                  Connect your GitHub repository to show live Actions badges and desktop/web release downloads.
                </p>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-paper-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 shrink-0">
                v{APP_VERSION}
              </span>
            </div>

            <form onSubmit={handleSaveRepo} className="flex items-center gap-2">
              <input
                type="text"
                value={repoInput}
                onChange={(e) => {
                  setRepoInput(e.target.value);
                  if (repoError) setRepoError(null);
                }}
                placeholder="owner/planterra (or GitHub URL)"
                aria-label="GitHub repository slug"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs font-mono bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shrink-0"
              >
                Save
              </button>
              {ghUrls && (
                <button
                  type="button"
                  onClick={() => {
                    setRepoInput('');
                    setRepoError(null);
                    onUpdateGitHubRepo('');
                  }}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-paper-200/70 dark:hover:bg-stone-800 transition-colors shrink-0"
                >
                  Clear
                </button>
              )}
            </form>

            {repoError && (
              <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">
                {repoError}
              </p>
            )}

            {ghUrls ? (
              <div className="rounded-xl bg-paper-100/90 dark:bg-stone-950/60 border border-paper-200 dark:border-stone-800 p-4 space-y-3">
                {/* Live Workflow Status Badges */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={ghUrls.releaseWorkflowUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center hover:opacity-90 transition-opacity"
                    title="Open Release & Package workflow on GitHub Actions"
                  >
                    {badgeError.release ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300">
                        <span>Release &amp; Package</span>
                        <ExternalLink className="w-3 h-3" />
                      </span>
                    ) : (
                      <img
                        src={ghUrls.releaseBadgeUrl}
                        alt="Release & Package workflow status"
                        className="h-5"
                        onError={() => setBadgeError((prev) => ({ ...prev, release: true }))}
                      />
                    )}
                  </a>

                  <a
                    href={ghUrls.ciWorkflowUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center hover:opacity-90 transition-opacity"
                    title="Open CI workflow on GitHub Actions"
                  >
                    {badgeError.ci ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300">
                        <span>CI Check</span>
                        <ExternalLink className="w-3 h-3" />
                      </span>
                    ) : (
                      <img
                        src={ghUrls.ciBadgeUrl}
                        alt="CI workflow status"
                        className="h-5"
                        onError={() => setBadgeError((prev) => ({ ...prev, ci: true }))}
                      />
                    )}
                  </a>
                </div>

                {(badgeError.release || badgeError.ci) && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Badges appear automatically for public repositories once workflows have run.
                  </p>
                )}

                {/* Release & Package Links */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-paper-200 dark:border-stone-800 text-xs">
                  <a
                    href={ghUrls.latestReleaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>Latest Release</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                  <a
                    href={ghUrls.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 transition-colors"
                  >
                    <span>All Releases</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                  <a
                    href={ghUrls.packagesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium bg-white hover:bg-paper-200/80 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 transition-colors"
                  >
                    <Package className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>GHCR Image</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCheckLatestRelease()}
                    disabled={isCheckingRelease}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors disabled:opacity-50 ml-auto"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingRelease ? 'animate-spin' : ''}`} />
                    <span>{isCheckingRelease ? 'Checking…' : 'Load Downloads'}</span>
                  </button>
                </div>

                {releaseError && (
                  <p role="alert" className="text-[11px] text-amber-800 dark:text-amber-300">
                    {releaseError}
                  </p>
                )}

                {latestRelease ? (
                  <div className="pt-2 border-t border-paper-200 dark:border-stone-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <a
                        href={latestRelease.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-stone-900 dark:text-stone-100 hover:underline flex items-center gap-1.5"
                      >
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">{latestRelease.tagName}</span>
                        <span className="truncate">{latestRelease.name !== latestRelease.tagName ? latestRelease.name : ''}</span>
                      </a>
                      {latestRelease.publishedAt && (
                        <span className="text-[11px] text-stone-500 dark:text-stone-400 shrink-0">
                          {new Date(latestRelease.publishedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    {latestRelease.assets.length > 0 ? (
                      <div className="grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto">
                        {latestRelease.assets.map((asset) => (
                          <a
                            key={asset.name}
                            href={asset.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-200 dark:border-stone-800 hover:border-emerald-500 text-[11px] transition-colors"
                          >
                            <span className="font-mono text-stone-800 dark:text-stone-200 truncate">{asset.name}</span>
                            <span className="text-stone-500 dark:text-stone-400 font-mono shrink-0">{formatAssetSize(asset.size)}</span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        No binary assets attached to {latestRelease.tagName} yet.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Deliverables: macOS (<code className="font-mono">planterra-{APP_VERSION}.dmg</code>, <code className="font-mono">.app.tar.gz</code>), Windows (<code className="font-mono">planterra-{APP_VERSION}-setup.exe</code>, <code className="font-mono">.msi</code>), Linux (<code className="font-mono">.AppImage</code>, <code className="font-mono">.deb</code>, <code className="font-mono">.rpm</code>), Web (<code className="font-mono">.tar.gz</code>), and <code className="font-mono">SHA256SUMS.txt</code>.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                No repository linked yet. Save your <code className="font-mono">owner/repo</code> above to enable live workflow badges, download links, and changelog compare URLs in exported release notes.
              </p>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-paper-200 dark:border-stone-800 flex items-center justify-end bg-paper-100/50 dark:bg-stone-950/40 rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
