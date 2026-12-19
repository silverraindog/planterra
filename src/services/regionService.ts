import { CurrencyCode, isSupportedCurrency } from '../types/project';

export interface CountryInfo {
  code: string;
  name: string;
  currency: CurrencyCode;
  locale: string;
  currencyNote?: string;
}

/**
 * Countries mapped directly to the 30 live ECB/Frankfurter-supported currencies.
 * (Bulgaria adopted the Euro on 1 January 2026; Namibia/Lesotho/Eswatini belong
 * to the Common Monetary Area where ZAR is accepted 1:1 alongside local tender.)
 */
const RAW_SUPPORTED_COUNTRIES: CountryInfo[] = [
  { code: 'AU', name: 'Australia', currency: 'AUD', locale: 'en-AU' },
  { code: 'AT', name: 'Austria', currency: 'EUR', locale: 'de-AT' },
  { code: 'BE', name: 'Belgium', currency: 'EUR', locale: 'nl-BE' },
  { code: 'BR', name: 'Brazil', currency: 'BRL', locale: 'pt-BR' },
  { code: 'BG', name: 'Bulgaria', currency: 'EUR', locale: 'bg-BG' },
  { code: 'CA', name: 'Canada', currency: 'CAD', locale: 'en-CA' },
  { code: 'CN', name: 'China', currency: 'CNY', locale: 'zh-CN' },
  { code: 'HR', name: 'Croatia', currency: 'EUR', locale: 'hr-HR' },
  { code: 'CY', name: 'Cyprus', currency: 'EUR', locale: 'el-CY' },
  { code: 'CZ', name: 'Czechia', currency: 'CZK', locale: 'cs-CZ' },
  { code: 'DK', name: 'Denmark', currency: 'DKK', locale: 'da-DK' },
  { code: 'EC', name: 'Ecuador', currency: 'USD', locale: 'es-EC' },
  { code: 'SV', name: 'El Salvador', currency: 'USD', locale: 'es-SV' },
  { code: 'EE', name: 'Estonia', currency: 'EUR', locale: 'et-EE' },
  { code: 'SZ', name: 'Eswatini', currency: 'ZAR', locale: 'en-ZA', currencyNote: 'ZAR (1:1 Common Monetary Area with SZL)' },
  { code: 'FI', name: 'Finland', currency: 'EUR', locale: 'fi-FI' },
  { code: 'FR', name: 'France', currency: 'EUR', locale: 'fr-FR' },
  { code: 'DE', name: 'Germany', currency: 'EUR', locale: 'de-DE' },
  { code: 'GR', name: 'Greece', currency: 'EUR', locale: 'el-GR' },
  { code: 'HK', name: 'Hong Kong', currency: 'HKD', locale: 'en-HK' },
  { code: 'HU', name: 'Hungary', currency: 'HUF', locale: 'hu-HU' },
  { code: 'IS', name: 'Iceland', currency: 'ISK', locale: 'is-IS' },
  { code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN' },
  { code: 'ID', name: 'Indonesia', currency: 'IDR', locale: 'id-ID' },
  { code: 'IE', name: 'Ireland', currency: 'EUR', locale: 'en-IE' },
  { code: 'IL', name: 'Israel', currency: 'ILS', locale: 'he-IL' },
  { code: 'IT', name: 'Italy', currency: 'EUR', locale: 'it-IT' },
  { code: 'JP', name: 'Japan', currency: 'JPY', locale: 'ja-JP' },
  { code: 'LV', name: 'Latvia', currency: 'EUR', locale: 'lv-LV' },
  { code: 'LS', name: 'Lesotho', currency: 'ZAR', locale: 'en-ZA', currencyNote: 'ZAR (1:1 Common Monetary Area with LSL)' },
  { code: 'LI', name: 'Liechtenstein', currency: 'CHF', locale: 'de-LI' },
  { code: 'LT', name: 'Lithuania', currency: 'EUR', locale: 'lt-LT' },
  { code: 'LU', name: 'Luxembourg', currency: 'EUR', locale: 'fr-LU' },
  { code: 'MY', name: 'Malaysia', currency: 'MYR', locale: 'ms-MY' },
  { code: 'MT', name: 'Malta', currency: 'EUR', locale: 'en-MT' },
  { code: 'MX', name: 'Mexico', currency: 'MXN', locale: 'es-MX' },
  { code: 'MC', name: 'Monaco', currency: 'EUR', locale: 'fr-MC' },
  { code: 'ME', name: 'Montenegro', currency: 'EUR', locale: 'sr-Latn-ME' },
  { code: 'NA', name: 'Namibia', currency: 'ZAR', locale: 'en-NA', currencyNote: 'ZAR (1:1 Common Monetary Area with NAD)' },
  { code: 'NL', name: 'Netherlands', currency: 'EUR', locale: 'nl-NL' },
  { code: 'NZ', name: 'New Zealand', currency: 'NZD', locale: 'en-NZ' },
  { code: 'NO', name: 'Norway', currency: 'NOK', locale: 'nb-NO' },
  { code: 'PA', name: 'Panama', currency: 'USD', locale: 'es-PA' },
  { code: 'PH', name: 'Philippines', currency: 'PHP', locale: 'en-PH' },
  { code: 'PL', name: 'Poland', currency: 'PLN', locale: 'pl-PL' },
  { code: 'PT', name: 'Portugal', currency: 'EUR', locale: 'pt-PT' },
  { code: 'PR', name: 'Puerto Rico', currency: 'USD', locale: 'en-PR' },
  { code: 'RO', name: 'Romania', currency: 'RON', locale: 'ro-RO' },
  { code: 'SM', name: 'San Marino', currency: 'EUR', locale: 'it-SM' },
  { code: 'SG', name: 'Singapore', currency: 'SGD', locale: 'en-SG' },
  { code: 'SK', name: 'Slovakia', currency: 'EUR', locale: 'sk-SK' },
  { code: 'SI', name: 'Slovenia', currency: 'EUR', locale: 'sl-SI' },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR', locale: 'en-ZA' },
  { code: 'KR', name: 'South Korea', currency: 'KRW', locale: 'ko-KR' },
  { code: 'ES', name: 'Spain', currency: 'EUR', locale: 'es-ES' },
  { code: 'SE', name: 'Sweden', currency: 'SEK', locale: 'sv-SE' },
  { code: 'CH', name: 'Switzerland', currency: 'CHF', locale: 'de-CH' },
  { code: 'TH', name: 'Thailand', currency: 'THB', locale: 'th-TH' },
  { code: 'TR', name: 'Turkey', currency: 'TRY', locale: 'tr-TR' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', locale: 'en-GB' },
  { code: 'US', name: 'United States', currency: 'USD', locale: 'en-US' },
  { code: 'AD', name: 'Andorra', currency: 'EUR', locale: 'ca-AD' },
];

export const SUPPORTED_COUNTRIES: readonly CountryInfo[] = [...RAW_SUPPORTED_COUNTRIES].sort((a, b) =>
  a.name.localeCompare(b.name)
);

const COUNTRY_BY_CODE = new Map<string, CountryInfo>(
  SUPPORTED_COUNTRIES.map((c) => [c.code, c])
);

const UNSUPPORTED_CURRENCY_HINTS: Record<string, { code: string; fallback: CurrencyCode }> = {
  AE: { code: 'AED', fallback: 'USD' },
  AR: { code: 'ARS', fallback: 'USD' },
  BD: { code: 'BDT', fallback: 'USD' },
  BW: { code: 'BWP', fallback: 'ZAR' },
  CL: { code: 'CLP', fallback: 'USD' },
  CO: { code: 'COP', fallback: 'USD' },
  EG: { code: 'EGP', fallback: 'USD' },
  FJ: { code: 'FJD', fallback: 'AUD' },
  GH: { code: 'GHS', fallback: 'USD' },
  KE: { code: 'KES', fallback: 'USD' },
  KW: { code: 'KWD', fallback: 'USD' },
  LK: { code: 'LKR', fallback: 'USD' },
  MA: { code: 'MAD', fallback: 'EUR' },
  MU: { code: 'MUR', fallback: 'USD' },
  MZ: { code: 'MZN', fallback: 'ZAR' },
  NG: { code: 'NGN', fallback: 'USD' },
  PE: { code: 'PEN', fallback: 'USD' },
  PK: { code: 'PKR', fallback: 'USD' },
  QA: { code: 'QAR', fallback: 'USD' },
  SA: { code: 'SAR', fallback: 'USD' },
  TW: { code: 'TWD', fallback: 'USD' },
  TZ: { code: 'TZS', fallback: 'USD' },
  UA: { code: 'UAH', fallback: 'EUR' },
  UG: { code: 'UGX', fallback: 'USD' },
  UY: { code: 'UYU', fallback: 'USD' },
  VN: { code: 'VND', fallback: 'USD' },
  ZM: { code: 'ZMW', fallback: 'USD' },
  ZW: { code: 'ZWG', fallback: 'USD' },
};

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  // Africa
  'Africa/Johannesburg': 'ZA',
  'Africa/Windhoek': 'NA',
  'Africa/Maseru': 'LS',
  'Africa/Mbabane': 'SZ',
  'Africa/Gaborone': 'BW',
  'Africa/Harare': 'ZW',
  'Africa/Maputo': 'MZ',
  'Africa/Lusaka': 'ZM',
  'Africa/Nairobi': 'KE',
  'Africa/Lagos': 'NG',
  'Africa/Accra': 'GH',
  'Africa/Cairo': 'EG',
  'Africa/Casablanca': 'MA',
  'Africa/Dar_es_Salaam': 'TZ',
  'Africa/Kampala': 'UG',
  'Africa/Ceuta': 'ES',
  'Indian/Mauritius': 'MU',

  // Europe
  'Europe/London': 'GB',
  'Europe/Belfast': 'GB',
  'Europe/Guernsey': 'GB',
  'Europe/Jersey': 'GB',
  'Europe/Isle_of_Man': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Busingen': 'DE',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Luxembourg': 'LU',
  'Europe/Madrid': 'ES',
  'Atlantic/Canary': 'ES',
  'Europe/Lisbon': 'PT',
  'Atlantic/Madeira': 'PT',
  'Atlantic/Azores': 'PT',
  'Europe/Rome': 'IT',
  'Europe/Vienna': 'AT',
  'Europe/Helsinki': 'FI',
  'Europe/Mariehamn': 'FI',
  'Europe/Athens': 'GR',
  'Europe/Tallinn': 'EE',
  'Europe/Riga': 'LV',
  'Europe/Vilnius': 'LT',
  'Europe/Bratislava': 'SK',
  'Europe/Ljubljana': 'SI',
  'Europe/Zagreb': 'HR',
  'Europe/Malta': 'MT',
  'Asia/Nicosia': 'CY',
  'Europe/Nicosia': 'CY',
  'Europe/Sofia': 'BG',
  'Europe/Andorra': 'AD',
  'Europe/Monaco': 'MC',
  'Europe/San_Marino': 'SM',
  'Europe/Podgorica': 'ME',
  'Europe/Zurich': 'CH',
  'Europe/Vaduz': 'LI',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Arctic/Longyearbyen': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ',
  'Europe/Budapest': 'HU',
  'Europe/Bucharest': 'RO',
  'Europe/Istanbul': 'TR',
  'Asia/Istanbul': 'TR',
  'Atlantic/Reykjavik': 'IS',
  'Europe/Kyiv': 'UA',
  'Europe/Kiev': 'UA',
  GB: 'GB',
  'GB-Eire': 'GB',
  Eire: 'IE',
  Portugal: 'PT',
  Poland: 'PL',
  Iceland: 'IS',
  Turkey: 'TR',

  // Asia & Middle East
  'Asia/Tokyo': 'JP',
  Japan: 'JP',
  'Asia/Seoul': 'KR',
  ROK: 'KR',
  'Asia/Shanghai': 'CN',
  'Asia/Chongqing': 'CN',
  'Asia/Chungking': 'CN',
  'Asia/Harbin': 'CN',
  'Asia/Urumqi': 'CN',
  'Asia/Kashgar': 'CN',
  PRC: 'CN',
  'Asia/Hong_Kong': 'HK',
  Hongkong: 'HK',
  'Asia/Singapore': 'SG',
  Singapore: 'SG',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Bangkok': 'TH',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Kuching': 'MY',
  'Asia/Jakarta': 'ID',
  'Asia/Pontianak': 'ID',
  'Asia/Makassar': 'ID',
  'Asia/Jayapura': 'ID',
  'Asia/Manila': 'PH',
  'Asia/Jerusalem': 'IL',
  'Asia/Tel_Aviv': 'IL',
  Israel: 'IL',
  'Asia/Taipei': 'TW',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Saigon': 'VN',
  'Asia/Karachi': 'PK',
  'Asia/Dhaka': 'BD',
  'Asia/Colombo': 'LK',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',

  // Oceania
  'Pacific/Auckland': 'NZ',
  'Pacific/Chatham': 'NZ',
  NZ: 'NZ',
  'Pacific/Fiji': 'FJ',

  // Canada
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Montreal': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'America/St_Johns': 'CA',
  'America/Regina': 'CA',
  'America/Moncton': 'CA',
  'America/Glace_Bay': 'CA',
  'America/Goose_Bay': 'CA',
  'America/Thunder_Bay': 'CA',
  'America/Nipigon': 'CA',
  'America/Rainy_River': 'CA',
  'America/Atikokan': 'CA',
  'America/Swift_Current': 'CA',
  'America/Whitehorse': 'CA',
  'America/Dawson': 'CA',
  'America/Yellowknife': 'CA',
  'America/Inuvik': 'CA',
  'America/Rankin_Inlet': 'CA',
  'America/Iqaluit': 'CA',
  'America/Creston': 'CA',
  'America/Dawson_Creek': 'CA',
  'America/Fort_Nelson': 'CA',
  'America/Cambridge_Bay': 'CA',
  'America/Resolute': 'CA',
  'America/Coral_Harbour': 'CA',

  // United States
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'America/Detroit': 'US',
  'America/Boise': 'US',
  'America/Juneau': 'US',
  'America/Sitka': 'US',
  'America/Metlakatla': 'US',
  'America/Yakutat': 'US',
  'America/Nome': 'US',
  'America/Adak': 'US',
  'America/Menominee': 'US',
  'Pacific/Honolulu': 'US',
  'America/Puerto_Rico': 'PR',

  // Mexico
  'America/Mexico_City': 'MX',
  'America/Cancun': 'MX',
  'America/Merida': 'MX',
  'America/Monterrey': 'MX',
  'America/Matamoros': 'MX',
  'America/Mazatlan': 'MX',
  'America/Chihuahua': 'MX',
  'America/Ojinaga': 'MX',
  'America/Ciudad_Juarez': 'MX',
  'America/Hermosillo': 'MX',
  'America/Tijuana': 'MX',
  'America/Bahia_Banderas': 'MX',

  // Brazil
  'America/Sao_Paulo': 'BR',
  'America/Fortaleza': 'BR',
  'America/Recife': 'BR',
  'America/Araguaina': 'BR',
  'America/Maceio': 'BR',
  'America/Bahia': 'BR',
  'America/Belem': 'BR',
  'America/Santarem': 'BR',
  'America/Manaus': 'BR',
  'America/Porto_Velho': 'BR',
  'America/Boa_Vista': 'BR',
  'America/Cuiaba': 'BR',
  'America/Campo_Grande': 'BR',
  'America/Rio_Branco': 'BR',
  'America/Eirunepe': 'BR',
  'America/Noronha': 'BR',

  // Other Americas
  'America/Buenos_Aires': 'AR',
  'America/Santiago': 'CL',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Guayaquil': 'EC',
  'America/Panama': 'PA',
  'America/El_Salvador': 'SV',
  'America/Montevideo': 'UY',
};

const REGION_PREFS_STORAGE_KEY = 'planterra_region_prefs';
const ISO2_RE = /^[A-Z]{2}$/;
const IGNORED_COUNTRY_CODES = new Set(['XX', 'T1', 'ZZ', 'EU', 'UN']);

export type RegionDetectionSource = 'gps' | 'timezone' | 'network' | 'locale' | 'default' | 'manual';

export interface RegionPreferences {
  mode: 'auto' | 'manual';
  manualCountryCode: string;
  manualCurrency: CurrencyCode;
  gpsCountryCode?: string;
  gpsLabel?: string;
  gpsCountryName?: string;
}

export interface ServerRegionHint {
  countryCode: string | null;
  countryName?: string | null;
  city?: string | null;
  source: 'gps' | 'network' | 'accept-language' | 'none';
}

export interface ResolvedRegion {
  countryCode: string;
  countryName: string;
  currency: CurrencyCode;
  locale: string;
  mode: 'auto' | 'manual';
  source: RegionDetectionSource;
  sourceDetail: string;
  currencyNote?: string;
  unsupportedLocalCurrency?: string;
}

export interface BrowserRegionEnv {
  timeZone?: string | null;
  languages?: readonly string[] | null;
}

function normalizeCountryCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  if (!ISO2_RE.test(code) || IGNORED_COUNTRY_CODES.has(code)) return null;
  return code;
}

