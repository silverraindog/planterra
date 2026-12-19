import { CurrencyCode, ExchangeRateSnapshot, getCurrencyMeta, isSupportedCurrency } from '../types/project';

const FX_STORAGE_PREFIX = 'planterra_fx_v2_rates_';
const CLIENT_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour client freshness

export function getCachedExchangeRates(base: CurrencyCode): ExchangeRateSnapshot | null {
  try {
    const raw = localStorage.getItem(`${FX_STORAGE_PREFIX}${base}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExchangeRateSnapshot;
    if (
      parsed &&
      parsed.base === base &&
      parsed.rates &&
      typeof parsed.rates === 'object' &&
      typeof parsed.fetchedAt === 'string'
    ) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function isSnapshotFresh(snapshot: ExchangeRateSnapshot | null): boolean {
  if (!snapshot) return false;
  const age = Date.now() - new Date(snapshot.fetchedAt).getTime();
  return Number.isFinite(age) && age >= 0 && age < CLIENT_CACHE_TTL_MS;
}

export async function fetchExchangeRates(
  base: CurrencyCode,
  options?: { force?: boolean }
): Promise<ExchangeRateSnapshot> {
  const params = new URLSearchParams({ base });
  if (options?.force) params.set('force', '1');
  let data: Record<string, any> | null = null;

  try {
    const res = await fetch(`/api/currency/rates?${params.toString()}`);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('application/json') || ct.includes('+json')) {
      const parsed = await res.json().catch(() => null);
      if (res.ok && parsed && parsed.rates) {
        data = parsed;
      } else if (!res.ok) {
        throw new Error(parsed?.error || `Exchange rate lookup failed (HTTP ${res.status}).`);
      }
    }
  } catch (err: unknown) {
    if (!(err instanceof TypeError)) {
      throw err;
    }
  }

  if (!data) {
    const directRes = await fetch(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}`);
    const directData = await directRes.json().catch(() => null);
    if (!directRes.ok || !directData || !directData.rates) {
      throw new Error(`Exchange rate lookup failed (HTTP ${directRes.status}).`);
    }
    data = {
      ...directData,
      source: 'Frankfurter (ECB Direct)',
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
  }

  if (!data || !data.rates) {
    throw new Error('Exchange rate response was empty.');
  }

  const sanitizedRates: Record<string, number> = { [base]: 1 };
  for (const [k, v] of Object.entries(data.rates as Record<string, unknown>)) {
    const num = Number(v);
    if (isSupportedCurrency(k) && Number.isFinite(num) && num > 0) {
      sanitizedRates[k] = num;
    }
  }

  const snapshot: ExchangeRateSnapshot = {
    base,
    rates: sanitizedRates,
    date: typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10),
    fetchedAt: typeof data.fetchedAt === 'string' ? data.fetchedAt : new Date().toISOString(),
    source: typeof data.source === 'string' ? data.source : 'Live FX',
    cached: Boolean(data.cached),
  };

  try {
    localStorage.setItem(`${FX_STORAGE_PREFIX}${base}`, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }

  return snapshot;
}

export interface ResolvedRate {
  rate: number; // Multiply amount in `from` by `rate` to get `to`
  isCustom: boolean;
}

/**
 * Resolves the exchange rate `1 from = rate to` using custom manual overrides
 * (defined as `1 baseCurrency = customRates[code] code`) first, then live snapshot rates.
 * Returns null if no real rate is available (never invents a rate).
 */
export function resolveConversionRate(
  from: CurrencyCode,
  to: CurrencyCode,
  baseCurrency: CurrencyCode,
  snapshot: ExchangeRateSnapshot | null,
  customRates?: Partial<Record<CurrencyCode, number>>
): ResolvedRate | null {
  if (from === to) return { rate: 1, isCustom: false };

  const ratePerBase = (code: CurrencyCode): { val: number; custom: boolean } | null => {
    if (code === baseCurrency) return { val: 1, custom: false };
    const override = customRates?.[code];
    if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
      return { val: override, custom: true };
    }
    if (snapshot && snapshot.base === baseCurrency) {
      const live = snapshot.rates[code];
      if (typeof live === 'number' && Number.isFinite(live) && live > 0) {
        return { val: live, custom: false };
      }
    }
    // Cross-rate from snapshot with a different base while refetching
    if (snapshot) {
      const sBase = snapshot.rates[baseCurrency];
      const sCode = snapshot.rates[code];
      if (
        typeof sBase === 'number' &&
        Number.isFinite(sBase) &&
        sBase > 0 &&
        typeof sCode === 'number' &&
        Number.isFinite(sCode) &&
        sCode > 0
      ) {
        return { val: sCode / sBase, custom: false };
      }
    }
    return null;
  };

  const rFrom = ratePerBase(from);
  const rTo = ratePerBase(to);
  if (!rFrom || !rTo) return null;
  return {
    rate: rTo.val / rFrom.val,
    isCustom: rFrom.custom || rTo.custom,
  };
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function getMoneyFormatter(
  currency: CurrencyCode,
  compact = false,
  wholeOnly = false,
  locale = 'en-US'
): Intl.NumberFormat {
  const meta = getCurrencyMeta(currency);
  const decimals = wholeOnly ? 0 : meta.decimals;
  const safeLocale = typeof locale === 'string' && locale.trim().length > 0 ? locale.trim() : 'en-US';
  const key = `${safeLocale}|${currency}|${compact ? 1 : 0}|${decimals}`;
  const existing = formatterCache.get(key);
  if (existing) return existing;

  const opts: Intl.NumberFormatOptions = {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: compact ? 'compact' : 'standard',
    minimumFractionDigits: compact ? 0 : decimals,
    maximumFractionDigits: compact ? 1 : decimals,
  };
  let fmt: Intl.NumberFormat;
  try {
    fmt = new Intl.NumberFormat(safeLocale, opts);
  } catch {
    fmt = new Intl.NumberFormat('en-US', opts);
  }
  if (formatterCache.size > 120) {
    const first = formatterCache.keys().next().value;
    if (first) formatterCache.delete(first);
  }
  formatterCache.set(key, fmt);
  return fmt;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { compact?: boolean; whole?: boolean; locale?: string }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return getMoneyFormatter(
      currency,
      Boolean(options?.compact),
      Boolean(options?.whole),
      options?.locale
    ).format(safe);
  } catch {
    const meta = getCurrencyMeta(currency);
    return `${meta.symbol}${safe.toFixed(meta.decimals)}`;
  }
}

export function formatSignedMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { whole?: boolean; locale?: string }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) < 0.005) return formatMoney(0, currency, options);
  const prefix = safe > 0 ? '+' : '-';
  return `${prefix}${formatMoney(Math.abs(safe), currency, options)}`;
}

export function formatCompactAxisMoney(amount: number, currency: CurrencyCode, locale?: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (safe === 0) {
    return formatMoney(0, currency, { whole: true, locale });
  }
  return formatMoney(safe, currency, {
    compact: Math.abs(safe) >= 1000,
    whole: Math.abs(safe) < 1000,
    locale,
  });
}

export function formatExchangeRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '—';
  if (rate >= 100) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(4);
  return rate.toFixed(5);
}
