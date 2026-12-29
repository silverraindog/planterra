import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Globe,
  Image as ImageIcon,
  Info,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  BudgetVarianceAlert,
  CurrencyCode,
  ExchangeRateSnapshot,
  ExpenseEntry,
  MaterialItem,
  Project,
  ProjectBudgetConfig,
  SUPPORTED_CURRENCIES,
  computeBudgetSummaryAndAlerts,
  expenseAmountInBase,
  getCurrencyMeta,
  isSupportedCurrency,
  parseIsoDateUtc,
  toLocalIsoDate,
} from '../types/project';
import {
  formatCompactAxisMoney,
  formatExchangeRate,
  formatMoney,
  formatSignedMoney,
  resolveConversionRate,
} from '../services/currencyService';
import { ResolvedRegion } from '../services/regionService';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ReceiptViewerModal } from './ReceiptViewerModal';
import { SimulatedReceiptModal } from './SimulatedReceiptModal';
import { compressImage } from '../services/imageCompressionService';
import { OllamaConfig, extractReceiptWithOllama } from '../services/ollamaService';
import { ToastTone } from './FeedbackUI';

interface BudgetExpenseTrackerProps {
  project: Project;
  theme: 'dark' | 'light';
  resolvedRegion?: ResolvedRegion;
  exchangeRates: ExchangeRateSnapshot | null;
  isLoadingRates: boolean;
  ratesError: string | null;
  onRefreshRates: () => void;
  onUpdateBudgetConfig: (next: ProjectBudgetConfig) => void;
  onSaveExpense: (expense: ExpenseEntry, markMaterialPurchased?: boolean) => void;
  onDeleteExpense: (expenseId: string) => void;
  onToggleMaterialPurchased: (materialId: string) => void;
  onUpdateMaterialEstimate: (materialId: string, nextEstimatedCostBase: number) => void;
  onChangeBaseCurrency: (nextBase: CurrencyCode, convertExisting: boolean, conversionFactor: number) => void;
  onOpenAddMaterial: () => void;
  onOpenSettings?: () => void;
  ollamaConfig?: OllamaConfig;
  onOpenOllamaSettings?: () => void;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

type ChartView = 'compare' | 'variance' | 'trend';
type LedgerTab = 'materials' | 'expenses';
type MaterialStatusFilter = 'all' | 'over' | 'under' | 'on_track' | 'pending';
type ExpenseLinkFilter = 'all' | 'linked' | 'unbudgeted';
type ExpenseProofFilter = 'all' | 'has_receipt' | 'has_work_photo' | 'missing_receipt';
type ExpenseSort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

const DEFAULT_CATEGORIES = [
  'Lumber & Timber',
  'Hardware & Fasteners',
  'Electrical & Solar',
  'Plumbing & Piping',
  'Finishes & Sealants',
  'Soil & Compost',
  'Liner & Filtration',
  'Tools & Equipment',
  'Delivery & Freight',
  'Permits & Fees',
  'Other',
];

const PAYMENT_METHODS = ['Card', 'Bank Transfer', 'Cash', 'Store Account', 'Other'];

interface CategoryChartRow {
  category: string;
  estimated: number;
  actual: number;
  variance: number;
  variancePct: number | null;
  itemCount: number;
  acquiredCount: number;
  status: 'over' | 'watch' | 'on_track' | 'unbudgeted';
  isDark: boolean;
}

interface TrendPoint {
  date: string;
  label: string;
  dailySpend: number;
  cumulative: number;
  count: number;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula prefixes
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatShortDate(iso: string): string {
  try {
    const dt = parseIsoDateUtc(iso);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  } catch {
    return iso;
  }
}

function formatFullDate(iso: string): string {
  try {
    const dt = parseIsoDateUtc(iso);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  } catch {
    return iso;
  }
}

const SvgProgressBar: React.FC<{
  percent: number;
  tone: 'emerald' | 'amber' | 'rose' | 'stone';
  markerPct?: number;
  label: string;
  tall?: boolean;
}> = ({ percent, tone, markerPct, label, tall = false }) => {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const fillClass =
    tone === 'rose'
      ? 'fill-rose-600 dark:fill-rose-500'
      : tone === 'amber'
        ? 'fill-amber-600 dark:fill-amber-400'
        : tone === 'emerald'
          ? 'fill-emerald-600 dark:fill-emerald-500'
          : 'fill-stone-400 dark:fill-stone-600';
  const height = tall ? 8 : 5;
  const rx = tall ? 4 : 2.5;
  const clampedMarker =
    typeof markerPct === 'number' && Number.isFinite(markerPct) && markerPct > 0 && markerPct < 100
      ? markerPct
      : null;

  return (
    <svg
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      className={`w-full ${tall ? 'h-2' : 'h-1.5'} block overflow-visible`}
      role="img"
      aria-label={label}
    >
      <rect x={0} y={0} width={100} height={height} rx={rx} className="fill-paper-200 dark:fill-stone-800" />
      {clamped > 0 && <rect x={0} y={0} width={clamped} height={height} rx={rx} className={`${fillClass} pt-progress-svg-fill`} />}
      {clampedMarker !== null && (
        <line
          x1={clampedMarker}
          y1={-1}
          x2={clampedMarker}
          y2={height + 1}
          strokeWidth={1.2}
          className="stroke-stone-500 dark:stroke-stone-400"
        />
      )}
    </svg>
  );
};

interface ExpenseFormState {
  id: string | null;
  materialId: string;
  title: string;
  category: string;
  amount: string;
  currency: CurrencyCode;
  exchangeRateToBase: string;
  date: string;
  vendor: string;
  receiptRef: string;
  paymentMethod: string;
  notes: string;
  markPurchased: boolean;
  receiptImageUrl?: string;
  receiptThumbUrl?: string;
  receiptSource?: 'upload' | 'camera' | 'simulated';
  workPhotoUrl?: string;
  workPhotoThumbUrl?: string;
}

export const BudgetExpenseTracker: React.FC<BudgetExpenseTrackerProps> = ({
  project,
  theme,
  resolvedRegion,
  exchangeRates,
  isLoadingRates,
  ratesError,
  onRefreshRates,
  onUpdateBudgetConfig,
  onSaveExpense,
  onDeleteExpense,
  onToggleMaterialPurchased,
  onUpdateMaterialEstimate,
  onChangeBaseCurrency,
  onOpenAddMaterial,
  onOpenSettings,
  ollamaConfig,
  onOpenOllamaSettings,
  onNotify,
}) => {
  const isDark = theme === 'dark';
  const expenses = project.expenses || [];
  const summary = useMemo(
    () => computeBudgetSummaryAndAlerts(project.materials, expenses, project.budgetConfig),
    [project.materials, expenses, project.budgetConfig]
  );
  const { config } = summary;
  const desiredDisplayCurrency: CurrencyCode =
    config.useAppCurrency && resolvedRegion ? resolvedRegion.currency : config.displayCurrency;

  // Resolve display currency conversion (never silently mislabel if a rate is missing)
  const displayRateResolved = useMemo(
    () =>
      resolveConversionRate(
        config.baseCurrency,
        desiredDisplayCurrency,
        config.baseCurrency,
        exchangeRates,
        config.customRates
      ),
    [config.baseCurrency, desiredDisplayCurrency, exchangeRates, config.customRates]
  );
  const effectiveCurrency: CurrencyCode = displayRateResolved ? desiredDisplayCurrency : config.baseCurrency;
  const effectiveRate = displayRateResolved ? displayRateResolved.rate : 1;
  const effectiveLocale =
    resolvedRegion && effectiveCurrency === resolvedRegion.currency ? resolvedRegion.locale : undefined;
  const displayRateMissing = desiredDisplayCurrency !== config.baseCurrency && !displayRateResolved;

  const fmtDisp = (baseAmt: number, opts?: { whole?: boolean; compact?: boolean }) =>
    formatMoney(baseAmt * effectiveRate, effectiveCurrency, { ...opts, locale: effectiveLocale });
  const fmtSignedDisp = (baseAmt: number, opts?: { whole?: boolean }) =>
    formatSignedMoney(baseAmt * effectiveRate, effectiveCurrency, { ...opts, locale: effectiveLocale });

  // Panels & view state
  const [showConverter, setShowConverter] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [chartView, setChartView] = useState<ChartView>('compare');
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('materials');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [materialStatusFilter, setMaterialStatusFilter] = useState<MaterialStatusFilter>('all');
  const [expenseLinkFilter, setExpenseLinkFilter] = useState<ExpenseLinkFilter>('all');
  const [expenseProofFilter, setExpenseProofFilter] = useState<ExpenseProofFilter>('all');
  const [expenseSort, setExpenseSort] = useState<ExpenseSort>('date_desc');

  // Inline estimate editing
  const [editingMatId, setEditingMatId] = useState<string | null>(null);
  const [editingMatVal, setEditingMatVal] = useState('');

  // Inline two-step expense delete
  const [confirmDeleteExpId, setConfirmDeleteExpId] = useState<string | null>(null);

  // Quick currency converter & base currency controls
  const [convAmount, setConvAmount] = useState('1000');
  const [convFrom, setConvFrom] = useState<CurrencyCode>(config.baseCurrency);
  const [convTo, setConvTo] = useState<CurrencyCode>(
    desiredDisplayCurrency !== config.baseCurrency ? desiredDisplayCurrency : 'EUR'
  );
  const [overrideTarget, setOverrideTarget] = useState<CurrencyCode>(
    desiredDisplayCurrency !== config.baseCurrency ? desiredDisplayCurrency : 'ZAR'
  );
  const [overrideRateInput, setOverrideRateInput] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [pendingBase, setPendingBase] = useState<CurrencyCode>(config.baseCurrency);
  const [convertOnBaseChange, setConvertOnBaseChange] = useState(true);

  useEffect(() => {
    setPendingBase(config.baseCurrency);
    if (overrideTarget === config.baseCurrency) {
      setOverrideTarget(config.baseCurrency === 'USD' ? 'EUR' : 'USD');
    }
  }, [config.baseCurrency, overrideTarget]);

  // Alert rules draft inputs
  const [rulesCap, setRulesCap] = useState('');
  const [rulesContingency, setRulesContingency] = useState(String(config.contingencyPct));
  const [rulesWarn, setRulesWarn] = useState(String(config.warningThresholdPct));
  const [rulesCrit, setRulesCrit] = useState(String(config.criticalThresholdPct));
  const [rulesItemOver, setRulesItemOver] = useState(String(config.itemOverrunThresholdPct));

  useEffect(() => {
    const dec = getCurrencyMeta(effectiveCurrency).decimals;
    setRulesCap(config.customBudgetCap !== null ? (config.customBudgetCap * effectiveRate).toFixed(dec) : '');
    setRulesContingency(String(config.contingencyPct));
    setRulesWarn(String(config.warningThresholdPct));
    setRulesCrit(String(config.criticalThresholdPct));
    setRulesItemOver(String(config.itemOverrunThresholdPct));
  }, [config, effectiveCurrency, effectiveRate, showRules]);

  // Expense form drawer & receipt/photo attachments
  const [expenseForm, setExpenseForm] = useState<ExpenseFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isExtractingReceipt, setIsExtractingReceipt] = useState(false);
  const [receiptOcrMessage, setReceiptOcrMessage] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const ledgerRef = useRef<HTMLElement | null>(null);
  const receiptFileInputRef = useRef<HTMLInputElement | null>(null);
  const workPhotoFileInputRef = useRef<HTMLInputElement | null>(null);

  // Modals for camera, simulated receipt, and viewer
  const [cameraModalConfig, setCameraModalConfig] = useState<{
    isOpen: boolean;
    target: 'receipt' | 'workPhoto';
    guideMode: 'receipt' | 'photo';
    title: string;
    subtitle: string;
  }>({
    isOpen: false,
    target: 'receipt',
    guideMode: 'receipt',
    title: 'Capture Receipt Photo',
    subtitle: 'Align the receipt within the guide frame',
  });