export function getCountryInfo(code: string): CountryInfo | undefined {
  return COUNTRY_BY_CODE.get(code.trim().toUpperCase());
}

export function getCountryDisplayName(code: string, fallback?: string | null): string {
  const known = COUNTRY_BY_CODE.get(code);
  if (known) return known.name;
  if (fallback && fallback.trim().length > 0) return fallback.trim();
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(['en'], { type: 'region' });
      const resolved = display.of(code);
      if (resolved && resolved !== code) return resolved;
    }
  } catch {
    // ignore Intl fallback errors
  }
  return code;
}

export function countryCodeFromTimeZone(timeZone: string | null | undefined): string | null {
  if (!timeZone || typeof timeZone !== 'string') return null;
  const tz = timeZone.trim();
  if (!tz || tz === 'UTC' || tz === 'GMT' || tz.startsWith('Etc/')) return null;

  const direct = TIMEZONE_TO_COUNTRY[tz];
  if (direct) return direct;

  if (tz.startsWith('Australia/')) return 'AU';
  if (tz.startsWith('Canada/')) return 'CA';
  if (tz.startsWith('US/')) return 'US';
  if (tz.startsWith('America/Indiana/') || tz.startsWith('America/Kentucky/') || tz.startsWith('America/North_Dakota/')) {
    return 'US';
  }
  if (tz.startsWith('America/Argentina/')) return 'AR';
  if (tz.startsWith('Brazil/')) return 'BR';
  if (tz.startsWith('Mexico/')) return 'MX';
  return null;
}

