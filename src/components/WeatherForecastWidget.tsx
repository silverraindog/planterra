import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import {
  Project,
  WeatherConditionKey,
  WeatherDayForecast,
  WeatherForecast,
  parseIsoDateUtc,
  toLocalIsoDate,
} from '../types/project';
import { fetchWeatherForecastViaMCP } from '../services/geminiService';

type TempUnit = 'F' | 'C';

interface WeatherForecastWidgetProps {
  project: Pick<Project, 'id' | 'name' | 'category' | 'location' | 'timezone' | 'hemisphere'>;
  forecast: WeatherForecast | null;
  onForecastChange: (forecast: WeatherForecast | null) => void;
  onApplyLocationToProject?: (payload: { location: string; timezone: string; hemisphere: 'Northern' | 'Southern' }) => void;
}

const UNIT_STORAGE_KEY = 'planterra_temp_unit';
const SAVED_LOC_KEY_PREFIX = 'planterra_weather_loc_';
const FORECAST_CACHE_PREFIX = 'planterra_weather_cache_';
const CACHE_FRESH_MS = 15 * 60 * 1000;

interface SavedLocationPref {
  mode: 'coords' | 'query';
  latitude?: number;
  longitude?: number;
  location?: string;
}

const GENERIC_LOCATION_PATTERNS = [
  /^$/,
  /^temperate region$/i,
  /^local region$/i,
  /^local climate$/i,
  /^your (location|region)$/i,
  /^unknown$/i,
  /^custom$/i,
];

