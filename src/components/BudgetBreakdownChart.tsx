import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BarChart3, Globe, Layers, PieChart as PieChartIcon, Plus, X } from 'lucide-react';
import { CurrencyCode, MaterialItem } from '../types/project';
import { formatCompactAxisMoney, formatMoney } from '../services/currencyService';

interface BudgetBreakdownChartProps {
  materials: MaterialItem[];
  theme: 'dark' | 'light';
  currencyCode?: CurrencyCode;
  baseCurrency?: CurrencyCode;
  exchangeRate?: number;
  locale?: string;
  regionLabel?: string;
  isAutoCurrency?: boolean;
  targetCurrencyCode?: CurrencyCode;
  isLoadingRates?: boolean;
  onOpenSettings?: () => void;
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
  onAddMaterial?: () => void;
  onViewAllMaterials?: () => void;
  compact?: boolean;
}

type ChartMode = 'donut' | 'bar' | 'status';

interface CategoryDatum {
  category: string;
  total: number;
  acquired: number;
  remaining: number;
  itemCount: number;
  acquiredCount: number;
  share: number;
  color: string;
  swatchClass: string;
}

const SERIES_PALETTE = [
  { light: '#047857', dark: '#10b981', swatchClass: 'bg-emerald-700 dark:bg-emerald-500' },
  { light: '#0369a1', dark: '#38bdf8', swatchClass: 'bg-sky-700 dark:bg-sky-400' },
  { light: '#b45309', dark: '#f59e0b', swatchClass: 'bg-amber-700 dark:bg-amber-500' },
  { light: '#0f766e', dark: '#2dd4bf', swatchClass: 'bg-teal-700 dark:bg-teal-400' },
  { light: '#be123c', dark: '#fb7185', swatchClass: 'bg-rose-700 dark:bg-rose-400' },
  { light: '#6d28d9', dark: '#a78bfa', swatchClass: 'bg-violet-700 dark:bg-violet-400' },
  { light: '#c2410c', dark: '#fb923c', swatchClass: 'bg-orange-700 dark:bg-orange-400' },
  { light: '#57534e', dark: '#a8a29e', swatchClass: 'bg-stone-600 dark:bg-stone-400' },
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: CategoryDatum }>;
  currencyCode: CurrencyCode;
  locale?: string;
}