function extractRegionFromLocaleTag(tag: string): string | null {
  const cleaned = tag.trim();
  if (!cleaned) return null;
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.Locale === 'function') {
      const loc = new Intl.Locale(cleaned);
      const region = normalizeCountryCode(loc.region);
      if (region) return region;
    }
  } catch {
    // fall back to regex parsing
  }
  const match = cleaned.match(/[-_]([A-Za-z]{2})(?:$|[-_])/);
  return match ? normalizeCountryCode(match[1]) : null;
}

export function detectBrowserEnvironment(override?: BrowserRegionEnv): { timeZone: string | null; languages: string[] } {
  let timeZone: string | null = null;
  if (override && 'timeZone' in override) {
    timeZone = typeof override.timeZone === 'string' ? override.timeZone : null;
  } else {
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
      timeZone = null;
    }
  }

  let languages: string[] = [];
  if (override && 'languages' in override) {
    languages = Array.isArray(override.languages)
      ? override.languages.filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
      : [];
  } else if (typeof navigator !== 'undefined') {
    const raw =
      Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : [];
    languages = raw.filter((l): l is string => typeof l === 'string' && l.trim().length > 0);
  }

  return { timeZone, languages };
}

export function createDefaultRegionPreferences(env?: BrowserRegionEnv): RegionPreferences {
  const { timeZone, languages } = detectBrowserEnvironment(env);
  let detected = countryCodeFromTimeZone(timeZone);
  if (!detected) {
    for (const lang of languages) {
      const region = extractRegionFromLocaleTag(lang);
      if (region) {
        detected = region;
        break;
      }
    }
  }
  const matched = detected ? COUNTRY_BY_CODE.get(detected) : undefined;
  return {
    mode: 'auto',
    manualCountryCode: matched?.code || 'US',
    manualCurrency: matched?.currency || 'USD',
  };
}