  const [simulatedReceiptModalOpen, setSimulatedReceiptModalOpen] = useState(false);

  const [viewerModal, setViewerModal] = useState<{
    isOpen: boolean;
    imageUrl: string | null;
    title: string;
    subtitle?: string;
    metaBadge?: string;
    onDelete?: () => void;
    downloadFilename?: string;
  }>({
    isOpen: false,
    imageUrl: null,
    title: '',
  });

  const handleFileUpload = async (file: File, target: 'receipt' | 'workPhoto') => {
    try {
      const compressed = await compressImage(file, {
        maxWidth: 1400,
        maxHeight: 1400,
        quality: 0.82,
        generateThumbnail: true,
        thumbMaxWidth: 240,
        thumbMaxHeight: 240,
      });
      if (target === 'receipt') {
        setExpenseForm((prev) =>
          prev
            ? {
                ...prev,
                receiptImageUrl: compressed.dataUrl,
                receiptThumbUrl: compressed.thumbnailUrl,
                receiptSource: 'upload',
              }
            : null
        );
      } else {
        setExpenseForm((prev) =>
          prev
            ? {
                ...prev,
                workPhotoUrl: compressed.dataUrl,
                workPhotoThumbUrl: compressed.thumbnailUrl,
              }
            : null
        );
      }
    } catch (err) {
      console.error('Failed to process image:', err);
      setFormError('Failed to process image. Please choose another file.');
    }
  };

  const handleExtractReceiptOcr = async () => {
    if (!expenseForm?.receiptImageUrl) return;
    if (!ollamaConfig?.endpoint || !ollamaConfig?.selectedModel) {
      setReceiptOcrMessage('Configure Local Ollama endpoint & a vision model in Settings to scan receipts offline.');
      onOpenOllamaSettings?.();
      return;
    }
    setIsExtractingReceipt(true);
    setReceiptOcrMessage(null);
    try {
      const extracted = await extractReceiptWithOllama({
        endpoint: ollamaConfig.endpoint,
        model: ollamaConfig.selectedModel,
        imageDataUrl: expenseForm.receiptImageUrl,
        baseCurrency: config.baseCurrency,
        availableCategories: allCategories,
      });
      setExpenseForm((prev) => {
        if (!prev) return null;
        const nextCurrency =
          extracted.currency && isSupportedCurrency(extracted.currency)
            ? (extracted.currency as CurrencyCode)
            : prev.currency;
        let nextRateStr = prev.exchangeRateToBase;
        if (nextCurrency !== prev.currency) {
          if (nextCurrency === config.baseCurrency) {
            nextRateStr = '1';
          } else {
            const info = resolveConversionRate(
              nextCurrency,
              config.baseCurrency,
              config.baseCurrency,
              exchangeRates,
              config.customRates
            );
            if (info) {
              nextRateStr = info.rate.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
            }
          }
        }
        return {
          ...prev,
          title: extracted.title || prev.title,
          vendor: extracted.vendor || prev.vendor,
          amount:
            typeof extracted.amount === 'number' && Number.isFinite(extracted.amount) && extracted.amount > 0
              ? String(extracted.amount)
              : prev.amount,
          currency: nextCurrency,
          exchangeRateToBase: nextRateStr,
          date: extracted.date && /^\d{4}-\d{2}-\d{2}$/.test(extracted.date) ? extracted.date : prev.date,
          receiptRef: extracted.receiptRef || prev.receiptRef,
          category: extracted.category || prev.category,
          notes: extracted.notes ? (prev.notes ? `${prev.notes} | ${extracted.notes}` : extracted.notes) : prev.notes,
        };
      });
      setReceiptOcrMessage('Extracted receipt fields via local Ollama Vision.');
      onNotify?.('Populated expense details from receipt image.', 'success', 'Receipt Scanned');
    } catch (err: any) {
      setReceiptOcrMessage(err?.message || 'Vision extraction failed. Ensure your Ollama model supports images.');
    } finally {
      setIsExtractingReceipt(false);
    }
  };