const BudgetTooltip: React.FC<CustomTooltipProps> = ({ active, payload, currencyCode, locale }) => {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;

  const fmt = (v: number) => formatMoney(v, currencyCode, { whole: true, locale });

  return (
    <div className="bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-xl px-3 py-2.5 shadow-lg text-xs text-stone-900 dark:text-stone-100 min-w-[180px] space-y-1.5">
      <div className="flex items-center gap-2 font-semibold">
        <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-[2px] shrink-0 ${datum.swatchClass}`} />
        <span className="truncate">{datum.category}</span>
      </div>
      <div className="flex items-center justify-between gap-4 pt-1 border-t border-paper-200 dark:border-stone-800">
        <span className="text-stone-600 dark:text-stone-400">Estimated</span>
        <span className="font-mono tabular-nums font-semibold">
          {fmt(datum.total)} ({datum.share.toFixed(datum.share < 1 ? 1 : 0)}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-emerald-700 dark:text-emerald-400">Acquired</span>
        <span className="font-mono tabular-nums">{fmt(datum.acquired)}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-amber-700 dark:text-amber-400">Remaining</span>
        <span className="font-mono tabular-nums">{fmt(datum.remaining)}</span>
      </div>
      <div className="text-[11px] text-stone-600 dark:text-stone-400 pt-0.5 tabular-nums">
        {datum.acquiredCount} of {datum.itemCount} {datum.itemCount === 1 ? 'item' : 'items'} acquired
      </div>
    </div>
  );
};

export const BudgetBreakdownChart: React.FC<BudgetBreakdownChartProps> = ({
  materials,
  theme,
  currencyCode = 'USD',
  baseCurrency,
  exchangeRate = 1,
  locale,
  regionLabel,
  isAutoCurrency = false,
  targetCurrencyCode,
  isLoadingRates = false,
  onOpenSettings,
  selectedCategory = 'all',
  onSelectCategory,
  onAddMaterial,
  onViewAllMaterials,
  compact = false,
}) => {
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 1;
  const formatCurrency = (value: number) => formatMoney(value, currencyCode, { whole: true, locale });
  const formatAxisDollar = (value: number) => formatCompactAxisMoney(value, currencyCode, locale);
  const isConverting = Boolean(isLoadingRates && targetCurrencyCode && targetCurrencyCode !== currencyCode);
  const isConverted = Boolean(baseCurrency && currencyCode !== baseCurrency);
  const [chartMode, setChartMode] = useState<ChartMode>('donut');
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const isDark = theme === 'dark';

  const { data, totalCost, acquiredCost, remainingCost, remainingItems } = useMemo(() => {
    const grouped = new Map<
      string,
      { total: number; acquired: number; itemCount: number; acquiredCount: number }
    >();

    let total = 0;
    let acquired = 0;
    let pendingItems = 0;

    for (const mat of materials) {
      const cat = (mat.category || 'Other').trim() || 'Other';
      const cost = Math.max(0, Number(mat.estimatedCost) || 0) * safeRate;
      total += cost;
      if (mat.purchased) {
        acquired += cost;
      } else {
        pendingItems += 1;
      }

      const prev = grouped.get(cat) || { total: 0, acquired: 0, itemCount: 0, acquiredCount: 0 };
      prev.total += cost;
      if (mat.purchased) {
        prev.acquired += cost;
        prev.acquiredCount += 1;
      }
      prev.itemCount += 1;
      grouped.set(cat, prev);
    }

    const sorted = Array.from(grouped.entries()).sort((a, b) => b[1].total - a[1].total);
    const items: CategoryDatum[] = sorted.map(([category, stats], idx) => {
      const palette = SERIES_PALETTE[idx % SERIES_PALETTE.length];
      return {
        category,
        total: stats.total,
        acquired: stats.acquired,
        remaining: Math.max(0, stats.total - stats.acquired),
        itemCount: stats.itemCount,
        acquiredCount: stats.acquiredCount,
        share: total > 0 ? (stats.total / total) * 100 : 0,
        color: isDark ? palette.dark : palette.light,
        swatchClass: palette.swatchClass,
      };
    });

    return {
      data: items,
      totalCost: total,
      acquiredCost: acquired,
      remainingCost: Math.max(0, total - acquired),
      remainingItems: pendingItems,
    };
  }, [materials, isDark, safeRate]);

  const acquiredPct = totalCost > 0 ? Math.round((acquiredCost / totalCost) * 100) : 0;
  const topCategory = data[0];
  const activeFilter = selectedCategory !== 'all' ? selectedCategory : null;

  const focusedDatum = useMemo(() => {
    const target = hoveredCategory || activeFilter;
    if (!target) return null;
    return data.find((d) => d.category === target) || null;
  }, [activeFilter, data, hoveredCategory]);

  const handleToggleCategory = (category?: string) => {
    if (!onSelectCategory || !category) return;
    onSelectCategory(selectedCategory === category ? 'all' : category);
  };

  const extractCategoryFromEvent = (entry: unknown): string | undefined => {
    if (!entry || typeof entry !== 'object') return undefined;
    const obj = entry as { category?: string; payload?: { category?: string } };
    return obj.category ?? obj.payload?.category;
  };

  const axisTickColor = isDark ? '#a8a29e' : '#57534e';
  const gridStrokeColor = isDark ? '#292524' : '#e5dfd2';
  const sliceStrokeColor = isDark ? '#221f1d' : '#fcfbf8';
  const cursorFill = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(28,25,23,0.04)';
  const acquiredBarColor = isDark ? '#10b981' : '#047857';
  const remainingBarColor = isDark ? '#f59e0b' : '#d97706';

  const barChartHeight = Math.max(220, data.length * 46 + 24);
  const activeMode: ChartMode = compact ? 'donut' : chartMode;

  return (
    <section
      aria-label="Budget Breakdown by Category"
      className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <PieChartIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>Budget Breakdown by Category</span>
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
            <span>{data.length} {data.length === 1 ? 'category' : 'categories'}</span>
            <span aria-hidden="true">·</span>
            <span>{materials.length} {materials.length === 1 ? 'material' : 'materials'}</span>
            {regionLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {regionLabel} ({isConverting ? `loading ${targetCurrencyCode}…` : `${currencyCode}${isAutoCurrency ? ', auto' : ''}`})
                </span>
              </>
            )}
            {isConverted && (
              <>
                <span aria-hidden="true">·</span>
                <span>Converted from {baseCurrency}</span>
              </>
            )}
            {onSelectCategory && !compact && (
              <>
                <span aria-hidden="true">·</span>
                <span>Select a category to filter the table below</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeFilter && onSelectCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950 transition-colors whitespace-nowrap"
            >
              <span>Filter: {activeFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={`Country and currency settings (${currencyCode})`}
              title={regionLabel ? `${regionLabel} · ${currencyCode} — change in Settings` : `Currency: ${currencyCode} — change in Settings`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="font-mono">{currencyCode}</span>
            </button>
          )}

          {compact && onViewAllMaterials ? (
            <button
              type="button"
              onClick={onViewAllMaterials}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open full budget</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            !compact &&
            data.length > 0 && (
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800"
                role="tablist"
                aria-label="Budget chart view"
              >
                {(
                  [
                    { id: 'donut', label: 'Share', icon: PieChartIcon },
                    { id: 'bar', label: 'Totals', icon: BarChart3 },
                    { id: 'status', label: 'Acquired', icon: Layers },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={chartMode === id}
                    onClick={() => setChartMode(id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      chartMode === id
                        ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      </div>

      {data.length === 0 || totalCost === 0 ? (
        <div className="py-10 text-center border-t border-paper-200 dark:border-stone-800 space-y-3">
          <p className="text-xs text-stone-600 dark:text-stone-400 max-w-sm mx-auto">
            {materials.length === 0
              ? 'Add materials with estimated costs to visualize spending across categories.'
              : `All listed materials currently have a ${formatCurrency(0)} estimated cost. Add a material with a cost to populate the breakdown.`}
          </p>
          {onAddMaterial && (
            <button
              type="button"
              onClick={onAddMaterial}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Material</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Summary Strip (unboxed metrics with hairline dividers) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-3.5 border-y border-paper-200 dark:border-stone-800">
            <div className="min-w-0">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">Total estimated</span>
              <span className="block text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
                {formatCurrency(totalCost)}
              </span>
            </div>
            <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">Acquired</span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(acquiredCost)}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                  {acquiredPct}%
                </span>
              </div>
            </div>
            <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">Remaining</span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  {formatCurrency(remainingCost)}
                </span>
                <span className="text-[11px] tabular-nums text-stone-600 dark:text-stone-400">
                  {remainingItems} left
                </span>
              </div>
            </div>
            <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
              <span className="block text-[11px] text-stone-600 dark:text-stone-400">Largest share</span>
              <div className="mt-0.5 truncate">
                <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {topCategory?.category}
                </span>
                {topCategory && (
                  <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400 ml-1.5">
                    {Math.round(topCategory.share)}%
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Chart + Category Ledger Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Recharts Viewport */}
            <div className="lg:col-span-7 min-w-0">
              {activeMode === 'donut' && (
                <div className="relative h-64 sm:h-72 w-full min-w-0">
                  {/* Centered Total / Focused Readout (below tooltip layer) */}
                  <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center px-6">
                    <span className="text-[11px] text-stone-600 dark:text-stone-400 truncate max-w-[130px]">
                      {focusedDatum ? focusedDatum.category : 'Total budget'}
                    </span>
                    <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5 max-w-[148px] truncate">
                      {formatCurrency(focusedDatum ? focusedDatum.total : totalCost)}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                      {focusedDatum ? `${Math.round(focusedDatum.share)}% of total` : `${acquiredPct}% acquired`}
                    </span>
                  </div>

                  <div className="relative z-10 h-full w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240}>
                      <PieChart>
                        <Pie
                          data={data}
                          dataKey="total"
                          nameKey="category"
                          cx="50%"
                          cy="50%"
                          innerRadius="58%"
                          outerRadius="86%"
                          paddingAngle={data.length > 1 ? 2 : 0}
                          stroke={sliceStrokeColor}
                          strokeWidth={2}
                          animationDuration={300}
                          onClick={(entry) => handleToggleCategory(extractCategoryFromEvent(entry))}
                          onMouseEnter={(entry) => setHoveredCategory(extractCategoryFromEvent(entry) || null)}
                          onMouseLeave={() => setHoveredCategory(null)}
                        >
                          {data.map((entry) => {
                            const dimmed =
                              (activeFilter && activeFilter !== entry.category) ||
                              (!activeFilter && hoveredCategory && hoveredCategory !== entry.category);
                            return (
                              <Cell
                                key={entry.category}
                                fill={entry.color}
                                fillOpacity={dimmed ? 0.3 : 1}
                                className={onSelectCategory ? 'cursor-pointer' : undefined}
                              />
                            );
                          })}
                        </Pie>
                        <Tooltip content={<BudgetTooltip currencyCode={currencyCode} locale={locale} />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {activeMode === 'bar' && (
                <div className="w-full min-w-0">
                  <ResponsiveContainer width="100%" height={barChartHeight} minWidth={0} minHeight={220}>
                    <BarChart
                      data={data}
                      layout="vertical"
                      margin={{ top: 6, right: 18, left: 4, bottom: 4 }}
                      barCategoryGap="24%"
                    >
                      <CartesianGrid stroke={gridStrokeColor} strokeDasharray="3 3" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={formatAxisDollar}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={{ stroke: gridStrokeColor }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={132}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val: string) => (val.length > 18 ? `${val.slice(0, 17)}…` : val)}
                      />
                      <Tooltip content={<BudgetTooltip currencyCode={currencyCode} locale={locale} />} cursor={{ fill: cursorFill }} />
                      <Bar
                        dataKey="total"
                        name="Estimated Cost"
                        radius={[0, 6, 6, 0]}
                        animationDuration={300}
                        onClick={(entry) => handleToggleCategory(extractCategoryFromEvent(entry))}
                      >
                        {data.map((entry) => {
                          const dimmed = activeFilter && activeFilter !== entry.category;
                          return (
                            <Cell
                              key={entry.category}
                              fill={entry.color}
                              fillOpacity={dimmed ? 0.3 : 1}
                              className={onSelectCategory ? 'cursor-pointer' : undefined}
                            />
                          );
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {activeMode === 'status' && (
                <div className="w-full min-w-0 space-y-2">
                  <div className="flex items-center gap-4 text-[11px] text-stone-600 dark:text-stone-400 pl-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-2.5 h-2.5 rounded-[2px] bg-emerald-700 dark:bg-emerald-500" />
                      <span>Acquired</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-2.5 h-2.5 rounded-[2px] bg-amber-600 dark:bg-amber-500" />
                      <span>Remaining</span>
                    </span>
                  </div>
                  <ResponsiveContainer width="100%" height={barChartHeight} minWidth={0} minHeight={220}>
                    <BarChart
                      data={data}
                      layout="vertical"
                      margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
                      barCategoryGap="24%"
                    >
                      <CartesianGrid stroke={gridStrokeColor} strokeDasharray="3 3" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={formatAxisDollar}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={{ stroke: gridStrokeColor }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={132}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val: string) => (val.length > 18 ? `${val.slice(0, 17)}…` : val)}
                      />
                      <Tooltip content={<BudgetTooltip currencyCode={currencyCode} locale={locale} />} cursor={{ fill: cursorFill }} />
                      <Bar
                        dataKey="acquired"
                        stackId="spend"
                        name="Acquired"
                        fill={acquiredBarColor}
                        radius={[0, 0, 0, 0]}
                        animationDuration={300}
                        onClick={(entry) => handleToggleCategory(extractCategoryFromEvent(entry))}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                      />
                      <Bar
                        dataKey="remaining"
                        stackId="spend"
                        name="Remaining"
                        fill={remainingBarColor}
                        radius={[0, 6, 6, 0]}
                        animationDuration={300}
                        onClick={(entry) => handleToggleCategory(extractCategoryFromEvent(entry))}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Category Ledger */}
            <div className="lg:col-span-5 min-w-0">
              <ul className="divide-y divide-paper-200 dark:divide-stone-800">
                {data.map((entry) => {
                  const isSelected = activeFilter === entry.category;
                  const isDimmed = activeFilter !== null && !isSelected;
                  const interactive = Boolean(onSelectCategory);
                  const content = (
                    <>
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-[2px] mt-1 shrink-0 ${entry.swatchClass}`}
                        />
                        <div className="min-w-0 text-left">
                          <span className="block text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {entry.category}
                          </span>
                          <span className="block text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
                            {entry.acquiredCount}/{entry.itemCount} acquired
                            <span aria-hidden="true" className="mx-1">·</span>
                            {formatCurrency(entry.remaining)} left
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 pl-2">
                        <span className="block text-xs font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                          {formatCurrency(entry.total)}
                        </span>
                        <span className="block text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                          {entry.share.toFixed(entry.share < 1 ? 1 : 0)}%
                        </span>
                      </div>
                    </>
                  );

                  return (
                    <li key={entry.category} className={isDimmed ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
                      {interactive ? (
                        <button
                          type="button"
                          onClick={() => handleToggleCategory(entry.category)}
                          onMouseEnter={() => setHoveredCategory(entry.category)}
                          onMouseLeave={() => setHoveredCategory(null)}
                          aria-pressed={isSelected}
                          className={`w-full flex items-center justify-between gap-2 py-2.5 px-2 rounded-lg transition-colors ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 ring-1 ring-emerald-500/40'
                              : 'hover:bg-paper-100 dark:hover:bg-stone-800/50'
                          }`}
                        >
                          {content}
                        </button>
                      ) : (
                        <div
                          onMouseEnter={() => setHoveredCategory(entry.category)}
                          onMouseLeave={() => setHoveredCategory(null)}
                          className="w-full flex items-center justify-between gap-2 py-2.5"
                        >
                          {content}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