export function loadRegionPreferences(env?: BrowserRegionEnv): RegionPreferences {
  const fallback = createDefaultRegionPreferences(env);
  try {
    const raw = localStorage.getItem(REGION_PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<RegionPreferences>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const mode = parsed.mode === 'manual' ? 'manual' : 'auto';
    const rawManualCode = normalizeCountryCode(parsed.manualCountryCode);
    const manualCountry = rawManualCode ? COUNTRY_BY_CODE.get(rawManualCode) : undefined;
    const manualCountryCode = manualCountry?.code || fallback.manualCountryCode;
    const manualCurrency = isSupportedCurrency(parsed.manualCurrency)
      ? parsed.manualCurrency
      : manualCountry?.currency || fallback.manualCurrency;
    const gpsCountryCode = normalizeCountryCode(parsed.gpsCountryCode) || undefined;
    const gpsLabel =
      gpsCountryCode && typeof parsed.gpsLabel === 'string' && parsed.gpsLabel.trim().length > 0
        ? parsed.gpsLabel.trim().slice(0, 120)
        : undefined;
    const gpsCountryName =
      gpsCountryCode && typeof parsed.gpsCountryName === 'string' && parsed.gpsCountryName.trim().length > 0
        ? parsed.gpsCountryName.trim().slice(0, 80)
        : undefined;
    return {
      mode,
      manualCountryCode,
      manualCurrency,
      gpsCountryCode,
      gpsLabel,
      gpsCountryName,
    };
  } catch {
    return fallback;
  }
}

export function saveRegionPreferences(prefs: RegionPreferences): void {
  try {
    localStorage.setItem(REGION_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage access errors
  }
}

function buildResolvedFromCountry(
  countryCode: string,
  meta: {
    mode: 'auto' | 'manual';
    source: RegionDetectionSource;
    sourceDetail: string;
    fallbackName?: string | null;
    overrideCurrency?: CurrencyCode;
  }
): ResolvedRegion {
  const known = COUNTRY_BY_CODE.get(countryCode);
  if (known) {
    const currency = meta.overrideCurrency || known.currency;
    return {
      countryCode: known.code,
      countryName: known.name,
      currency,
      locale: known.locale,
      mode: meta.mode,
      source: meta.source,
      sourceDetail: meta.sourceDetail,
      currencyNote: currency === known.currency ? known.currencyNote : undefined,
    };
  }

  const hint = UNSUPPORTED_CURRENCY_HINTS[countryCode];
  const currency = meta.overrideCurrency || hint?.fallback || 'USD';
  return {
    countryCode,
    countryName: getCountryDisplayName(countryCode, meta.fallbackName),
    currency,
    locale: 'en-US',
    mode: meta.mode,
    source: meta.source,
    sourceDetail: meta.sourceDetail,
    unsupportedLocalCurrency: !meta.overrideCurrency ? hint?.code || 'local' : undefined,
  };
}

/**
 * Resolves active country, currency, and number locale.
 * In `auto` mode, priority is:
 *   1. Explicit user-triggered GPS detection (if saved)
 *   2. Browser IANA timezone (accurate even when Chrome UI language is en-US abroad)
 *   3. Server reverse-proxy country header (e.g. CDN / Cloud edge)
 *   4. Browser locale region subtag (`navigator.languages`)
 *   5. Server `Accept-Language` header region
 *   6. Default fallback (`US` / `USD`)
 */
export function resolveRegion(
  prefs: RegionPreferences,
  serverHint?: ServerRegionHint | null,
  browserEnv?: BrowserRegionEnv
): ResolvedRegion {
  if (prefs.mode === 'manual') {
    const code = normalizeCountryCode(prefs.manualCountryCode) || 'US';
    const currency = isSupportedCurrency(prefs.manualCurrency) ? prefs.manualCurrency : undefined;
    return buildResolvedFromCountry(code, {
      mode: 'manual',
      source: 'manual',
      sourceDetail: 'Selected manually in Settings',
      overrideCurrency: currency,
    });
  }

  const gpsCode = normalizeCountryCode(prefs.gpsCountryCode);
  if (gpsCode) {
    return buildResolvedFromCountry(gpsCode, {
      mode: 'auto',
      source: 'gps',
      sourceDetail: prefs.gpsLabel
        ? `Detected via GPS (${prefs.gpsLabel})`
        : 'Detected via GPS location',
      fallbackName: prefs.gpsCountryName,
    });
  }

  const { timeZone, languages } = detectBrowserEnvironment(browserEnv);
  const tzCountry = countryCodeFromTimeZone(timeZone);
  if (tzCountry) {
    return buildResolvedFromCountry(tzCountry, {
      mode: 'auto',
      source: 'timezone',
      sourceDetail: `Detected from timezone (${timeZone})`,
    });
  }

  const networkCode =
    serverHint?.source === 'network' ? normalizeCountryCode(serverHint.countryCode) : null;
  if (networkCode) {
    return buildResolvedFromCountry(networkCode, {
      mode: 'auto',
      source: 'network',
      sourceDetail: 'Detected from network region header',
      fallbackName: serverHint?.countryName,
    });
  }

  for (const tag of languages) {
    const region = extractRegionFromLocaleTag(tag);
    if (region) {
      return buildResolvedFromCountry(region, {
        mode: 'auto',
        source: 'locale',
        sourceDetail: `Detected from browser region (${tag})`,
      });
    }
  }

  const acceptLangCode =
    serverHint?.source === 'accept-language' ? normalizeCountryCode(serverHint.countryCode) : null;
  if (acceptLangCode) {
    return buildResolvedFromCountry(acceptLangCode, {
      mode: 'auto',
      source: 'locale',
      sourceDetail: 'Detected from browser language preference',
      fallbackName: serverHint?.countryName,
    });
  }

  return buildResolvedFromCountry('US', {
    mode: 'auto',
    source: 'default',
    sourceDetail: 'Default fallback (no regional timezone or locale found)',
  });
}

async function reverseGeocodeClientNominatim(coords: {
  latitude: number;
  longitude: number;
}): Promise<ServerRegionHint | null> {
  try {
    const roundedLat = (Math.round(coords.latitude * 20) / 20).toFixed(2);
    const roundedLon = (Math.round(coords.longitude * 20) / 20).toFixed(2);
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', roundedLat);
    url.searchParams.set('lon', roundedLon);
    url.searchParams.set('zoom', '10');
    url.searchParams.set('accept-language', 'en');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(url.toString(), { signal: controller.signal }).finally(() =>
      clearTimeout(timer)
    );
    if (!resp.ok) return null;

    const body = (await resp.json().catch(() => null)) as { address?: Record<string, unknown> } | null;
    const addr = body?.address && typeof body.address === 'object' ? body.address : {};
    const countryCode = normalizeCountryCode(addr.country_code);
    const countryName = typeof addr.country === 'string' && addr.country.trim()
      ? addr.country.trim().slice(0, 80)
      : null;
    const rawCity =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.suburb ||
      addr.state ||
      addr.region ||
      addr.county;
    const city = typeof rawCity === 'string' && rawCity.trim() ? rawCity.trim().slice(0, 80) : null;

    if (!countryCode) return null;
    return {
      countryCode,
      countryName,
      city,
      source: 'gps',
    };
  } catch {
    return null;
  }
}

export async function fetchServerRegion(coords?: {
  latitude: number;
  longitude: number;
}): Promise<ServerRegionHint> {
  const url = coords
    ? `/api/region/detect?lat=${encodeURIComponent(coords.latitude.toFixed(4))}&lon=${encodeURIComponent(coords.longitude.toFixed(4))}`
    : '/api/region/detect';

  try {
    const res = await fetch(url);
    const data = await res.json().catch(() => null);
    if (res.ok && data && typeof data === 'object') {
      const source =
        data.source === 'gps' || data.source === 'network' || data.source === 'accept-language'
          ? data.source
          : 'none';
      const parsed: ServerRegionHint = {
        countryCode: normalizeCountryCode(data.countryCode),
        countryName: typeof data.countryName === 'string' ? data.countryName : null,
        city: typeof data.city === 'string' ? data.city : null,
        source,
      };
      if (parsed.countryCode || !coords) {
        return parsed;
      }
    }
  } catch {
    // Fall through to client-side lookup when backend API is unavailable (e.g. desktop app).
  }

  if (coords) {
    const direct = await reverseGeocodeClientNominatim(coords);
    if (direct) return direct;
    throw new Error('Could not resolve those coordinates right now. Try searching by city name or selecting manually.');
  }

  return { countryCode: null, countryName: null, city: null, source: 'none' };
}

/**
 * Looks up a city or region directly via Open-Meteo geocoding (works in both web and desktop builds).
 */
export async function lookupLocationByName(query: string): Promise<{
  label: string;
  city: string;
  countryCode: string | null;
  countryName: string | null;
  timezone: string | null;
  hemisphere: 'Northern' | 'Southern';
  latitude: number;
  longitude: number;
}> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    throw new Error('Enter at least 2 characters to search for a city or region.');
  }

  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '5');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const resp = await fetch(url.toString(), { signal: controller.signal }).finally(() =>
    clearTimeout(timer)
  );
  if (!resp.ok) {
    throw new Error(`Location search failed (HTTP ${resp.status}).`);
  }

  const data = (await resp.json().catch(() => null)) as {
    results?: Array<{
      name?: unknown;
      admin1?: unknown;
      country?: unknown;
      country_code?: unknown;
      timezone?: unknown;
      latitude?: unknown;
      longitude?: unknown;
    }>;
  } | null;

  const first = Array.isArray(data?.results) ? data.results[0] : undefined;
  if (!first || typeof first.latitude !== 'number' || typeof first.longitude !== 'number') {
    throw new Error(`No location found matching "${trimmed}". Try a nearby city name.`);
  }

  const city = typeof first.name === 'string' && first.name.trim() ? first.name.trim() : trimmed;
  const region = typeof first.admin1 === 'string' && first.admin1.trim() ? first.admin1.trim() : null;
  const countryName = typeof first.country === 'string' && first.country.trim() ? first.country.trim() : null;
  const countryCode = normalizeCountryCode(first.country_code);
  const timezone = typeof first.timezone === 'string' && first.timezone.trim() ? first.timezone.trim() : null;
  const parts = [city, region && region !== city ? region : null, countryName].filter(Boolean);

  return {
    label: parts.join(', '),
    city,
    countryCode,
    countryName,
    timezone,
    hemisphere: first.latitude < 0 ? 'Southern' : 'Northern',
    latitude: first.latitude,
    longitude: first.longitude,
  };
}