function isConcreteLocation(value: string | undefined): boolean {
  const trimmed = (value || '').trim();
  if (trimmed.length < 2) return false;
  return !GENERIC_LOCATION_PATTERNS.some((re) => re.test(trimmed));
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function cToUnit(tempC: number, unit: TempUnit): number {
  return unit === 'F' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
}

function formatTemp(tempC: number, unit: TempUnit): string {
  return `${cToUnit(tempC, unit)}°${unit}`;
}

function formatTempShort(tempC: number, unit: TempUnit): string {
  return `${cToUnit(tempC, unit)}°`;
}

function formatWind(kmh: number, unit: TempUnit): string {
  if (unit === 'F') {
    return `${Math.round(kmh * 0.621371)} mph`;
  }
  return `${Math.round(kmh)} km/h`;
}

function formatPrecip(mm: number, unit: TempUnit): string {
  if (unit === 'F') {
    const inches = mm / 25.4;
    return `${inches < 0.05 && mm > 0 ? '<0.1' : inches.toFixed(1)} in`;
  }
  return `${mm.toFixed(1)} mm`;
}

function formatClock(isoDateTime: string | undefined): string {
  if (!isoDateTime) return '—';
  const timePart = isoDateTime.includes('T') ? isoDateTime.split('T')[1] : isoDateTime;
  const [hhStr, mmStr] = timePart.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return '—';
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${suffix}`;
}

function formatWeekday(isoDate: string, todayIso: string, tomorrowIso: string): string {
  if (isoDate === todayIso) return 'Today';
  if (isoDate === tomorrowIso) return 'Tomorrow';
  const dt = parseIsoDateUtc(isoDate);
  return dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
}

function formatMonthDay(isoDate: string): string {
  const dt = parseIsoDateUtc(isoDate);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function WeatherGlyph({ conditionKey, className }: { conditionKey: WeatherConditionKey; className?: string }) {
  switch (conditionKey) {
    case 'clear':
      return <Sun className={className} />;
    case 'partly_cloudy':
      return <CloudSun className={className} />;
    case 'cloudy':
      return <Cloud className={className} />;
    case 'fog':
      return <CloudFog className={className} />;
    case 'drizzle':
      return <CloudDrizzle className={className} />;
    case 'rain':
      return <CloudRain className={className} />;
    case 'snow':
      return <CloudSnow className={className} />;
    case 'storm':
      return <CloudLightning className={className} />;
    default:
      return <CloudSun className={className} />;
  }
}

function dayStatusMeta(day: WeatherDayForecast) {
  if (day.frostRisk === 'freeze' || day.frostRisk === 'frost') {
    return {
      label: day.frostRisk === 'freeze' ? 'Freeze' : 'Frost',
      textClass: 'text-sky-700 dark:text-sky-300',
      icon: Snowflake,
    };
  }
  if (day.constructionRating === 'avoid') {
    return {
      label: 'Hold',
      textClass: 'text-rose-700 dark:text-rose-400',
      icon: CloudRain,
    };
  }
  if (day.constructionRating === 'caution') {
    return {
      label: 'Caution',
      textClass: 'text-amber-700 dark:text-amber-400',
      icon: AlertTriangle,
    };
  }
  return {
    label: 'Optimal',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    icon: CheckCircle2,
  };
}

export const WeatherForecastWidget: React.FC<WeatherForecastWidgetProps> = ({
  project,
  forecast,
  onForecastChange,
  onApplyLocationToProject,
}) => {
  const [unit, setUnit] = useState<TempUnit>(() => {
    try {
      const saved = localStorage.getItem(UNIT_STORAGE_KEY);
      if (saved === 'C' || saved === 'F') return saved;
    } catch {
      // ignore storage errors
    }
    const tz = project.timezone || '';
    return tz.startsWith('America/') && !tz.includes('Toronto') && !tz.includes('Vancouver') && !tz.includes('Sao_Paulo') && !tz.includes('Mexico')
      ? 'F'
      : 'C';
  });

  const [queryInput, setQueryInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingAdvisory, setIsLoadingAdvisory] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [lastPref, setLastPref] = useState<SavedLocationPref | null>(null);
  const requestSeqRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const saveUnit = (next: TempUnit) => {
    setUnit(next);
    try {
      localStorage.setItem(UNIT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const loadForecast = useCallback(
    async (pref: SavedLocationPref, options?: { forceRefresh?: boolean }) => {
      const seq = ++requestSeqRef.current;
      setIsLoading(true);
      setIsLoadingAdvisory(false);
      setErrorMsg(null);
      setLastPref(pref);
      try {
        localStorage.setItem(`${SAVED_LOC_KEY_PREFIX}${project.id}`, JSON.stringify(pref));
      } catch {
        // ignore
      }

      let base: WeatherForecast;
      try {
        base = await fetchWeatherForecastViaMCP({
          ...(pref.mode === 'coords'
            ? { latitude: pref.latitude, longitude: pref.longitude }
            : { location: pref.location }),
          timezone: project.timezone,
          projectName: project.name,
          projectCategory: project.category,
          includeAdvisory: false,
          forceRefresh: options?.forceRefresh,
        });
        if (seq !== requestSeqRef.current) return;
        onForecastChange(base);
        setSelectedDate((prev) =>
          prev && base.daily.some((d) => d.date === prev) ? prev : base.daily[0]?.date || null
        );
        try {
          localStorage.setItem(`${FORECAST_CACHE_PREFIX}${project.id}`, JSON.stringify(base));
        } catch {
          // ignore
        }
      } catch (err: unknown) {
        if (seq !== requestSeqRef.current) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch live weather forecast.');
        return;
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }

      // Enrich asynchronously with MCP web-grounded local advisories (reusing server base cache)
      setIsLoadingAdvisory(true);
      try {
        const enriched = await fetchWeatherForecastViaMCP({
          latitude: base.latitude,
          longitude: base.longitude,
          location: base.locationName,
          timezone: project.timezone,
          projectName: project.name,
          projectCategory: project.category,
          includeAdvisory: true,
          forceRefresh: false,
        });
        if (seq !== requestSeqRef.current) return;
        onForecastChange(enriched);
        try {
          localStorage.setItem(`${FORECAST_CACHE_PREFIX}${project.id}`, JSON.stringify(enriched));
        } catch {
          // ignore
        }
      } catch {
        if (seq !== requestSeqRef.current) return;
        const fallbackNote = 'Live web advisory search is temporarily unavailable; 7-day station metrics are current.';
        const withNote: WeatherForecast = {
          ...base,
          advisoryStatus: 'unavailable',
          advisoryNote: fallbackNote,
        };
        onForecastChange(withNote);
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoadingAdvisory(false);
        }
      }
    },
    [onForecastChange, project.category, project.id, project.name, project.timezone]
  );

  // Restore saved forecast/location for this project on mount or project switch
  // without popping an unsolicited browser geolocation prompt.
  useEffect(() => {
    setErrorMsg(null);
    setSelectedDate(null);
    setIsLoading(false);
    setIsLoadingAdvisory(false);
    requestSeqRef.current += 1;

    let cached: WeatherForecast | null = null;
    try {
      const rawCache = localStorage.getItem(`${FORECAST_CACHE_PREFIX}${project.id}`);
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as WeatherForecast;
        if (parsed && Array.isArray(parsed.daily) && parsed.daily.length > 0) {
          cached = parsed;
        }
      }
    } catch {
      // ignore
    }

    let savedPref: SavedLocationPref | null = null;
    try {
      const rawPref = localStorage.getItem(`${SAVED_LOC_KEY_PREFIX}${project.id}`);
      if (rawPref) {
        const parsed = JSON.parse(rawPref) as SavedLocationPref;
        if (parsed && (parsed.mode === 'coords' || parsed.mode === 'query')) {
          savedPref = parsed;
        }
      }
    } catch {
      // ignore
    }

    if (cached) {
      onForecastChange(cached);
      setSelectedDate(cached.daily[0]?.date || null);
      const ageMs = Date.now() - new Date(cached.fetchedAt).getTime();
      const advisorySettled =
        cached.advisoryStatus === 'grounded' ||
        Boolean(cached.constructionBrief) ||
        Boolean(cached.advisoryNote);
      if (Number.isFinite(ageMs) && ageMs < CACHE_FRESH_MS && advisorySettled) {
        setLastPref(savedPref || { mode: 'coords', latitude: cached.latitude, longitude: cached.longitude });
        return;
      }
    } else {
      onForecastChange(null);
    }

    if (savedPref) {
      void loadForecast(savedPref);
      return;
    }

    if (isConcreteLocation(project.location)) {
      void loadForecast({ mode: 'query', location: project.location.trim() });
      return;
    }

    // If the browser already granted geolocation previously, read silently
    if (typeof navigator !== 'undefined' && navigator.permissions && navigator.geolocation) {
      let cancelled = false;
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (cancelled || status.state !== 'granted') return;
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (!cancelled) {
                void loadForecast({
                  mode: 'coords',
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                });
              }
            },
            () => {
              // ignore silent check failure
            },
            { maximumAge: 600_000, timeout: 5000 }
          );
        })
        .catch(() => {
          // Permissions API not supported in some browsers
        });
      return () => {
        cancelled = true;
      };
    }
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUseGeolocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('Browser geolocation is not supported here. Enter a city or region name instead.');
      searchInputRef.current?.focus();
      return;
    }

    setIsLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        void loadForecast(
          {
            mode: 'coords',
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          },
          { forceRefresh: true }
        );
      },
      (geoErr) => {
        setIsLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setErrorMsg('Location access was denied. Search by city or region name below to check the forecast.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setErrorMsg('Location lookup timed out. Try again or enter a city name directly.');
        } else {
          setErrorMsg('Could not determine your current location. Enter a city or region name instead.');
        }
        searchInputRef.current?.focus();
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300_000 }
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) {
      searchInputRef.current?.focus();
      return;
    }
    setQueryInput('');
    void loadForecast({ mode: 'query', location: trimmed });
  };

  const handleRefresh = () => {
    if (lastPref) {
      void loadForecast(lastPref, { forceRefresh: true });
    } else if (forecast) {
      void loadForecast({ mode: 'coords', latitude: forecast.latitude, longitude: forecast.longitude }, { forceRefresh: true });
    }
  };

  const todayIso = toLocalIsoDate(new Date());
  const tomorrowIso = useMemo(() => {
    const dt = parseIsoDateUtc(todayIso);
    dt.setUTCDate(dt.getUTCDate() + 1);
    return dt.toISOString().slice(0, 10);
  }, [todayIso]);

  const summary = useMemo(() => {
    if (!forecast || forecast.daily.length === 0) return null;
    const frostDays = forecast.daily.filter((d) => d.frostRisk === 'freeze' || d.frostRisk === 'frost');
    const watchDays = forecast.daily.filter((d) => d.frostRisk === 'watch');
    const optimalDays = forecast.daily.filter((d) => d.constructionRating === 'optimal');

    // Compute first contiguous optimal window label
    let nextWindowLabel = 'None in 7 days';
    const firstOptIdx = forecast.daily.findIndex((d) => d.constructionRating === 'optimal');
    if (firstOptIdx !== -1) {
      let endIdx = firstOptIdx;
      while (endIdx + 1 < forecast.daily.length && forecast.daily[endIdx + 1].constructionRating === 'optimal') {
        endIdx += 1;
      }
      const startLbl = formatWeekday(forecast.daily[firstOptIdx].date, todayIso, tomorrowIso);
      const endLbl = formatWeekday(forecast.daily[endIdx].date, todayIso, tomorrowIso);
      nextWindowLabel = firstOptIdx === endIdx ? startLbl : `${startLbl} – ${endLbl}`;
    }

    return {
      frostDays,
      watchDays,
      optimalDays,
      nextWindowLabel,
      coldestFrostDay: frostDays.length
        ? frostDays.reduce((min, d) => (d.minTempC < min.minTempC ? d : min), frostDays[0])
        : null,
    };
  }, [forecast, todayIso, tomorrowIso]);

  const activeDay = useMemo(() => {
    if (!forecast || forecast.daily.length === 0) return null;
    return forecast.daily.find((d) => d.date === selectedDate) || forecast.daily[0];
  }, [forecast, selectedDate]);

  const updatedLabel = useMemo(() => {
    if (!forecast?.fetchedAt) return null;
    const dt = new Date(forecast.fetchedAt);
    if (Number.isNaN(dt.getTime())) return null;
    return dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }, [forecast?.fetchedAt]);

  const locationDiffersFromProject = Boolean(
    forecast &&
      onApplyLocationToProject &&
      forecast.locationName.trim().toLowerCase() !== (project.location || '').trim().toLowerCase()
  );

  const safeCitations = useMemo(
    () => (forecast?.citations || []).filter((c) => isSafeHttpUrl(c.url)),
    [forecast?.citations]
  );

  return (
    <section
      aria-label="Site Weather and Construction Windows"
      className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <CloudSun className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <span className="truncate">Site Weather & Work Windows</span>
          </h2>
          {forecast ? (
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 flex items-center gap-1.5 flex-wrap tabular-nums">
              <span className="font-medium text-stone-800 dark:text-stone-200">{forecast.locationName}</span>
              <span aria-hidden="true">·</span>
              <span>{forecast.timezone}</span>
              {updatedLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Updated {updatedLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>MCP weather search</span>
            </p>
          ) : (
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
              Live 7-day forecast with frost warnings and build-day suitability via geolocation and MCP search.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="City or region..."
                aria-label="Search weather by city or region"
                maxLength={120}
                className="w-40 sm:w-48 pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || isLocating}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Check
            </button>
          </form>

          <button
            type="button"
            onClick={handleUseGeolocation}
            disabled={isLoading || isLocating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Detect your site coordinates using browser geolocation"
          >
            {isLocating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
            <span>{isLocating ? 'Locating…' : 'Use my location'}</span>
          </button>

          {forecast && (
            <>
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800"
                role="group"
                aria-label="Temperature unit"
              >
                {(['F', 'C'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={unit === u}
                    onClick={() => saveUnit(u)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono font-medium transition-colors whitespace-nowrap ${
                      unit === u
                        ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    °{u}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isLoading}
                aria-label="Refresh weather forecast"
                title="Refresh live forecast"
                className="p-1.5 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 transition-colors disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {lastPref && (
            <button
              type="button"
              onClick={handleRefresh}
              className="text-rose-800 dark:text-rose-200 font-semibold hover:underline whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Initial Loading State (when no forecast displayed yet) */}
      {!forecast && isLoading && (
        <div className="py-6 border-t border-paper-200 dark:border-stone-800 flex items-center justify-center gap-2 text-xs text-stone-600 dark:text-stone-400">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400" />
          <span>Fetching live 7-day forecast via MCP search…</span>
        </div>
      )}

      {/* Unlocated Empty State */}
      {!forecast && !isLoading && (
        <div className="pt-4 border-t border-paper-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-stone-600 dark:text-stone-400">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed max-w-2xl">
              Share your browser location or enter a city above to inspect overnight frost risk, wind gusts, precipitation chances, and grounded local advisories for <span className="font-medium text-stone-800 dark:text-stone-200">{project.category}</span>.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {['Seattle, WA', 'Denver, CO', 'Cape Town'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => void loadForecast({ mode: 'query', location: sample })}
                className="text-[11px] font-medium text-stone-700 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-2 whitespace-nowrap transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Populated Live Forecast */}
      {forecast && summary && activeDay && (
        <div className={`space-y-5 transition-opacity ${isLoading ? 'opacity-65' : 'opacity-100'}`}>
          {/* Frost Warning & Active MCP-Grounded Alerts */}
          {(summary.frostDays.length > 0 || forecast.alerts.length > 0) && (
            <div className="space-y-2">
              {summary.coldestFrostDay && (
                <div className="flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/80 text-xs text-sky-950 dark:text-sky-100">
                  <Snowflake className="w-4 h-4 text-sky-700 dark:text-sky-300 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <span className="font-semibold">
                      {summary.coldestFrostDay.frostRisk === 'freeze' ? 'Freeze warning' : 'Frost advisory'}:
                    </span>{' '}
                    Overnight lows reach{' '}
                    <span className="font-mono tabular-nums font-semibold">
                      {formatTemp(summary.coldestFrostDay.minTempC, unit)}
                    </span>{' '}
                    on{' '}
                    {formatWeekday(summary.coldestFrostDay.date, todayIso, tomorrowIso)} (
                    {formatMonthDay(summary.coldestFrostDay.date)})
                    {summary.frostDays.length > 1
                      ? ` — ${summary.frostDays.length} nights at or below ${unit === 'F' ? '36°F' : '2°C'} this week.`
                      : '.'}{' '}
                    Protect curing concrete and mortar, drain exposed piping, and cover sensitive plantings.
                  </p>
                </div>
              )}

              {forecast.alerts.map((alert, idx) => (
                <div
                  key={`${alert.title}-${idx}`}
                  className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 border text-xs ${
                    alert.severity === 'warning'
                      ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-900/70 text-rose-950 dark:text-rose-100'
                      : 'bg-amber-50 dark:bg-amber-950/45 border-amber-200 dark:border-amber-900/70 text-amber-950 dark:text-amber-100'
                  }`}
                >
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      alert.severity === 'warning'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  />
                  <p className="leading-relaxed">
                    <span className="font-semibold">{alert.title}:</span> {alert.summary}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Unboxed 4-Column Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-3.5 border-y border-paper-200 dark:border-stone-800">
            <div className="min-w-0">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">Current conditions</span>
              <div className="flex items-center gap-2 mt-0.5">
                <WeatherGlyph
                  conditionKey={forecast.current.conditionKey}
                  className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0"
                />
                <span className="text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                  {formatTemp(forecast.current.tempC, unit)}
                </span>
                <span className="text-xs text-stone-700 dark:text-stone-300 truncate">
                  {forecast.current.conditionLabel}
                </span>
              </div>
              <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums">
                Feels like {formatTemp(forecast.current.apparentTempC, unit)}
              </span>
            </div>

            <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">Wind & humidity</span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                  {formatWind(forecast.current.windKmh, unit)}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                  {forecast.current.humidityPct}% RH
                </span>
              </div>
              <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums">
                Gusts {formatWind(forecast.current.windGustKmh, unit)} · Rain {formatPrecip(forecast.current.precipMm, unit)}
              </span>
            </div>

            <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">Next optimal window</span>
              <span
                className={`block text-base font-bold mt-1 truncate ${
                  summary.optimalDays.length > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {summary.nextWindowLabel}
              </span>
              <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums">
                {summary.optimalDays.length} of {forecast.daily.length} optimal build days
              </span>
            </div>

            <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">7-day frost outlook</span>
              <span
                className={`block text-base font-bold mt-1 truncate ${
                  summary.frostDays.length > 0
                    ? 'text-sky-700 dark:text-sky-300'
                    : summary.watchDays.length > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {summary.coldestFrostDay
                  ? `${summary.coldestFrostDay.frostRisk === 'freeze' ? 'Freeze' : 'Frost'} ${formatWeekday(summary.coldestFrostDay.date, todayIso, tomorrowIso)}`
                  : summary.watchDays.length > 0
                    ? 'Chilly watch'
                    : 'No frost expected'}
              </span>
              <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums">
                {summary.coldestFrostDay
                  ? `Low ${formatTemp(summary.coldestFrostDay.minTempC, unit)}`
                  : `Lowest ${formatTemp(Math.min(...forecast.daily.map((d) => d.minTempC)), unit)}`}
              </span>
            </div>
          </div>

          {/* 7-Day Interactive Forecast Strip (hairline divided, no nested cards) */}
          <div className="overflow-x-auto -mx-1 px-1">
            <div className="grid grid-cols-7 min-w-[640px] divide-x divide-paper-200 dark:divide-stone-800 border-b border-paper-200 dark:border-stone-800 pb-3">
              {forecast.daily.map((day) => {
                const isSelected = day.date === activeDay.date;
                const status = dayStatusMeta(day);
                const StatusIcon = status.icon;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDate(day.date)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-center text-center px-2 py-2.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      isSelected
                        ? 'bg-paper-200/80 dark:bg-stone-800/90'
                        : 'hover:bg-paper-100 dark:hover:bg-stone-800/40'
                    }`}
                  >
                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                      {formatWeekday(day.date, todayIso, tomorrowIso)}
                    </span>
                    <span className="text-[10px] text-stone-600 dark:text-stone-400 tabular-nums">
                      {formatMonthDay(day.date)}
                    </span>
                    <WeatherGlyph
                      conditionKey={day.conditionKey}
                      className={`w-5 h-5 my-2 ${
                        day.conditionKey === 'clear'
                          ? 'text-amber-600 dark:text-amber-400'
                          : day.conditionKey === 'snow' || day.frostRisk === 'freeze'
                            ? 'text-sky-700 dark:text-sky-300'
                            : day.conditionKey === 'storm'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-stone-600 dark:text-stone-300'
                      }`}
                    />
                    <div className="text-xs font-mono tabular-nums">
                      <span className="font-bold text-stone-900 dark:text-stone-100">{formatTempShort(day.maxTempC, unit)}</span>
                      <span className="text-stone-500 dark:text-stone-400 ml-1">{formatTempShort(day.minTempC, unit)}</span>
                    </div>
                    <span className="text-[10px] text-stone-600 dark:text-stone-400 tabular-nums mt-0.5 whitespace-nowrap">
                      {day.precipProbPct}% · {formatWind(day.windMaxKmh, unit)}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-medium mt-1.5 whitespace-nowrap ${status.textClass}`}>
                      <StatusIcon className="w-3 h-3 shrink-0" />
                      <span>{status.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Breakdown + MCP Search Grounded Advisory */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
            <div className="lg:col-span-6 space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-semibold text-stone-900 dark:text-stone-100">
                  {formatWeekday(activeDay.date, todayIso, tomorrowIso)}, {formatMonthDay(activeDay.date)} — {activeDay.headline}
                </h3>
              </div>
              <p className="text-stone-700 dark:text-stone-300 leading-relaxed">{activeDay.guidance}</p>
              <div className="flex items-center gap-3 flex-wrap pt-1 text-[11px] text-stone-600 dark:text-stone-400 font-mono tabular-nums">
                <span>
                  {activeDay.conditionLabel} ({formatTemp(activeDay.minTempC, unit)} – {formatTemp(activeDay.maxTempC, unit)})
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3 h-3" />
                  Peak {formatWind(activeDay.windGustMaxKmh, unit)}
                </span>
                <span aria-hidden="true">·</span>
                <span>Precip {formatPrecip(activeDay.precipMm, unit)}</span>
                {activeDay.sunrise && activeDay.sunset && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Sunrise className="w-3 h-3" />
                      {formatClock(activeDay.sunrise)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Sunset className="w-3 h-3" />
                      {formatClock(activeDay.sunset)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-5 space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-semibold text-stone-900 dark:text-stone-100">
                  Local Advisory & MCP Search Brief
                </h3>
                {locationDiffersFromProject && onApplyLocationToProject && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplyLocationToProject({
                        location: forecast.locationName,
                        timezone: forecast.timezone,
                        hemisphere: forecast.hemisphere,
                      })
                    }
                    className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    Save location to project
                  </button>
                )}
              </div>

              {forecast.constructionBrief ? (
                <p className="text-stone-700 dark:text-stone-300 leading-relaxed">{forecast.constructionBrief}</p>
              ) : isLoadingAdvisory ? (
                <p className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-400 leading-relaxed">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <span>Checking live local advisories via MCP search…</span>
                </p>
              ) : (
                <p className="text-stone-600 dark:text-stone-400 leading-relaxed">
                  {forecast.advisoryNote || 'No active regional weather advisories reported.'}
                </p>
              )}

              {safeCitations.length > 0 && (
                <div className="flex items-center gap-3 flex-wrap pt-1 text-[11px]">
                  <span className="text-stone-600 dark:text-stone-400">Sources:</span>
                  {safeCitations.map((cit) => (
                    <a
                      key={cit.url}
                      href={cit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline truncate max-w-[200px]"
                      title={cit.title}
                    >
                      <span className="truncate">{cit.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