  const allCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const m of project.materials) {
      if (m.category?.trim()) set.add(m.category.trim());
    }
    for (const e of expenses) {
      if (e.category?.trim()) set.add(e.category.trim());
    }
    return Array.from(set).sort();
  }, [project.materials, expenses]);

  const filterCategories = useMemo(() => {
    const set = new Set<string>();
    for (const m of project.materials) {
      set.add((m.category || 'Other').trim() || 'Other');
    }
    for (const e of expenses) {
      set.add((e.category || 'Other').trim() || 'Other');
    }
    return Array.from(set).sort();
  }, [project.materials, expenses]);

  const materialById = useMemo(
    () => new Map<string, MaterialItem>(project.materials.map((m) => [m.id, m])),
    [project.materials]
  );

  // Open expense form helper
  const openNewExpenseForm = (presetMaterial?: MaterialItem) => {
    const preferredCurrency = effectiveCurrency;
    const rateInfo = resolveConversionRate(
      preferredCurrency,
      config.baseCurrency,
      config.baseCurrency,
      exchangeRates,
      config.customRates
    );
    const chosenCurrency = rateInfo ? preferredCurrency : config.baseCurrency;
    const rateToBase = rateInfo ? rateInfo.rate : 1;

    let defaultAmount = '';
    if (presetMaterial) {
      const alreadySpentBase = summary.actualByMaterial.get(presetMaterial.id)?.totalBase || 0;
      const remainingBase = Math.max(0, (presetMaterial.estimatedCost || 0) - alreadySpentBase);
      if (remainingBase > 0) {
        const inChosen = chosenCurrency === config.baseCurrency ? remainingBase : remainingBase / rateToBase;
        defaultAmount = inChosen.toFixed(getCurrencyMeta(chosenCurrency).decimals);
      }
    }

    setFormError(null);
    setExpenseForm({
      id: null,
      materialId: presetMaterial?.id || '',
      title: presetMaterial?.item || '',
      category: presetMaterial?.category || 'Hardware & Fasteners',
      amount: defaultAmount,
      currency: chosenCurrency,
      exchangeRateToBase: rateToBase === 1 ? '1' : rateToBase.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''),
      date: toLocalIsoDate(),
      vendor: presetMaterial?.supplierOrSource || '',
      receiptRef: '',
      paymentMethod: 'Card',
      notes: '',
      markPurchased: Boolean(presetMaterial && !presetMaterial.purchased),
      receiptImageUrl: undefined,
      receiptThumbUrl: undefined,
      receiptSource: undefined,
      workPhotoUrl: undefined,
      workPhotoThumbUrl: undefined,
    });
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 40);
  };

  const openEditExpenseForm = (exp: ExpenseEntry) => {
    setFormError(null);
    setConfirmDeleteExpId(null);
    setExpenseForm({
      id: exp.id,
      materialId: exp.materialId || '',
      title: exp.title,
      category: exp.category || 'Other',
      amount: String(exp.amount),
      currency: exp.currency,
      exchangeRateToBase: String(exp.exchangeRateToBase || 1),
      date: exp.date,
      vendor: exp.vendor || '',
      receiptRef: exp.receiptRef || '',
      paymentMethod: exp.paymentMethod || 'Card',
      notes: exp.notes || '',
      markPurchased: false,
      receiptImageUrl: exp.receiptImageUrl,
      receiptThumbUrl: exp.receiptThumbUrl,
      receiptSource: exp.receiptSource,
      workPhotoUrl: exp.workPhotoUrl,
      workPhotoThumbUrl: exp.workPhotoThumbUrl,
    });
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 40);
  };

  const handleFormMaterialChange = (matId: string) => {
    if (!expenseForm) return;
    const mat = materialById.get(matId);
    if (!mat) {
      setExpenseForm({ ...expenseForm, materialId: '', markPurchased: false });
      return;
    }
    const prevMat = materialById.get(expenseForm.materialId);
    const shouldReplaceTitle = !expenseForm.title.trim() || (prevMat && expenseForm.title === prevMat.item);
    const shouldReplaceVendor = !expenseForm.vendor.trim() || (prevMat && expenseForm.vendor === (prevMat.supplierOrSource || ''));
    let nextAmount = expenseForm.amount;
    if (!nextAmount.trim()) {
      const alreadyBase = summary.actualByMaterial.get(mat.id)?.totalBase || 0;
      const remBase = Math.max(0, (mat.estimatedCost || 0) - alreadyBase);
      const rate = Number(expenseForm.exchangeRateToBase) || 1;
      if (remBase > 0 && rate > 0) {
        nextAmount = (remBase / rate).toFixed(getCurrencyMeta(expenseForm.currency).decimals);
      }
    }
    setExpenseForm({
      ...expenseForm,
      materialId: mat.id,
      title: shouldReplaceTitle ? mat.item : expenseForm.title,
      category: mat.category || expenseForm.category,
      vendor: shouldReplaceVendor ? mat.supplierOrSource || '' : expenseForm.vendor,
      amount: nextAmount,
      markPurchased: !expenseForm.id && !mat.purchased,
    });
  };

  const handleFormCurrencyChange = (nextCurrency: CurrencyCode) => {
    if (!expenseForm) return;
    if (nextCurrency === config.baseCurrency) {
      setExpenseForm({ ...expenseForm, currency: nextCurrency, exchangeRateToBase: '1' });
      return;
    }
    const rateInfo = resolveConversionRate(
      nextCurrency,
      config.baseCurrency,
      config.baseCurrency,
      exchangeRates,
      config.customRates
    );
    setExpenseForm({
      ...expenseForm,
      currency: nextCurrency,
      exchangeRateToBase: rateInfo ? rateInfo.rate.toFixed(6).replace(/0+$/, '').replace(/\.$/, '') : '',
    });
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm) return;
    const title = expenseForm.title.trim();
    const amount = Number(expenseForm.amount);
    const rate = expenseForm.currency === config.baseCurrency ? 1 : Number(expenseForm.exchangeRateToBase);

    if (!title) {
      setFormError('Enter an expense description.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Enter a valid amount greater than zero.');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setFormError(`Enter a valid exchange rate to convert ${expenseForm.currency} into ${config.baseCurrency}.`);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseForm.date)) {
      setFormError('Select a valid expense date.');
      return;
    }

    const entry: ExpenseEntry = {
      id: expenseForm.id || `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...(expenseForm.materialId ? { materialId: expenseForm.materialId } : {}),
      title: title.slice(0, 200),
      category: (expenseForm.category || 'Other').trim().slice(0, 100),
      amount,
      currency: expenseForm.currency,
      exchangeRateToBase: rate,
      date: expenseForm.date,
      vendor: expenseForm.vendor.trim().slice(0, 140) || undefined,
      receiptRef: expenseForm.receiptRef.trim().slice(0, 80) || undefined,
      paymentMethod: expenseForm.paymentMethod || undefined,
      notes: expenseForm.notes.trim().slice(0, 500) || undefined,
      receiptImageUrl: expenseForm.receiptImageUrl,
      receiptThumbUrl: expenseForm.receiptThumbUrl,
      receiptSource: expenseForm.receiptSource,
      workPhotoUrl: expenseForm.workPhotoUrl,
      workPhotoThumbUrl: expenseForm.workPhotoThumbUrl,
    };

    onSaveExpense(entry, expenseForm.materialId ? expenseForm.markPurchased : undefined);
    setExpenseForm(null);
    setFormError(null);
  };

  // Rules & alert dismissal handlers
  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCap = rulesCap.trim();
    let capBase: number | null = null;
    if (trimmedCap !== '') {
      const parsedCap = Number(trimmedCap);
      if (Number.isFinite(parsedCap) && parsedCap > 0) {
        capBase = parsedCap / effectiveRate;
      }
    }
    const warn = Math.min(200, Math.max(10, Number(rulesWarn) || 85));
    const crit = Math.max(warn, Math.min(300, Math.max(20, Number(rulesCrit) || 100)));
    const contingency = Math.min(100, Math.max(0, Number(rulesContingency) || 0));
    const itemOver = Math.min(200, Math.max(0, Number(rulesItemOver) || 0));

    onUpdateBudgetConfig({
      ...config,
      customBudgetCap: capBase,
      contingencyPct: contingency,
      warningThresholdPct: warn,
      criticalThresholdPct: crit,
      itemOverrunThresholdPct: itemOver,
    });
    setShowRules(false);
  };

  const handleDismissAlert = (key: string) => {
    const next = Array.from(new Set([...(config.dismissedAlertKeys || []), key]));
    onUpdateBudgetConfig({ ...config, dismissedAlertKeys: next });
  };

  const handleRestoreAlerts = () => {
    onUpdateBudgetConfig({ ...config, dismissedAlertKeys: [] });
  };

  const handleInspectAlert = (alert: BudgetVarianceAlert) => {
    if (alert.scope === 'unbudgeted') {
      setLedgerTab('expenses');
      setExpenseLinkFilter('unbudgeted');
      setCategoryFilter('all');
      setSearchQuery('');
    } else if (alert.materialId) {
      const mat = materialById.get(alert.materialId);
      setLedgerTab('materials');
      setCategoryFilter('all');
      setMaterialStatusFilter('all');
      setSearchQuery(mat?.item || '');
    } else if (alert.category) {
      setLedgerTab('materials');
      setCategoryFilter(alert.category);
      setMaterialStatusFilter('all');
      setSearchQuery('');
    }
    ledgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Custom FX rate override handler
  const handleSaveOverrideRate = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(overrideRateInput);
    if (!Number.isFinite(val) || val <= 0 || val >= 1_000_000) {
      setOverrideError('Enter a positive rate (e.g. 17.65).');
      return;
    }
    if (overrideTarget === config.baseCurrency) return;
    setOverrideError(null);
    onUpdateBudgetConfig({
      ...config,
      customRates: { ...(config.customRates || {}), [overrideTarget]: val },
    });
    setOverrideRateInput('');
  };

  const handleRemoveOverrideRate = (code: CurrencyCode) => {
    const next = { ...(config.customRates || {}) };
    delete next[code];
    onUpdateBudgetConfig({ ...config, customRates: next });
  };

  const handleApplyBaseCurrency = () => {
    if (pendingBase === config.baseCurrency) return;
    const rateInfo = resolveConversionRate(
      config.baseCurrency,
      pendingBase,
      config.baseCurrency,
      exchangeRates,
      config.customRates
    );
    const shouldConvert = convertOnBaseChange && Boolean(rateInfo);
    onChangeBaseCurrency(pendingBase, shouldConvert, rateInfo ? rateInfo.rate : 1);
  };

  // Quick inline material estimate edit
  const startEditEstimate = (mat: MaterialItem) => {
    setEditingMatId(mat.id);
    setEditingMatVal((mat.estimatedCost * effectiveRate).toFixed(getCurrencyMeta(effectiveCurrency).decimals));
  };

  const commitEditEstimate = (matId: string) => {
    const parsed = Number(editingMatVal);
    if (Number.isFinite(parsed) && parsed >= 0) {
      const nextBase = parsed / effectiveRate;
      const baseDec = getCurrencyMeta(config.baseCurrency).decimals;
      onUpdateMaterialEstimate(matId, Number(nextBase.toFixed(baseDec)));
    }
    setEditingMatId(null);
  };

  // CSV Export (sanitized against spreadsheet formula injection)
  const handleExportCsv = () => {
    const header = [
      'Date',
      'Description',
      'Category',
      'Linked Material',
      'Vendor',
      'Receipt Ref',
      'Payment Method',
      'Paid Amount',
      'Paid Currency',
      `Rate to ${config.baseCurrency}`,
      `Amount (${config.baseCurrency})`,
      `Amount (${effectiveCurrency})`,
      'Notes',
    ];
    const rows = [...expenses]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((exp) => {
        const baseAmt = expenseAmountInBase(exp, config.baseCurrency);
        const dispAmt = baseAmt * effectiveRate;
        const linked = exp.materialId ? materialById.get(exp.materialId)?.item || '' : 'Unbudgeted';
        return [
          exp.date,
          exp.title,
          exp.category,
          linked,
          exp.vendor || '',
          exp.receiptRef || '',
          exp.paymentMethod || '',
          exp.amount.toFixed(getCurrencyMeta(exp.currency).decimals),
          exp.currency,
          exp.exchangeRateToBase,
          baseAmt.toFixed(getCurrencyMeta(config.baseCurrency).decimals),
          dispAmt.toFixed(getCurrencyMeta(effectiveCurrency).decimals),
          exp.notes || '',
        ];
      });
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (project.name || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    a.href = url;
    a.download = `${slug || 'project'}_expenses.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Chart data
  const categoryChartData: CategoryChartRow[] = useMemo(() => {
    const rows: CategoryChartRow[] = [];
    for (const [category, stats] of summary.categoryMap.entries()) {
      const estDisp = stats.estimatedBase * effectiveRate;
      const actDisp = stats.actualBase * effectiveRate;
      const variance = actDisp - estDisp;
      const variancePct = stats.estimatedBase > 0 ? ((stats.actualBase - stats.estimatedBase) / stats.estimatedBase) * 100 : null;
      const usedPct = stats.estimatedBase > 0 ? (stats.actualBase / stats.estimatedBase) * 100 : 100;
      let status: CategoryChartRow['status'] = 'on_track';
      if (stats.estimatedBase <= 0 && stats.actualBase > 0) status = 'unbudgeted';
      else if (stats.actualBase > stats.estimatedBase + 0.005) status = 'over';
      else if (stats.actualBase > 0 && usedPct >= config.warningThresholdPct) status = 'watch';

      rows.push({
        category,
        estimated: Number(estDisp.toFixed(2)),
        actual: Number(actDisp.toFixed(2)),
        variance: Number(variance.toFixed(2)),
        variancePct,
        itemCount: stats.itemCount,
        acquiredCount: stats.acquiredCount,
        status,
        isDark,
      });
    }
    return rows.sort((a, b) => Math.max(b.estimated, b.actual) - Math.max(a.estimated, a.actual));
  }, [summary.categoryMap, effectiveRate, config.warningThresholdPct, isDark]);

  const trendData: TrendPoint[] = useMemo(() => {
    if (expenses.length === 0) return [];
    const byDate = new Map<string, { dailyBase: number; count: number }>();
    for (const exp of expenses) {
      const prev = byDate.get(exp.date) || { dailyBase: 0, count: 0 };
      prev.dailyBase += expenseAmountInBase(exp, config.baseCurrency);
      prev.count += 1;
      byDate.set(exp.date, prev);
    }
    const sorted = Array.from(byDate.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    let running = 0;
    return sorted.map(([date, info]) => {
      running += info.dailyBase;
      return {
        date,
        label: formatShortDate(date),
        dailySpend: Number((info.dailyBase * effectiveRate).toFixed(2)),
        cumulative: Number((running * effectiveRate).toFixed(2)),
        count: info.count,
      };
    });
  }, [expenses, config.baseCurrency, effectiveRate]);

  // Filtered material comparison rows
  const materialRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return project.materials
      .map((mat) => {
        const linked = summary.actualByMaterial.get(mat.id);
        const estBase = Math.max(0, Number(mat.estimatedCost) || 0);
        const actBase = linked ? linked.totalBase : 0;
        const entryCount = linked ? linked.count : 0;
        const varianceBase = actBase - estBase;
        const variancePct = estBase > 0 ? (varianceBase / estBase) * 100 : null;
        let status: 'over' | 'under' | 'on_track' | 'pending' = 'pending';
        if (entryCount > 0) {
          if (varianceBase > 0.005) status = 'over';
          else if (varianceBase < -0.005 && (mat.purchased || (variancePct !== null && variancePct <= -2))) status = 'under';
          else status = 'on_track';
        }
        return { mat, estBase, actBase, entryCount, varianceBase, variancePct, status };
      })
      .filter((row) => {
        if (categoryFilter !== 'all' && ((row.mat.category || 'Other').trim() || 'Other') !== categoryFilter) {
          return false;
        }
        if (materialStatusFilter !== 'all' && row.status !== materialStatusFilter) {
          return false;
        }
        if (q) {
          const hay = `${row.mat.item} ${row.mat.category} ${row.mat.supplierOrSource || ''} ${row.mat.quantity}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      });
  }, [project.materials, summary.actualByMaterial, categoryFilter, materialStatusFilter, searchQuery]);

  // Filtered & sorted expense log rows
  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = expenses.filter((exp) => {
      if (categoryFilter !== 'all' && ((exp.category || 'Other').trim() || 'Other') !== categoryFilter) {
        return false;
      }
      if (expenseLinkFilter === 'linked' && !exp.materialId) return false;
      if (expenseLinkFilter === 'unbudgeted' && exp.materialId) return false;
      if (expenseProofFilter === 'has_receipt' && !exp.receiptImageUrl) return false;
      if (expenseProofFilter === 'has_work_photo' && !exp.workPhotoUrl) return false;
      if (expenseProofFilter === 'missing_receipt' && exp.receiptImageUrl) return false;
      if (q) {
        const linkedName = exp.materialId ? materialById.get(exp.materialId)?.item || '' : '';
        const hay = `${exp.title} ${exp.category} ${exp.vendor || ''} ${exp.receiptRef || ''} ${exp.notes || ''} ${linkedName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (expenseSort === 'date_asc') return a.date.localeCompare(b.date);
      if (expenseSort === 'amount_desc') {
        return expenseAmountInBase(b, config.baseCurrency) - expenseAmountInBase(a, config.baseCurrency);
      }
      if (expenseSort === 'amount_asc') {
        return expenseAmountInBase(a, config.baseCurrency) - expenseAmountInBase(b, config.baseCurrency);
      }
      return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
    });
  }, [expenses, categoryFilter, expenseLinkFilter, expenseProofFilter, searchQuery, materialById, expenseSort, config.baseCurrency]);

  // Converter calculation
  const convRateInfo = useMemo(
    () => resolveConversionRate(convFrom, convTo, config.baseCurrency, exchangeRates, config.customRates),
    [convFrom, convTo, config.baseCurrency, exchangeRates, config.customRates]
  );
  const convNum = Number(convAmount);
  const convResult = convRateInfo && Number.isFinite(convNum) && convNum >= 0 ? convNum * convRateInfo.rate : null;

  const pendingBaseRate = useMemo(
    () =>
      resolveConversionRate(
        config.baseCurrency,
        pendingBase,
        config.baseCurrency,
        exchangeRates,
        config.customRates
      ),
    [config.baseCurrency, pendingBase, exchangeRates, config.customRates]
  );

  // Chart palette
  const axisTickColor = isDark ? '#a8a29e' : '#57534e';
  const gridStrokeColor = isDark ? '#292524' : '#e5dfd2';
  const cursorFill = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(28,25,23,0.04)';
  const estimateBarColor = isDark ? '#57534e' : '#c7bfb0';
  const actualOkColor = isDark ? '#10b981' : '#047857';
  const actualWarnColor = isDark ? '#f59e0b' : '#b45309';
  const actualOverColor = isDark ? '#fb7185' : '#be123c';
  const chartHeight = Math.max(250, categoryChartData.length * 50 + 36);

  const dismissedCount = summary.alerts.length - summary.activeAlerts.length;
  const activeCustomRateEntries = Object.entries(config.customRates || {}).filter(
    (entry): entry is [CurrencyCode, number] => isSupportedCurrency(entry[0]) && typeof entry[1] === 'number' && entry[1] > 0
  );

  const overallBarTone =
    summary.spentPct > config.criticalThresholdPct || summary.remainingBudgetBase < -0.005
      ? 'rose'
      : summary.spentPct >= config.warningThresholdPct
        ? 'amber'
        : 'emerald';

  const formLiveRate = expenseForm
    ? resolveConversionRate(
        expenseForm.currency,
        config.baseCurrency,
        config.baseCurrency,
        exchangeRates,
        config.customRates
      )
    : null;
  const formPreviewBase =
    expenseForm && Number.isFinite(Number(expenseForm.amount)) && Number(expenseForm.amount) > 0
      ? Number(expenseForm.amount) *
        (expenseForm.currency === config.baseCurrency
          ? 1
          : Number.isFinite(Number(expenseForm.exchangeRateToBase)) && Number(expenseForm.exchangeRateToBase) > 0
            ? Number(expenseForm.exchangeRateToBase)
            : 0)
      : 0;

  return (
    <div className="space-y-6">
      {/* SECTION 1: SUMMARY, CURRENCY CONTROLS, VARIANCE ALERTS & INLINE DRAWERS */}
      <section
        aria-label="Budget and Expense Summary"
        className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-5"
      >
        {/* Header & Action Controls */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="truncate">Budget & Expense Tracker</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 flex items-center gap-1.5 flex-wrap tabular-nums">
              <span>{project.materials.length} estimates</span>
              <span aria-hidden="true">·</span>
              <span>
                {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'} recorded
              </span>
              <span aria-hidden="true">·</span>
              <span>Base {config.baseCurrency}</span>
              {resolvedRegion && config.useAppCurrency && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {resolvedRegion.countryName}
                    {resolvedRegion.mode === 'auto' ? ' (auto)' : ''}
                  </span>
                </>
              )}
              {!config.useAppCurrency && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Project override</span>
                </>
              )}
              {displayRateMissing && isLoadingRates && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Loading {desiredDisplayCurrency} rate…</span>
                </>
              )}
              {effectiveCurrency !== config.baseCurrency && displayRateResolved && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-stone-800 dark:text-stone-200">
                    1 {config.baseCurrency} = {formatExchangeRate(displayRateResolved.rate)} {effectiveCurrency}
                  </span>
                  <span>
                    ({displayRateResolved.isCustom ? 'custom rate' : `${exchangeRates?.source || 'live'}, ${exchangeRates?.date || ''}`})
                  </span>
                </>
              )}
              {effectiveCurrency === config.baseCurrency && exchangeRates && !displayRateMissing && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Rates synced {exchangeRates.date}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1">
              <label htmlFor="budget-display-currency" className="sr-only">
                Display currency
              </label>
              <select
                id="budget-display-currency"
                value={config.useAppCurrency && resolvedRegion ? '__auto__' : config.displayCurrency}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === '__auto__' && resolvedRegion) {
                    onUpdateBudgetConfig({
                      ...config,
                      useAppCurrency: true,
                      displayCurrency: resolvedRegion.currency,
                    });
                    return;
                  }
                  if (isSupportedCurrency(next)) {
                    onUpdateBudgetConfig({
                      ...config,
                      useAppCurrency: false,
                      displayCurrency: next,
                    });
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 max-w-[220px]"
              >
                {resolvedRegion && (
                  <option value="__auto__">
                    {resolvedRegion.mode === 'auto' ? 'Auto' : 'Default'} — {resolvedRegion.currency} ({resolvedRegion.countryName})
                  </option>
                )}
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onRefreshRates}
                disabled={isLoadingRates}
                aria-label="Refresh live exchange rates"
                title="Refresh live exchange rates"
                className="p-1.5 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 transition-colors disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRates ? 'animate-spin' : ''}`} />
              </button>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="Region and currency settings"
                  title="Region & currency settings"
                  className="p-1.5 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 transition-colors shrink-0"
                >
                  <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowConverter((v) => !v);
                setShowRules(false);
              }}
              aria-expanded={showConverter}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                showConverter
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border-paper-300 dark:border-stone-700'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Converter</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowRules((v) => !v);
                setShowConverter(false);
              }}
              aria-expanded={showRules}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                showRules
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border-paper-300 dark:border-stone-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Alert Rules</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={expenses.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
              title="Download expense log as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={() => openNewExpenseForm()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Expense</span>
            </button>
          </div>
        </div>

        {/* FX Fetch Warning (only shown when live rates fail or display rate missing) */}
        {(ratesError || (displayRateMissing && !isLoadingRates)) && (
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-900/70 text-xs text-amber-900 dark:text-amber-200"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                {displayRateMissing
                  ? `No exchange rate is currently loaded for ${desiredDisplayCurrency}; displaying amounts in base ${config.baseCurrency}. Retry live rates or set a custom rate in Converter.`
                  : ratesError}
              </span>
            </div>
            <button
              type="button"
              onClick={onRefreshRates}
              className="font-semibold hover:underline whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Inline Currency Converter & Base Currency Panel */}
        {showConverter && (
          <div className="pt-4 border-t border-paper-200 dark:border-stone-800 grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
            <div className="lg:col-span-5 space-y-2.5">
              <h3 className="font-semibold text-stone-900 dark:text-stone-100">Quick currency converter</h3>
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label="Amount to convert"
                  value={convAmount}
                  onChange={(e) => setConvAmount(e.target.value)}
                  className="w-28 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
                <select
                  aria-label="Source currency"
                  value={convFrom}
                  onChange={(e) => isSupportedCurrency(e.target.value) && setConvFrom(e.target.value)}
                  className="flex-1 min-w-[76px] px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setConvFrom(convTo);
                    setConvTo(convFrom);
                  }}
                  aria-label="Swap currencies"
                  className="p-1.5 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 shrink-0"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>
                <select
                  aria-label="Target currency"
                  value={convTo}
                  onChange={(e) => isSupportedCurrency(e.target.value) && setConvTo(e.target.value)}
                  className="flex-1 min-w-[76px] px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
              </div>
              <div className="pt-1 flex items-baseline gap-2 flex-wrap">
                <span className="text-base font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                  {convResult !== null ? formatMoney(convResult, convTo) : 'Rate unavailable'}
                </span>
                {convRateInfo && (
                  <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                    1 {convFrom} = {formatExchangeRate(convRateInfo.rate)} {convTo}
                    {convRateInfo.isCustom ? ' · custom' : ''}
                  </span>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-5 space-y-2.5">
              <h3 className="font-semibold text-stone-900 dark:text-stone-100">Custom rate override (per 1 {config.baseCurrency})</h3>
              <form onSubmit={handleSaveOverrideRate} className="flex items-center gap-2">
                <select
                  aria-label="Currency to override"
                  value={overrideTarget}
                  onChange={(e) => isSupportedCurrency(e.target.value) && setOverrideTarget(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {SUPPORTED_CURRENCIES.filter((c) => c.code !== config.baseCurrency).map((c) => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label="Custom exchange rate"
                  placeholder={
                    exchangeRates?.rates[overrideTarget]
                      ? formatExchangeRate(exchangeRates.rates[overrideTarget])
                      : 'Enter rate'
                  }
                  value={overrideRateInput}
                  onChange={(e) => setOverrideRateInput(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0"
                >
                  Set
                </button>
              </form>
              {overrideError && <p className="text-[11px] text-rose-700 dark:text-rose-400">{overrideError}</p>}
              {activeCustomRateEntries.length > 0 ? (
                <div className="flex items-center gap-3 flex-wrap text-[11px] text-stone-600 dark:text-stone-400 font-mono tabular-nums">
                  {activeCustomRateEntries.map(([code, val]) => (
                    <span key={code} className="inline-flex items-center gap-1">
                      <span>{code}: {formatExchangeRate(val)}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveOverrideRate(code)}
                        aria-label={`Remove custom rate for ${code}`}
                        className="text-stone-500 hover:text-rose-700 dark:hover:text-rose-400"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Using live reference rates. Pin a bank rate here for offline or fixed-rate budgeting.
                </p>
              )}
            </div>

            <div className="lg:col-span-3 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-5 space-y-2.5">
              <h3 className="font-semibold text-stone-900 dark:text-stone-100">Project base currency</h3>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Project base currency"
                  value={pendingBase}
                  onChange={(e) => isSupportedCurrency(e.target.value) && setPendingBase(e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={pendingBase === config.baseCurrency}
                  onClick={handleApplyBaseCurrency}
                  className="px-2.5 py-1.5 rounded-lg font-medium bg-emerald-600 hover:bg-emerald-500 text-white whitespace-nowrap shrink-0 disabled:opacity-45"
                >
                  Apply
                </button>
              </div>
              <label className="flex items-start gap-2 text-[11px] text-stone-600 dark:text-stone-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={convertOnBaseChange}
                  disabled={!pendingBaseRate && pendingBase !== config.baseCurrency}
                  onChange={(e) => setConvertOnBaseChange(e.target.checked)}
                  className="mt-0.5 accent-emerald-600"
                />
                <span>Convert saved estimates & cap using current rate</span>
              </label>
            </div>
          </div>
        )}

        {/* Inline Budget Cap & Variance Alert Rules Panel */}
        {showRules && (
          <form
            onSubmit={handleSaveRules}
            className="pt-4 border-t border-paper-200 dark:border-stone-800 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-stone-900 dark:text-stone-100">
                Budget cap & variance alert thresholds
              </h3>
              <button
                type="button"
                onClick={() => {
                  setRulesCap('');
                  setRulesContingency('10');
                  setRulesWarn('85');
                  setRulesCrit('100');
                  setRulesItemOver('5');
                }}
                className="text-[11px] font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:underline"
              >
                Reset defaults
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="rule-cap" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Budget cap ({effectiveCurrency})
                </label>
                <input
                  id="rule-cap"
                  type="number"
                  min="0"
                  step="any"
                  placeholder={`Auto (${fmtDisp(summary.totalEstimatedBase, { whole: true })})`}
                  value={rulesCap}
                  onChange={(e) => setRulesCap(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="rule-contingency" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Contingency reserve (%)
                </label>
                <input
                  id="rule-contingency"
                  type="number"
                  min="0"
                  max="100"
                  value={rulesContingency}
                  onChange={(e) => setRulesContingency(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="rule-warn" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Approaching alert (%)
                </label>
                <input
                  id="rule-warn"
                  type="number"
                  min="10"
                  max="200"
                  value={rulesWarn}
                  onChange={(e) => setRulesWarn(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="rule-crit" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Critical threshold (%)
                </label>
                <input
                  id="rule-crit"
                  type="number"
                  min="20"
                  max="300"
                  value={rulesCrit}
                  onChange={(e) => setRulesCrit(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="rule-item-over" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Item overrun alert (%)
                </label>
                <input
                  id="rule-item-over"
                  type="number"
                  min="0"
                  max="200"
                  value={rulesItemOver}
                  onChange={(e) => setRulesItemOver(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="px-3 py-1.5 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
              >
                Save Rules
              </button>
            </div>
          </form>
        )}

        {/* Unboxed 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-y border-paper-200 dark:border-stone-800">
          <div className="min-w-0">
            <span className="block text-[11px] text-stone-600 dark:text-stone-400">
              {config.customBudgetCap !== null ? 'Planned budget cap' : 'Total estimated'}
            </span>
            <span className="block text-xl font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5 truncate">
              {fmtDisp(summary.effectiveBudgetBase)}
            </span>
            <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums truncate">
              {config.customBudgetCap !== null
                ? `BOM sum: ${fmtDisp(summary.totalEstimatedBase)}`
                : config.contingencyPct > 0
                  ? `With ${config.contingencyPct}% reserve: ${fmtDisp(summary.budgetWithContingencyBase)}`
                  : `${project.materials.length} material line items`}
            </span>
          </div>

          <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4 space-y-1">
            <span className="block text-[11px] text-stone-600 dark:text-stone-400">Actual spent</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 truncate">
                {fmtDisp(summary.totalActualBase)}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400 whitespace-nowrap">
                {summary.spentPct.toFixed(1)}%
              </span>
            </div>
            <SvgProgressBar
              percent={summary.spentPct}
              tone={overallBarTone}
              markerPct={config.warningThresholdPct < 100 ? config.warningThresholdPct : undefined}
              label={`${summary.spentPct.toFixed(1)} percent of budget spent`}
              tall
            />
          </div>

          <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
            <span className="block text-[11px] text-stone-600 dark:text-stone-400">
              {summary.remainingBudgetBase < -0.005 ? 'Over budget by' : 'Remaining budget'}
            </span>
            <span
              className={`block text-xl font-bold font-mono tabular-nums mt-0.5 truncate ${
                summary.remainingBudgetBase < -0.005
                  ? 'text-rose-700 dark:text-rose-400'
                  : summary.spentPct >= config.warningThresholdPct
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {fmtDisp(Math.abs(summary.remainingBudgetBase))}
            </span>
            <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums truncate">
              Unpurchased est.: {fmtDisp(summary.pendingEstimateBase)}
            </span>
          </div>

          <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
            <span className="block text-[11px] text-stone-600 dark:text-stone-400">Projected variance</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span
                className={`text-xl font-bold font-mono tabular-nums truncate ${
                  summary.projectedVarianceBase > 0.005
                    ? 'text-rose-700 dark:text-rose-400'
                    : summary.projectedVarianceBase < -0.005
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-stone-900 dark:text-stone-100'
                }`}
              >
                {fmtSignedDisp(summary.projectedVarianceBase)}
              </span>
              {summary.effectiveBudgetBase > 0 && Math.abs(summary.projectedVariancePct) >= 0.05 && (
                <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400 whitespace-nowrap">
                  {summary.projectedVariancePct > 0 ? '+' : ''}
                  {summary.projectedVariancePct.toFixed(1)}%
                </span>
              )}
            </div>
            <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums truncate">
              Forecast total: {fmtDisp(summary.projectedTotalBase)}
            </span>
          </div>
        </div>

        {/* Variance Alerts List */}
        {summary.activeAlerts.length > 0 ? (
          <div className="space-y-2" aria-label="Budget variance alerts">
            {summary.activeAlerts.map((alert) => {
              const isCrit = alert.severity === 'critical';
              const isWarn = alert.severity === 'warning';
              const boxClass = isCrit
                ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-900/70 text-rose-950 dark:text-rose-100'
                : isWarn
                  ? 'bg-amber-50 dark:bg-amber-950/45 border-amber-200 dark:border-amber-900/70 text-amber-950 dark:text-amber-100'
                  : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900/70 text-sky-950 dark:text-sky-100';
              const iconClass = isCrit
                ? 'text-rose-700 dark:text-rose-400'
                : isWarn
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-sky-700 dark:text-sky-400';
              const deltaText =
                alert.scope === 'overall' && alert.severity === 'warning'
                  ? `${fmtDisp(alert.amountDeltaBase)} left`
                  : alert.scope === 'category' && alert.severity === 'warning'
                    ? `${fmtDisp(alert.amountDeltaBase)} left`
                    : alert.scope === 'unbudgeted'
                      ? fmtDisp(alert.amountDeltaBase)
                      : fmtSignedDisp(alert.amountDeltaBase);

              return (
                <div
                  key={alert.key}
                  className={`flex items-start sm:items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border text-xs ${boxClass}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isCrit || isWarn ? (
                      <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} />
                    ) : (
                      <Info className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} />
                    )}
                    <p className="leading-relaxed min-w-0">
                      <span className="font-semibold">{alert.title}</span>
                      <span aria-hidden="true" className="mx-1.5 opacity-60">·</span>
                      <span className="font-mono tabular-nums font-semibold">{deltaText}</span>
                      <span aria-hidden="true" className="mx-1.5 opacity-60">·</span>
                      <span className="opacity-90">{alert.detail}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(alert.materialId || alert.category || alert.scope === 'unbudgeted') && (
                      <button
                        type="button"
                        onClick={() => handleInspectAlert(alert)}
                        className="text-[11px] font-semibold hover:underline whitespace-nowrap"
                      >
                        Inspect
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDismissAlert(alert.key)}
                      aria-label={`Dismiss alert: ${alert.title}`}
                      className="p-0.5 opacity-70 hover:opacity-100 transition-opacity"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {dismissedCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRestoreAlerts}
                  className="text-[11px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:underline"
                >
                  {dismissedCount} dismissed {dismissedCount === 1 ? 'alert' : 'alerts'} · Restore
                </button>
              </div>
            )}
          </div>
        ) : expenses.length > 0 ? (
          <div className="flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-300">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <span>All categories and tracked materials are within your variance alert thresholds.</span>
            </span>
            {dismissedCount > 0 && (
              <button
                type="button"
                onClick={handleRestoreAlerts}
                className="text-[11px] text-stone-600 dark:text-stone-400 hover:underline whitespace-nowrap"
              >
                Restore {dismissedCount} dismissed
              </button>
            )}
          </div>
        ) : null}

        {/* Inline Record / Edit Expense Form */}
        {expenseForm && (
          <form
            ref={formRef}
            onSubmit={handleSubmitExpense}
            className="pt-5 border-t border-paper-300 dark:border-stone-700 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>{expenseForm.id ? 'Edit Recorded Expense' : 'Record Actual Expense'}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setExpenseForm(null);
                  setFormError(null);
                }}
                aria-label="Close expense form"
                className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-lg px-3 py-2 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="exp-material" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Link to material estimate
                </label>
                <select
                  id="exp-material"
                  value={expenseForm.materialId}
                  onChange={(e) => handleFormMaterialChange(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <option value="">Unbudgeted / extra expense (not linked)</option>
                  {project.materials.map((m) => {
                    const spent = summary.actualByMaterial.get(m.id)?.totalBase || 0;
                    return (
                      <option key={m.id} value={m.id}>
                        {m.item} — est. {fmtDisp(m.estimatedCost)}
                        {spent > 0 ? ` (spent ${fmtDisp(spent)})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="exp-title" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Description *
                </label>
                <input
                  id="exp-title"
                  type="text"
                  required
                  maxLength={200}
                  placeholder="e.g. 6x6 timbers + delivery charge"
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="exp-amount" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Amount paid *
                </label>
                <input
                  id="exp-amount"
                  type="number"
                  required
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="exp-currency" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Currency paid in
                </label>
                <select
                  id="exp-currency"
                  value={expenseForm.currency}
                  onChange={(e) => isSupportedCurrency(e.target.value) && handleFormCurrencyChange(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="exp-category" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Category
                </label>
                <select
                  id="exp-category"
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="exp-date" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Purchase date *
                </label>
                <input
                  id="exp-date"
                  type="date"
                  required
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              {expenseForm.currency !== config.baseCurrency && (
                <div className="sm:col-span-2 lg:col-span-4 flex flex-col sm:flex-row sm:items-end gap-3 pt-1">
                  <div className="w-full sm:w-64">
                    <label htmlFor="exp-rate" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                      Locked rate (1 {expenseForm.currency} = ? {config.baseCurrency}) *
                    </label>
                    <input
                      id="exp-rate"
                      type="number"
                      min="0"
                      step="any"
                      required
                      placeholder="Enter rate"
                      value={expenseForm.exchangeRateToBase}
                      onChange={(e) => setExpenseForm({ ...expenseForm, exchangeRateToBase: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    />
                  </div>
                  <div className="flex items-center gap-3 flex-wrap pb-1 text-[11px] text-stone-600 dark:text-stone-400">
                    {formPreviewBase > 0 && (
                      <span className="font-mono tabular-nums font-semibold text-stone-900 dark:text-stone-100">
                        = {formatMoney(formPreviewBase, config.baseCurrency)} ({config.baseCurrency})
                        {effectiveCurrency !== config.baseCurrency && effectiveCurrency !== expenseForm.currency
                          ? ` ≈ ${fmtDisp(formPreviewBase)}`
                          : ''}
                      </span>
                    )}
                    {formLiveRate ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpenseForm({
                            ...expenseForm,
                            exchangeRateToBase: formLiveRate.rate.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''),
                          })
                        }
                        className="text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                      >
                        Use {formLiveRate.isCustom ? 'custom' : 'live'} rate ({formatExchangeRate(formLiveRate.rate)})
                      </button>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400">
                        Live rate unavailable — enter your receipt/bank rate.
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="exp-vendor" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Vendor / Supplier
                </label>
                <input
                  id="exp-vendor"
                  type="text"
                  maxLength={140}
                  placeholder="e.g. Local Sawmill"
                  value={expenseForm.vendor}
                  onChange={(e) => setExpenseForm({ ...expenseForm, vendor: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="exp-receipt" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Invoice / Receipt ref
                </label>
                <input
                  id="exp-receipt"
                  type="text"
                  maxLength={80}
                  placeholder="e.g. INV-4082"
                  value={expenseForm.receiptRef}
                  onChange={(e) => setExpenseForm({ ...expenseForm, receiptRef: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="exp-method" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Payment method
                </label>
                <select
                  id="exp-method"
                  value={expenseForm.paymentMethod}
                  onChange={(e) => setExpenseForm({ ...expenseForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>{pm}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="exp-notes" className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Notes
                </label>
                <input
                  id="exp-notes"
                  type="text"
                  maxLength={500}
                  placeholder="Optional discount, surcharge, or tax note"
                  value={expenseForm.notes}
                  onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
            </div>

            {/* Receipt & Work Photo Attachments */}
            <div className="pt-3 border-t border-paper-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Receipt Attachment Box */}
              <div className="p-3.5 rounded-xl bg-paper-100/70 dark:bg-stone-900/60 border border-paper-300 dark:border-stone-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Receipt / Invoice Proof</span>
                  </span>
                  {expenseForm.receiptImageUrl && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-medium">
                      {expenseForm.receiptSource === 'simulated'
                        ? 'AI Simulated'
                        : expenseForm.receiptSource === 'camera'
                          ? 'Camera'
                          : 'Uploaded'}
                    </span>
                  )}
                </div>

                {expenseForm.receiptImageUrl ? (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setViewerModal({
                          isOpen: true,
                          imageUrl: expenseForm.receiptImageUrl!,
                          title: expenseForm.title || 'Attached Receipt',
                          subtitle: expenseForm.vendor,
                          metaBadge:
                            expenseForm.receiptSource === 'simulated'
                              ? 'AI Simulated Receipt'
                              : expenseForm.receiptSource === 'camera'
                                ? 'Camera Capture'
                                : 'Uploaded File',
                          downloadFilename: `receipt-${expenseForm.receiptRef || 'expense'}.png`,
                          onDelete: () =>
                            setExpenseForm((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    receiptImageUrl: undefined,
                                    receiptThumbUrl: undefined,
                                    receiptSource: undefined,
                                  }
                                : null
                            ),
                        })
                      }
                      className="relative group rounded-lg overflow-hidden border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-950 shrink-0 shadow-sm"
                      title="Click to view full receipt"
                    >
                      <img
                        src={expenseForm.receiptThumbUrl || expenseForm.receiptImageUrl}
                        alt="Attached receipt"
                        className="w-14 h-16 object-cover block"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Eye className="w-4 h-4" />
                      </div>
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs text-stone-700 dark:text-stone-300 font-medium truncate">
                        {expenseForm.receiptRef ? `Ref: ${expenseForm.receiptRef}` : 'Receipt image attached'}
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => void handleExtractReceiptOcr()}
                          disabled={isExtractingReceipt}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline disabled:opacity-50"
                          title="Extract total, vendor, date, and reference using Local Ollama Vision"
                        >
                          <Sparkles className={`w-3 h-3 ${isExtractingReceipt ? 'animate-spin' : ''}`} />
                          <span>{isExtractingReceipt ? 'Scanning…' : 'Scan Receipt (Ollama)'}</span>
                        </button>
                        <span className="text-stone-400">·</span>
                        <button
                          type="button"
                          onClick={() =>
                            setViewerModal({
                              isOpen: true,
                              imageUrl: expenseForm.receiptImageUrl!,
                              title: expenseForm.title || 'Attached Receipt',
                              subtitle: expenseForm.vendor,
                              metaBadge:
                                expenseForm.receiptSource === 'simulated'
                                  ? 'AI Simulated Receipt'
                                  : expenseForm.receiptSource === 'camera'
                                    ? 'Camera Capture'
                                    : 'Uploaded File',
                              downloadFilename: `receipt-${expenseForm.receiptRef || 'expense'}.png`,
                              onDelete: () =>
                                setExpenseForm((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        receiptImageUrl: undefined,
                                        receiptThumbUrl: undefined,
                                        receiptSource: undefined,
                                      }
                                    : null
                                ),
                            })
                          }
                          className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          View Full
                        </button>
                        <span className="text-stone-400">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptOcrMessage(null);
                            setExpenseForm((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    receiptImageUrl: undefined,
                                    receiptThumbUrl: undefined,
                                    receiptSource: undefined,
                                  }
                                : null
                            );
                          }}
                          className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                      {receiptOcrMessage && (
                        <p className="text-[10px] text-amber-800 dark:text-amber-300 leading-snug">
                          {receiptOcrMessage}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Attach thermal paper receipt, invoice scan, or camera photo:
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => receiptFileInputRef.current?.click()}
                        className="inline-flex flex-col items-center justify-center gap-1 p-2 rounded-lg bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/60 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-[11px] transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-stone-500" />
                        <span>Upload</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCameraModalConfig({
                            isOpen: true,
                            target: 'receipt',
                            guideMode: 'receipt',
                            title: 'Capture Receipt Photo',
                            subtitle: 'Align the receipt in the viewfinder frame and take the photo',
                          })
                        }
                        className="inline-flex flex-col items-center justify-center gap-1 p-2 rounded-lg bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/60 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-[11px] transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSimulatedReceiptModalOpen(true)}
                        className="inline-flex flex-col items-center justify-center gap-1 p-2 rounded-lg bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/60 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-[11px] transition-colors"
                        title="Simulate realistic thermal receipt documentation"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        <span>AI Receipt</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Work Done Photo Box */}
              <div className="p-3.5 rounded-xl bg-paper-100/70 dark:bg-stone-900/60 border border-paper-300 dark:border-stone-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>Work Done / Delivery Photo</span>
                  </span>
                  {expenseForm.workPhotoUrl && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 font-medium">
                      Attached
                    </span>
                  )}
                </div>

                {expenseForm.workPhotoUrl ? (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setViewerModal({
                          isOpen: true,
                          imageUrl: expenseForm.workPhotoUrl!,
                          title: `Work Photo: ${expenseForm.title || 'Work in progress'}`,
                          subtitle: expenseForm.vendor,
                          metaBadge: 'Site / Delivery Proof',
                          downloadFilename: `work-photo-${expenseForm.id || 'expense'}.jpg`,
                          onDelete: () =>
                            setExpenseForm((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    workPhotoUrl: undefined,
                                    workPhotoThumbUrl: undefined,
                                  }
                                : null
                            ),
                        })
                      }
                      className="relative group rounded-lg overflow-hidden border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-950 shrink-0 shadow-sm"
                      title="Click to view full work photo"
                    >
                      <img
                        src={expenseForm.workPhotoThumbUrl || expenseForm.workPhotoUrl}
                        alt="Work photo"
                        className="w-14 h-16 object-cover block"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Eye className="w-4 h-4" />
                      </div>
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs text-stone-700 dark:text-stone-300 font-medium truncate">
                        Site proof / delivery photo attached
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setViewerModal({
                              isOpen: true,
                              imageUrl: expenseForm.workPhotoUrl!,
                              title: `Work Photo: ${expenseForm.title || 'Work in progress'}`,
                              subtitle: expenseForm.vendor,
                              metaBadge: 'Site / Delivery Proof',
                              downloadFilename: `work-photo-${expenseForm.id || 'expense'}.jpg`,
                              onDelete: () =>
                                setExpenseForm((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        workPhotoUrl: undefined,
                                        workPhotoThumbUrl: undefined,
                                      }
                                : null
                                ),
                            })
                          }
                          className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                        >
                          View Full
                        </button>
                        <span className="text-stone-400">·</span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpenseForm((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    workPhotoUrl: undefined,
                                    workPhotoThumbUrl: undefined,
                                  }
                                : null
                            )
                          }
                          className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Upload photo of delivered materials or construction work done:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => workPhotoFileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 p-2 rounded-lg bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/60 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-[11px] transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-stone-500" />
                        <span>Upload Photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCameraModalConfig({
                            isOpen: true,
                            target: 'workPhoto',
                            guideMode: 'photo',
                            title: 'Capture Work Done Photo',
                            subtitle: 'Photograph materials on site or work in progress',
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 p-2 rounded-lg bg-white dark:bg-stone-850 border border-paper-300 dark:border-stone-700 hover:bg-paper-200/60 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-[11px] transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span>Camera</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              {expenseForm.materialId && !expenseForm.id ? (
                <label className="inline-flex items-center gap-2 text-stone-700 dark:text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={expenseForm.markPurchased}
                    onChange={(e) => setExpenseForm({ ...expenseForm, markPurchased: e.target.checked })}
                    className="accent-emerald-600"
                  />
                  <span>Mark linked material as acquired</span>
                </label>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setExpenseForm(null);
                    setFormError(null);
                  }}
                  className="px-3 py-1.5 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  {expenseForm.id ? 'Update Expense' : 'Save Expense'}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* SECTION 2: ESTIMATE VS ACTUAL CHART & CATEGORY VARIANCE LEDGER */}
      <section
        aria-label="Estimate versus Actual Spending Charts"
        className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              {chartView === 'compare'
                ? 'Estimated vs Actual by Category'
                : chartView === 'variance'
                  ? 'Category Cost Variance'
                  : 'Cumulative Spend Over Time'}
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
              {chartView === 'trend'
                ? `Running actual spend compared against your ${fmtDisp(summary.effectiveBudgetBase)} planned budget.`
                : `Values shown in ${effectiveCurrency}. Select a category on the right to filter the tables below.`}
            </p>
          </div>

          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800 self-start sm:self-auto"
            role="tablist"
            aria-label="Budget analytics view"
          >
            {(
              [
                { id: 'compare', label: 'Est. vs Actual', icon: BarChart3 },
                { id: 'variance', label: 'Variance', icon: ArrowLeftRight },
                { id: 'trend', label: 'Spend Trend', icon: TrendingUp },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={chartView === id}
                onClick={() => setChartView(id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  chartView === id
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {categoryChartData.length === 0 ? (
          <div className="py-10 text-center border-t border-paper-200 dark:border-stone-800 space-y-3">
            <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
              Add material estimates or record your first expense to compare actual spending across categories.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenAddMaterial}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
              >
                Add Material
              </button>
              <button
                type="button"
                onClick={() => openNewExpenseForm()}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                Record Expense
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 min-w-0 space-y-2">
              {chartView === 'compare' && (
                <>
                  <div className="flex items-center gap-4 text-[11px] text-stone-600 dark:text-stone-400 flex-wrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-2.5 h-2.5 rounded-[2px] bg-stone-400/70 dark:bg-stone-600" />
                      <span>Estimated</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-2.5 h-2.5 rounded-[2px] bg-emerald-700 dark:bg-emerald-500" />
                      <span>Actual (within)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-2.5 h-2.5 rounded-[2px] bg-rose-700 dark:bg-rose-400" />
                      <span>Actual (over)</span>
                    </span>
                  </div>
                  <ResponsiveContainer width="100%" height={chartHeight} minWidth={0} minHeight={240}>
                    <BarChart
                      data={categoryChartData}
                      layout="vertical"
                      margin={{ top: 6, right: 20, left: 4, bottom: 4 }}
                      barGap={4}
                      barCategoryGap="24%"
                    >
                      <CartesianGrid stroke={gridStrokeColor} strokeDasharray="3 3" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={(v) => formatCompactAxisMoney(Number(v), effectiveCurrency, effectiveLocale)}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={{ stroke: gridStrokeColor }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={136}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val: string) => (val.length > 18 ? `${val.slice(0, 17)}…` : val)}
                      />
                      <Tooltip
                        cursor={{ fill: cursorFill }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload as CategoryChartRow | undefined;
                          if (!row) return null;
                          return (
                            <div className="bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-xl px-3 py-2.5 shadow-lg text-xs text-stone-900 dark:text-stone-100 min-w-[200px] space-y-1">
                              <div className="font-semibold pb-1 border-b border-paper-200 dark:border-stone-800">{row.category}</div>
                              <div className="flex justify-between gap-4">
                                <span className="text-stone-600 dark:text-stone-400">Estimated</span>
                                <span className="font-mono tabular-nums">{formatMoney(row.estimated, effectiveCurrency, { locale: effectiveLocale })}</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-stone-600 dark:text-stone-400">Actual spent</span>
                                <span className="font-mono tabular-nums font-semibold">{formatMoney(row.actual, effectiveCurrency, { locale: effectiveLocale })}</span>
                              </div>
                              <div className="flex justify-between gap-4 pt-1 border-t border-paper-200 dark:border-stone-800">
                                <span className="text-stone-600 dark:text-stone-400">Variance</span>
                                <span
                                  className={`font-mono tabular-nums font-semibold ${
                                    row.variance > 0.005
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {formatSignedMoney(row.variance, effectiveCurrency, { locale: effectiveLocale })}
                                  {row.variancePct !== null ? ` (${row.variancePct > 0 ? '+' : ''}${row.variancePct.toFixed(0)}%)` : ''}
                                </span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="estimated" name="Estimated" fill={estimateBarColor} radius={[0, 4, 4, 0]} animationDuration={250} />
                      <Bar dataKey="actual" name="Actual" radius={[0, 4, 4, 0]} animationDuration={250}>
                        {categoryChartData.map((row) => (
                          <Cell
                            key={row.category}
                            fill={
                              row.status === 'over' || row.status === 'unbudgeted'
                                ? actualOverColor
                                : row.status === 'watch'
                                  ? actualWarnColor
                                  : actualOkColor
                            }
                            fillOpacity={categoryFilter !== 'all' && categoryFilter !== row.category ? 0.3 : 1}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </>
              )}

              {chartView === 'variance' && (
                <>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400">
                    Negative bars show remaining estimate under budget; positive bars show overspend above estimate.
                  </p>
                  <ResponsiveContainer width="100%" height={chartHeight} minWidth={0} minHeight={240}>
                    <BarChart
                      data={categoryChartData}
                      layout="vertical"
                      margin={{ top: 6, right: 20, left: 4, bottom: 4 }}
                      barCategoryGap="28%"
                    >
                      <CartesianGrid stroke={gridStrokeColor} strokeDasharray="3 3" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={(v) => formatCompactAxisMoney(Number(v), effectiveCurrency, effectiveLocale)}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={{ stroke: gridStrokeColor }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={136}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val: string) => (val.length > 18 ? `${val.slice(0, 17)}…` : val)}
                      />
                      <ReferenceLine x={0} stroke={axisTickColor} strokeWidth={1.2} />
                      <Tooltip
                        cursor={{ fill: cursorFill }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload as CategoryChartRow | undefined;
                          if (!row) return null;
                          return (
                            <div className="bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-xl px-3 py-2 shadow-lg text-xs text-stone-900 dark:text-stone-100 space-y-1">
                              <div className="font-semibold">{row.category}</div>
                              <div
                                className={`font-mono tabular-nums font-bold ${
                                  row.variance > 0.005 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {formatSignedMoney(row.variance, effectiveCurrency, { locale: effectiveLocale })}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="variance" name="Variance" radius={[4, 4, 4, 4]} animationDuration={250}>
                        {categoryChartData.map((row) => (
                          <Cell
                            key={row.category}
                            fill={row.variance > 0.005 ? actualOverColor : actualOkColor}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </>
              )}

              {chartView === 'trend' && (
                trendData.length === 0 ? (
                  <div className="h-60 flex flex-col items-center justify-center text-xs text-stone-600 dark:text-stone-400 gap-2">
                    <span>No expenses recorded yet to plot a spending curve.</span>
                    <button
                      type="button"
                      onClick={() => openNewExpenseForm()}
                      className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                    >
                      Record your first expense
                    </button>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280} minWidth={0} minHeight={240}>
                    <AreaChart data={trendData} margin={{ top: 12, right: 20, left: 6, bottom: 4 }}>
                      <CartesianGrid stroke={gridStrokeColor} strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={{ stroke: gridStrokeColor }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v) => formatCompactAxisMoney(Number(v), effectiveCurrency, effectiveLocale)}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={76}
                        domain={[
                          0,
                          (dataMax: number) =>
                            Math.ceil(Math.max(dataMax, summary.effectiveBudgetBase * effectiveRate) * 1.1),
                        ]}
                      />
                      {summary.effectiveBudgetBase > 0 && (
                        <ReferenceLine
                          y={summary.effectiveBudgetBase * effectiveRate}
                          stroke={actualOverColor}
                          strokeDasharray="4 4"
                          label={{
                            value: 'Budget',
                            position: 'insideTopRight',
                            fill: actualOverColor,
                            fontSize: 10,
                          }}
                        />
                      )}
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0]?.payload as TrendPoint | undefined;
                          if (!pt) return null;
                          return (
                            <div className="bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-xl px-3 py-2 shadow-lg text-xs text-stone-900 dark:text-stone-100 space-y-1">
                              <div className="font-semibold">{formatFullDate(pt.date)}</div>
                              <div className="flex justify-between gap-4">
                                <span className="text-stone-600 dark:text-stone-400">Day spend ({pt.count})</span>
                                <span className="font-mono tabular-nums">{formatMoney(pt.dailySpend, effectiveCurrency, { locale: effectiveLocale })}</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-stone-600 dark:text-stone-400">Cumulative</span>
                                <span className="font-mono tabular-nums font-bold">{formatMoney(pt.cumulative, effectiveCurrency, { locale: effectiveLocale })}</span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="cumulative"
                        stroke={actualOkColor}
                        strokeWidth={2}
                        fill={actualOkColor}
                        fillOpacity={isDark ? 0.16 : 0.12}
                        animationDuration={250}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )
              )}
            </div>

            {/* Category Variance Ledger */}
            <div className="lg:col-span-5 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-6 min-w-0">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-stone-800 dark:text-stone-200">Category variance</h3>
                {categoryFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <span>Clear filter</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <ul className="divide-y divide-paper-200 dark:divide-stone-800">
                {categoryChartData.map((row) => {
                  const pctUsed = row.estimated > 0 ? (row.actual / row.estimated) * 100 : row.actual > 0 ? 100 : 0;
                  const isSelected = categoryFilter === row.category;
                  const tone =
                    row.status === 'over' || row.status === 'unbudgeted'
                      ? 'rose'
                      : row.status === 'watch'
                        ? 'amber'
                        : row.actual > 0
                          ? 'emerald'
                          : 'stone';
                  const statusLabel =
                    row.status === 'unbudgeted'
                      ? 'Unbudgeted'
                      : row.status === 'over'
                        ? `Over ${row.variancePct !== null ? `+${row.variancePct.toFixed(0)}%` : ''}`
                        : row.status === 'watch'
                          ? `Watch ${pctUsed.toFixed(0)}%`
                          : row.actual > 0
                            ? `${pctUsed.toFixed(0)}% used`
                            : 'Not spent';

                  return (
                    <li key={row.category}>
                      <button
                        type="button"
                        onClick={() => setCategoryFilter(isSelected ? 'all' : row.category)}
                        aria-pressed={isSelected}
                        className={`w-full text-left py-2.5 px-2 -mx-2 rounded-lg transition-colors space-y-1.5 ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/60'
                            : 'hover:bg-paper-100 dark:hover:bg-stone-800/45'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {row.category}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-stone-800 dark:text-stone-200 whitespace-nowrap shrink-0">
                            <span className="font-bold">{formatMoney(row.actual, effectiveCurrency, { whole: true, locale: effectiveLocale })}</span>
                            <span className="text-stone-500 dark:text-stone-400">
                              {' '}/ {formatMoney(row.estimated, effectiveCurrency, { whole: true, locale: effectiveLocale })}
                            </span>
                          </span>
                        </div>
                        <SvgProgressBar
                          percent={pctUsed}
                          tone={tone}
                          markerPct={row.estimated > 0 && config.warningThresholdPct < 100 ? config.warningThresholdPct : undefined}
                          label={`${row.category} ${statusLabel}`}
                        />
                        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span
                            className={
                              tone === 'rose'
                                ? 'text-rose-700 dark:text-rose-400 font-medium'
                                : tone === 'amber'
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : 'text-stone-600 dark:text-stone-400'
                            }
                          >
                            {statusLabel}
                          </span>
                          <span className="font-mono text-stone-600 dark:text-stone-400">
                            {formatSignedMoney(row.variance, effectiveCurrency, { locale: effectiveLocale })}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 3: MATERIAL ESTIMATES VS ACTUAL & EXPENSE LOG LEDGER */}
      <section
        ref={ledgerRef}
        aria-label="Material Spending and Expense Ledger"
        className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800 self-start"
            role="tablist"
            aria-label="Ledger view"
          >
            <button
              type="button"
              role="tab"
              aria-selected={ledgerTab === 'materials'}
              onClick={() => setLedgerTab('materials')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                ledgerTab === 'materials'
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              Estimates vs Actual ({project.materials.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ledgerTab === 'expenses'}
              onClick={() => setLedgerTab('expenses')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                ledgerTab === 'expenses'
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              Expense Log ({expenses.length})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={ledgerTab === 'materials' ? 'Search materials…' : 'Search expenses…'}
                aria-label={ledgerTab === 'materials' ? 'Search materials' : 'Search expenses'}
                className="w-44 sm:w-52 pl-8 pr-7 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder-stone-500 dark:placeholder-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <option value="all">All categories</option>
              {filterCategories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            {ledgerTab === 'materials' ? (
              <select
                aria-label="Filter by variance status"
                value={materialStatusFilter}
                onChange={(e) => setMaterialStatusFilter(e.target.value as MaterialStatusFilter)}
                className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <option value="all">All statuses</option>
                <option value="over">Over estimate</option>
                <option value="under">Under estimate</option>
                <option value="on_track">On track</option>
                <option value="pending">Pending spend</option>
              </select>
            ) : (
              <>
                <select
                  aria-label="Filter by material link"
                  value={expenseLinkFilter}
                  onChange={(e) => setExpenseLinkFilter(e.target.value as ExpenseLinkFilter)}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <option value="all">All expenses</option>
                  <option value="linked">Linked to estimate</option>
                  <option value="unbudgeted">Unbudgeted only</option>
                </select>
                <select
                  aria-label="Filter by receipt or work photo"
                  value={expenseProofFilter}
                  onChange={(e) => setExpenseProofFilter(e.target.value as ExpenseProofFilter)}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <option value="all">All proofs</option>
                  <option value="has_receipt">Has receipt</option>
                  <option value="has_work_photo">Has work photo</option>
                  <option value="missing_receipt">Missing receipt</option>
                </select>
                <select
                  aria-label="Sort expenses"
                  value={expenseSort}
                  onChange={(e) => setExpenseSort(e.target.value as ExpenseSort)}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <option value="date_desc">Newest first</option>
                  <option value="date_asc">Oldest first</option>
                  <option value="amount_desc">Highest amount</option>
                  <option value="amount_asc">Lowest amount</option>
                </select>
              </>
            )}
          </div>
        </div>

        {/* VIEW A: MATERIAL ESTIMATES VS ACTUAL */}
        {ledgerTab === 'materials' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs divide-y divide-paper-200 dark:divide-stone-800">
              <thead className="bg-paper-200/50 dark:bg-stone-900/60 text-stone-600 dark:text-stone-400 font-semibold text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 w-12">Done</th>
                  <th className="py-2.5 px-3">Material</th>
                  <th className="py-2.5 px-3 text-right">Estimated ({effectiveCurrency})</th>
                  <th className="py-2.5 px-3 text-right">Actual ({effectiveCurrency})</th>
                  <th className="py-2.5 px-3 text-right">Variance</th>
                  <th className="py-2.5 px-3 w-36">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-200 dark:divide-stone-800 text-stone-800 dark:text-stone-200">
                {materialRows.map(({ mat, estBase, actBase, entryCount, varianceBase, variancePct, status }) => {
                  const pctUsed = estBase > 0 ? (actBase / estBase) * 100 : actBase > 0 ? 100 : 0;
                  const tone =
                    status === 'over' ? 'rose' : status === 'pending' ? 'stone' : 'emerald';
                  const statusText =
                    status === 'over'
                      ? 'Over estimate'
                      : status === 'under'
                        ? 'Under estimate'
                        : status === 'on_track'
                          ? 'On track'
                          : mat.purchased
                            ? 'Acquired · no receipt'
                            : 'Pending';

                  return (
                    <tr key={mat.id} className="hover:bg-paper-100/80 dark:hover:bg-stone-800/35 transition-colors">
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => onToggleMaterialPurchased(mat.id)}
                          aria-label={mat.purchased ? `Mark ${mat.item} as not acquired` : `Mark ${mat.item} as acquired`}
                          className={`p-1 rounded-md transition-colors ${
                            mat.purchased
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60'
                              : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="py-2.5 px-3 min-w-[200px]">
                        <span className="block font-semibold text-stone-900 dark:text-stone-100">{mat.item}</span>
                        <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                          {mat.category || 'Other'}
                          {mat.quantity ? ` · ${mat.quantity}` : ''}
                          {mat.supplierOrSource ? ` · ${mat.supplierOrSource}` : ''}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {editingMatId === mat.id ? (
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              autoFocus
                              aria-label={`Edit estimated cost for ${mat.item}`}
                              value={editingMatVal}
                              onChange={(e) => setEditingMatVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEditEstimate(mat.id);
                                if (e.key === 'Escape') setEditingMatId(null);
                              }}
                              className="w-24 px-2 py-1 text-right rounded bg-white dark:bg-stone-900 border border-emerald-500 font-mono text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => commitEditEstimate(mat.id)}
                              aria-label="Save estimate"
                              className="p-1 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950 rounded"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMatId(null)}
                              aria-label="Cancel estimate edit"
                              className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEditEstimate(mat)}
                            className="inline-flex items-center gap-1 text-stone-800 dark:text-stone-200 hover:text-emerald-700 dark:hover:text-emerald-400 group"
                            title="Edit estimated cost"
                          >
                            <span>{fmtDisp(estBase)}</span>
                            <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-80 transition-opacity" />
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {entryCount > 0 ? (
                          <div>
                            <span className="font-bold text-stone-900 dark:text-stone-100">{fmtDisp(actBase)}</span>
                            {entryCount > 1 && (
                              <span className="block text-[10px] font-sans text-stone-600 dark:text-stone-400">
                                {entryCount} entries
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-stone-500 dark:text-stone-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {entryCount > 0 ? (
                          <div
                            className={
                              varianceBase > 0.005
                                ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                : varianceBase < -0.005
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-stone-700 dark:text-stone-300'
                            }
                          >
                            <span>{fmtSignedDisp(varianceBase)}</span>
                            {variancePct !== null && (
                              <span className="block text-[10px]">
                                {variancePct > 0 ? '+' : ''}
                                {variancePct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-stone-500 dark:text-stone-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="space-y-1 min-w-[110px]">
                          <span
                            className={`block text-[11px] font-medium whitespace-nowrap ${
                              status === 'over'
                                ? 'text-rose-700 dark:text-rose-400'
                                : status === 'under' || status === 'on_track'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-stone-600 dark:text-stone-400'
                            }`}
                          >
                            {statusText}
                          </span>
                          <SvgProgressBar percent={pctUsed} tone={tone} label={`${mat.item} ${statusText}`} />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openNewExpenseForm(mat)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 transition-colors whitespace-nowrap"
                        >
                          {entryCount > 0 ? 'Add spend' : 'Log spend'}
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {summary.unbudgetedCount > 0 && categoryFilter === 'all' && materialStatusFilter === 'all' && !searchQuery.trim() && (
                  <tr className="bg-paper-100/60 dark:bg-stone-900/40">
                    <td className="py-2.5 px-3 text-stone-500 dark:text-stone-400">—</td>
                    <td className="py-2.5 px-3">
                      <span className="block font-semibold text-stone-900 dark:text-stone-100">
                        Unbudgeted / extra expenses
                      </span>
                      <span className="block text-[11px] text-stone-600 dark:text-stone-400">
                        {summary.unbudgetedCount} {summary.unbudgetedCount === 1 ? 'entry' : 'entries'} not tied to a material line
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-600 dark:text-stone-400">
                      {fmtDisp(0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100">
                      {fmtDisp(summary.unbudgetedActualBase)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {fmtSignedDisp(summary.unbudgetedActualBase)}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      Unbudgeted
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setLedgerTab('expenses');
                          setExpenseLinkFilter('unbudgeted');
                        }}
                        className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                )}

                {materialRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-stone-600 dark:text-stone-400 space-y-2">
                      <p>
                        {project.materials.length === 0
                          ? 'No material estimates yet. Add materials to track actual spend against planned costs.'
                          : 'No materials match your active filters.'}
                      </p>
                      {project.materials.length === 0 && (
                        <button
                          type="button"
                          onClick={onOpenAddMaterial}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Material</span>
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
              {project.materials.length > 0 && categoryFilter === 'all' && materialStatusFilter === 'all' && !searchQuery.trim() && (
                <tfoot className="border-t-2 border-paper-300 dark:border-stone-700 bg-paper-100/80 dark:bg-stone-900/70 font-semibold text-stone-900 dark:text-stone-100">
                  <tr>
                    <td className="py-3 px-3" />
                    <td className="py-3 px-3">Project total (incl. unbudgeted)</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{fmtDisp(summary.totalEstimatedBase)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{fmtDisp(summary.totalActualBase)}</td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums ${
                        summary.totalActualBase - summary.totalEstimatedBase > 0.005
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {fmtSignedDisp(summary.totalActualBase - summary.totalEstimatedBase)}
                    </td>
                    <td className="py-3 px-3 text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                      {summary.totalEstimatedBase > 0
                        ? `${((summary.totalActualBase / summary.totalEstimatedBase) * 100).toFixed(1)}% spent`
                        : '—'}
                    </td>
                    <td className="py-3 px-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* VIEW B: EXPENSE LOG */}
        {ledgerTab === 'expenses' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs divide-y divide-paper-200 dark:divide-stone-800">
              <thead className="bg-paper-200/50 dark:bg-stone-900/60 text-stone-600 dark:text-stone-400 font-semibold text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3">Description & link</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Vendor / ref</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Receipt & Photos</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Original paid</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Amount ({effectiveCurrency})</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-200 dark:divide-stone-800 text-stone-800 dark:text-stone-200">
                {filteredExpenses.map((exp) => {
                  const baseAmt = expenseAmountInBase(exp, config.baseCurrency);
                  const linkedMat = exp.materialId ? materialById.get(exp.materialId) : undefined;
                  const isConfirming = confirmDeleteExpId === exp.id;
                  const foreignPaid = exp.currency !== config.baseCurrency;

                  return (
                    <tr key={exp.id} className="hover:bg-paper-100/80 dark:hover:bg-stone-800/35 transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-stone-700 dark:text-stone-300 whitespace-nowrap">
                        {formatFullDate(exp.date)}
                      </td>
                      <td className="py-2.5 px-3 min-w-[200px]">
                        <span className="block font-semibold text-stone-900 dark:text-stone-100">{exp.title}</span>
                        <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                          {linkedMat ? `Linked: ${linkedMat.item}` : 'Unbudgeted extra'}
                          {exp.paymentMethod ? ` · ${exp.paymentMethod}` : ''}
                        </span>
                        {exp.notes && (
                          <span className="block text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 truncate max-w-sm" title={exp.notes}>
                            {exp.notes}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-stone-700 dark:text-stone-300 whitespace-nowrap">
                        {exp.category || 'Other'}
                      </td>
                      <td className="py-2.5 px-3 text-stone-700 dark:text-stone-300">
                        <span className="block">{exp.vendor || '—'}</span>
                        {exp.receiptRef && (
                          <span className="block text-[10px] font-mono text-stone-500 dark:text-stone-400">
                            {exp.receiptRef}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {exp.receiptImageUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setViewerModal({
                                  isOpen: true,
                                  imageUrl: exp.receiptImageUrl!,
                                  title: `Receipt: ${exp.title}`,
                                  subtitle: `${exp.vendor || 'Vendor'} · ${formatMoney(exp.amount, exp.currency)} · ${formatFullDate(exp.date)}`,
                                  metaBadge:
                                    exp.receiptSource === 'simulated'
                                      ? 'AI Simulated Receipt'
                                      : exp.receiptSource === 'camera'
                                        ? 'Camera Capture'
                                        : 'Uploaded File',
                                  downloadFilename: `receipt-${exp.receiptRef || exp.id}.png`,
                                })
                              }
                              className="group inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 transition-all text-[11px]"
                              title="Click to view full receipt"
                            >
                              <img
                                src={exp.receiptThumbUrl || exp.receiptImageUrl}
                                alt="Receipt"
                                className="w-5 h-6 object-cover rounded bg-paper-100 dark:bg-stone-900 border border-paper-200 dark:border-stone-800 shrink-0"
                              />
                              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                Receipt
                              </span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-stone-400 dark:text-stone-500 italic">None</span>
                          )}

                          {exp.workPhotoUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewerModal({
                                  isOpen: true,
                                  imageUrl: exp.workPhotoUrl!,
                                  title: `Work Photo: ${exp.title}`,
                                  subtitle: `${formatFullDate(exp.date)} · ${exp.vendor || ''}`,
                                  metaBadge: 'Site / Delivery Proof',
                                  downloadFilename: `work-photo-${exp.id}.jpg`,
                                })
                              }
                              className="group inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:border-sky-500 hover:bg-sky-50/50 dark:hover:bg-sky-950/30 transition-all text-[11px]"
                              title="Click to view work photo"
                            >
                              <img
                                src={exp.workPhotoThumbUrl || exp.workPhotoUrl}
                                alt="Work photo"
                                className="w-5 h-6 object-cover rounded bg-paper-100 dark:bg-stone-900 border border-paper-200 dark:border-stone-800 shrink-0"
                              />
                              <span className="font-medium text-sky-700 dark:text-sky-400">
                                Photo
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-stone-700 dark:text-stone-300">
                          {formatMoney(exp.amount, exp.currency)}
                        </span>
                        {foreignPaid && (
                          <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                            @ {formatExchangeRate(exp.exchangeRateToBase)} {config.baseCurrency}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                        {fmtDisp(baseAmt)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteExpense(exp.id);
                                setConfirmDeleteExpId(null);
                              }}
                              className="px-2 py-1 rounded text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExpId(null)}
                              className="px-1.5 py-1 text-[11px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditExpenseForm(exp)}
                              aria-label={`Edit expense ${exp.title}`}
                              className="p-1.5 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 rounded transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExpId(exp.id)}
                              aria-label={`Delete expense ${exp.title}`}
                              className="p-1.5 text-stone-500 hover:text-rose-700 dark:hover:text-rose-400 rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-stone-600 dark:text-stone-400 space-y-2">
                      <p>
                        {expenses.length === 0
                          ? 'No expenses recorded yet. Record receipts to track actual spend against your estimates.'
                          : 'No expenses match your active filters.'}
                      </p>
                      {expenses.length === 0 && (
                        <button
                          type="button"
                          onClick={() => openNewExpenseForm()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Record First Expense</span>
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Hidden file pickers for receipt and work photo */}
      <input
        ref={receiptFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleFileUpload(file, 'receipt');
            e.target.value = '';
          }
        }}
      />
      <input
        ref={workPhotoFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleFileUpload(file, 'workPhoto');
            e.target.value = '';
          }
        }}
      />

      {/* Camera Capture Modal */}
      <CameraCaptureModal
        isOpen={cameraModalConfig.isOpen}
        onClose={() => setCameraModalConfig((prev) => ({ ...prev, isOpen: false }))}
        guideMode={cameraModalConfig.guideMode}
        title={cameraModalConfig.title}
        subtitle={cameraModalConfig.subtitle}
        theme={theme}
        onCapture={({ dataUrl, thumbnailUrl }) => {
          if (cameraModalConfig.target === 'receipt') {
            setExpenseForm((prev) =>
              prev
                ? {
                    ...prev,
                    receiptImageUrl: dataUrl,
                    receiptThumbUrl: thumbnailUrl,
                    receiptSource: 'camera',
                  }
                : null
            );
          } else {
            setExpenseForm((prev) =>
              prev
                ? {
                    ...prev,
                    workPhotoUrl: dataUrl,
                    workPhotoThumbUrl: thumbnailUrl,
                  }
                : null
            );
          }
          setCameraModalConfig((prev) => ({ ...prev, isOpen: false }));
        }}
      />

      {/* Simulated Receipt Generator Modal */}
      <SimulatedReceiptModal
        isOpen={simulatedReceiptModalOpen}
        onClose={() => setSimulatedReceiptModalOpen(false)}
        initialTitle={expenseForm?.title}
        initialVendor={expenseForm?.vendor}
        initialCategory={expenseForm?.category}
        initialAmount={Number(expenseForm?.amount) || undefined}
        initialCurrency={expenseForm?.currency}
        initialDate={expenseForm?.date}
        initialReceiptRef={expenseForm?.receiptRef}
        initialPaymentMethod={expenseForm?.paymentMethod}
        theme={theme}
        onAttachReceipt={({ dataUrl, thumbnailUrl, receiptRef }) => {
          setExpenseForm((prev) =>
            prev
              ? {
                  ...prev,
                  receiptImageUrl: dataUrl,
                  receiptThumbUrl: thumbnailUrl,
                  receiptRef: prev.receiptRef || receiptRef,
                  receiptSource: 'simulated',
                }
              : null
          );
          setSimulatedReceiptModalOpen(false);
        }}
      />

      {/* High-Resolution Receipt & Work Photo Viewer Modal */}
      <ReceiptViewerModal
        isOpen={viewerModal.isOpen}
        onClose={() => setViewerModal((prev) => ({ ...prev, isOpen: false }))}
        imageUrl={viewerModal.imageUrl}
        title={viewerModal.title}
        subtitle={viewerModal.subtitle}
        metaBadge={viewerModal.metaBadge}
        downloadFilename={viewerModal.downloadFilename}
        onDelete={viewerModal.onDelete}
      />
    </div>
  );
};