/**
 * Explicitly triggered by the user clicking "Detect with GPS" inside Settings or New Project.
 * Never called automatically on page load.
 */
export async function detectRegionWithGps(): Promise<{
  countryCode: string;
  countryName?: string;
  label?: string;
  city?: string;
  latitude: number;
  longitude: number;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Location access is not supported in this browser or desktop window. Search by city name or select manually.');
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 300000,
    });
  }).catch((err: GeolocationPositionError | Error) => {
    if ('code' in err) {
      if (err.code === err.PERMISSION_DENIED) {
        throw new Error('Location permission was denied (or blocked by this window). Search by city name or choose your country manually.');
      }
      if (err.code === err.TIMEOUT) {
        throw new Error('Location request timed out. Try again or search by city name.');
      }
    }
    throw new Error('Unable to read your device location right now. Try searching by city name.');
  });

  const latitude = position.coords.latitude;
  const longitude = position.coords.longitude;

  const hint = await fetchServerRegion({ latitude, longitude });

  if (!hint.countryCode) {
    throw new Error('Could not match those coordinates to a country. Choose your country manually below.');
  }

  const countryName = getCountryDisplayName(hint.countryCode, hint.countryName);
  const label = hint.city ? `${hint.city}, ${countryName}` : countryName;
  return {
    countryCode: hint.countryCode,
    countryName,
    label,
    city: hint.city || undefined,
    latitude,
    longitude,
  };
}
