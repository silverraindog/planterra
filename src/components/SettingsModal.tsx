import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  LocateFixed,
  Moon,
  RefreshCw,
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
}) => {
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [detectionError, setDetectionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDetectionError(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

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
                Country, currency &amp; appearance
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
