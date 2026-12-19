import {
  ConstructionRating,
  WeatherConditionKey,
  WeatherDayForecast,
  WeatherForecast,
  WeatherFrostRisk,
} from '../types/project';
import { lookupLocationByName } from './regionService';

function decodeWmoWeather(code: number): { label: string; conditionKey: WeatherConditionKey } {
  if (code === 0) return { label: 'Clear sky', conditionKey: 'clear' };
  if (code === 1) return { label: 'Mainly clear', conditionKey: 'clear' };
  if (code === 2) return { label: 'Partly cloudy', conditionKey: 'partly_cloudy' };
  if (code === 3) return { label: 'Overcast', conditionKey: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Fog', conditionKey: 'fog' };
  if (code === 51 || code === 53 || code === 55) return { label: 'Drizzle', conditionKey: 'drizzle' };
  if (code === 56 || code === 57) return { label: 'Freezing drizzle', conditionKey: 'snow' };
  if (code === 61 || code === 63 || code === 65) return { label: code === 65 ? 'Heavy rain' : 'Rain', conditionKey: 'rain' };
  if (code === 66 || code === 67) return { label: 'Freezing rain', conditionKey: 'snow' };
  if (code === 71 || code === 73 || code === 75 || code === 77) return { label: code === 75 ? 'Heavy snow' : 'Snow', conditionKey: 'snow' };
  if (code === 80 || code === 81 || code === 82) return { label: code === 82 ? 'Heavy showers' : 'Rain showers', conditionKey: 'rain' };
  if (code === 85 || code === 86) return { label: 'Snow showers', conditionKey: 'snow' };
  if (code === 95 || code === 96 || code === 99) return { label: 'Thunderstorm', conditionKey: 'storm' };
  return { label: 'Mixed conditions', conditionKey: 'partly_cloudy' };
}

function evaluateConstructionDay(params: {
  minTempC: number;
  maxTempC: number;
  precipMm: number;
  precipProbPct: number;
  windMaxKmh: number;
  windGustMaxKmh: number;
  conditionKey: WeatherConditionKey;
}): {
  frostRisk: WeatherFrostRisk;
  constructionRating: ConstructionRating;
  headline: string;
  guidance: string;
} {
  const { minTempC, maxTempC, precipMm, precipProbPct, windMaxKmh, windGustMaxKmh, conditionKey } = params;

  const frostRisk: WeatherFrostRisk =
    minTempC <= 0 ? 'freeze' : minTempC <= 2 ? 'frost' : minTempC <= 4 ? 'watch' : 'none';

  const isStorm = conditionKey === 'storm';
  const isWet = conditionKey === 'rain' || conditionKey === 'snow';
  const isDamp = conditionKey === 'drizzle';

  let constructionRating: ConstructionRating = 'optimal';
  let headline = 'Optimal build day';
  let guidance = 'Dry, mild conditions suitable for framing, roofing, exterior finishes, concrete pours, and outdoor work.';

  if (isStorm || precipProbPct >= 70 || precipMm >= 10 || windGustMaxKmh >= 55 || maxTempC <= -2 || conditionKey === 'snow') {
    constructionRating = 'avoid';
    if (isStorm) {
      headline = 'Storm risk — hold outdoor work';
      guidance = 'Pause elevated, roofing, and electrical tasks. Move prep, milling, and staging indoors.';
    } else if (conditionKey === 'snow' || maxTempC <= -2) {
      headline = 'Freezing / snow — hold site work';
      guidance = 'Unsafe for pouring mortar/concrete, applying sealants, or handling exposed plantings without heated shelter.';
    } else if (windGustMaxKmh >= 55) {
      headline = 'High wind gusts — hold lifts';
      guidance = 'Avoid sheet goods, roofing, tarps, and ladder work. Secure loose lumber and staged hardware.';
    } else {
      headline = 'Heavy rain expected';
      guidance = 'Postpone excavation, concrete finishing, painting, and open electrical work. Focus on covered prep.';
    }
  } else if (
    frostRisk === 'freeze' ||
    frostRisk === 'frost' ||
    precipProbPct >= 35 ||
    precipMm >= 2.5 ||
    windMaxKmh >= 32 ||
    maxTempC >= 35 ||
    isWet ||
    isDamp
  ) {
    constructionRating = 'caution';
    if (frostRisk === 'freeze' || frostRisk === 'frost') {
      headline = frostRisk === 'freeze' ? 'Overnight freeze warning' : 'Overnight frost risk';
      guidance = 'Blanket curing concrete, avoid exterior latex/oil coatings late in the day, drain exposed lines, and cover tender plants.';
    } else if (maxTempC >= 35) {
      headline = 'High heat — work early';
      guidance = 'Start concrete pours, finishes, and heavy framing near sunrise; hydrate and shade rapid-curing materials.';
    } else if (windMaxKmh >= 32) {
      headline = 'Breezy conditions';
      guidance = 'Use extra bracing for framing, roofing panels, and spray finishes.';
    } else {
      headline = 'Passing showers possible';
      guidance = 'Keep timber, insulation, and open trenches tarped; hold exterior sealants until a dry 24-hour window.';
    }
  } else if (frostRisk === 'watch') {
    headline = 'Clear day · chilly overnight';
    guidance = 'Great daytime build window. Protect freshly poured mortar, sensitive finishes, or seedlings after dusk.';
  } else if (minTempC < 5) {
    headline = 'Dry & cool — check cure temps';
    guidance = 'Good for dry framing and assembly; verify minimum curing temperatures (typically 5–10°C) on adhesives and coatings.';
  }

  return { frostRisk, constructionRating, headline, guidance };
}

function formatCoordsLabel(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lon).toFixed(2)}°${ew}`;
}

export async function fetchWeatherDirectOpenMeteo(params: {
  latitude?: number;
  longitude?: number;
  location?: string;
  timezone?: string;
}): Promise<WeatherForecast> {
  let latitude: number;
  let longitude: number;
  let locationLabel = '';
  let region: string | undefined;
  let country: string | undefined;

  if (
    typeof params.latitude === 'number' &&
    Number.isFinite(params.latitude) &&
    typeof params.longitude === 'number' &&
    Number.isFinite(params.longitude)
  ) {
    latitude = params.latitude;
    longitude = params.longitude;
    locationLabel = params.location?.trim() || formatCoordsLabel(latitude, longitude);
  } else if (params.location && params.location.trim()) {
    const geo = await lookupLocationByName(params.location.trim());
    latitude = geo.latitude;
    longitude = geo.longitude;
    locationLabel = geo.label || geo.city;
    country = geo.countryName || undefined;
  } else {
    throw new Error('Provide coordinates or a city name to fetch the weather forecast.');
  }

  const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
  forecastUrl.searchParams.set('latitude', latitude.toFixed(4));
  forecastUrl.searchParams.set('longitude', longitude.toFixed(4));
  forecastUrl.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m',
  );
  forecastUrl.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,sunrise,sunset',
  );
  forecastUrl.searchParams.set('temperature_unit', 'celsius');
  forecastUrl.searchParams.set('wind_speed_unit', 'kmh');
  forecastUrl.searchParams.set('precipitation_unit', 'mm');
  forecastUrl.searchParams.set('timezone', 'auto');
  forecastUrl.searchParams.set('forecast_days', '7');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const resp = await fetch(forecastUrl.toString(), { signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
  if (!resp.ok) {
    throw new Error(`Live weather service returned HTTP ${resp.status}.`);
  }

  const meteo = (await resp.json().catch(() => null)) as {
    timezone?: unknown;
    current?: Record<string, unknown>;
    daily?: Record<string, unknown[]>;
  } | null;

  const dailyRaw = meteo?.daily || {};
  const dates = Array.isArray(dailyRaw.time) ? (dailyRaw.time as string[]) : [];
  if (dates.length === 0) {
    throw new Error('Live weather service returned an empty daily forecast.');
  }

  const timezone =
    typeof meteo?.timezone === 'string' && meteo.timezone.trim()
      ? meteo.timezone.trim()
      : params.timezone || 'UTC';

  const daily: WeatherDayForecast[] = dates.slice(0, 7).map((dateStr, idx) => {
    const code = Number(dailyRaw.weather_code?.[idx] ?? 0);
    const decoded = decodeWmoWeather(code);
    const maxTempC = Number(dailyRaw.temperature_2m_max?.[idx] ?? 0);
    const minTempC = Number(dailyRaw.temperature_2m_min?.[idx] ?? 0);
    const precipMm = Math.max(0, Number(dailyRaw.precipitation_sum?.[idx] ?? 0));
    const precipProbPct = Math.min(100, Math.max(0, Number(dailyRaw.precipitation_probability_max?.[idx] ?? 0)));
    const windMaxKmh = Math.max(0, Number(dailyRaw.wind_speed_10m_max?.[idx] ?? 0));
    const windGustMaxKmh = Math.max(0, Number(dailyRaw.wind_gusts_10m_max?.[idx] ?? 0));
    const uvMax = Math.max(0, Number(dailyRaw.uv_index_max?.[idx] ?? 0));
    const sunrise = typeof dailyRaw.sunrise?.[idx] === 'string' ? (dailyRaw.sunrise[idx] as string) : undefined;
    const sunset = typeof dailyRaw.sunset?.[idx] === 'string' ? (dailyRaw.sunset[idx] as string) : undefined;

    return {
      date: dateStr,
      weatherCode: code,
      conditionLabel: decoded.label,
      conditionKey: decoded.conditionKey,
      maxTempC: Number(maxTempC.toFixed(1)),
      minTempC: Number(minTempC.toFixed(1)),
      precipMm: Number(precipMm.toFixed(1)),
      precipProbPct: Math.round(precipProbPct),
      windMaxKmh: Math.round(windMaxKmh),
      windGustMaxKmh: Math.round(windGustMaxKmh),
      uvMax: Number(uvMax.toFixed(1)),
      sunrise,
      sunset,
      ...evaluateConstructionDay({
        minTempC,
        maxTempC,
        precipMm,
        precipProbPct,
        windMaxKmh,
        windGustMaxKmh,
        conditionKey: decoded.conditionKey,
      }),
    };
  });

  const cur = meteo?.current || {};
  const curCode = Number(cur.weather_code ?? 0);
  const curDecoded = decodeWmoWeather(curCode);

  return {
    locationName: locationLabel,
    region,
    country,
    latitude,
    longitude,
    timezone,
    hemisphere: latitude < 0 ? 'Southern' : 'Northern',
    fetchedAt: new Date().toISOString(),
    source: 'Open-Meteo (Direct)',
    mcpTool: 'open-meteo-client-fallback',
    current: {
      tempC: Number(Number(cur.temperature_2m ?? daily[0].maxTempC).toFixed(1)),
      apparentTempC: Number(Number(cur.apparent_temperature ?? cur.temperature_2m ?? daily[0].maxTempC).toFixed(1)),
      humidityPct: Math.round(Number(cur.relative_humidity_2m ?? 0)),
      precipMm: Number(Number(cur.precipitation ?? 0).toFixed(1)),
      windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
      windGustKmh: Math.round(Number(cur.wind_gusts_10m ?? 0)),
      weatherCode: curCode,
      conditionLabel: curDecoded.label,
      conditionKey: curDecoded.conditionKey,
    },
    daily,
    advisoryStatus: 'unavailable',
    advisoryNote: 'Loaded directly from Open-Meteo (standalone desktop mode).',
    alerts: [],
    citations: [],
  };
}
