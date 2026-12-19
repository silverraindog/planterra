import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Check,
  FileCheck2,
  RefreshCw,
  Sparkles,
  SlidersHorizontal,
  X,
  Plus,
  Trash2,
} from 'lucide-react';
import { CurrencyCode, getCurrencyMeta } from '../types/project';
import { formatMoney } from '../services/currencyService';
import { compressImage } from '../services/imageCompressionService';

export interface ReceiptItemLine {
  description: string;
  quantity: string;
  unitPrice: number;
  total: number;
}

export interface ReceiptData {
  merchantName: string;
  storeAddress: string;
  storePhone: string;
  cashier: string;
  receiptNumber: string;
  date: string;
  time: string;
  items: ReceiptItemLine[];
  subtotal: number;
  taxRatePct: number;
  taxAmount: number;
  total: number;
  currency: CurrencyCode;
  paymentMethod: string;
  cardLast4: string;
  authCode: string;
  footerMessage: string;
}

interface SimulatedReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttachReceipt: (result: {
    dataUrl: string;
    thumbnailUrl: string;
    receiptRef: string;
  }) => void;
  initialTitle?: string;
  initialVendor?: string;
  initialCategory?: string;
  initialAmount?: number;
  initialCurrency?: CurrencyCode;
  initialDate?: string;
  initialReceiptRef?: string;
  initialPaymentMethod?: string;
  theme: 'dark' | 'light';
}

function deriveInitialReceiptData(params: {
  title?: string;
  vendor?: string;
  category?: string;
  amount?: number;
  currency?: CurrencyCode;
  date?: string;
  receiptRef?: string;
  paymentMethod?: string;
}): ReceiptData {
  const currency: CurrencyCode = params.currency || 'USD';
  const total = Number.isFinite(params.amount) && Number(params.amount) > 0 ? Number(params.amount) : 100;
  const dec = getCurrencyMeta(currency).decimals;

  // Use ~10% tax allowance or tax-inclusive standard
  const taxRatePct = 8.25;
  const subtotal = Number((total / (1 + taxRatePct / 100)).toFixed(dec));
  const taxAmount = Number((total - subtotal).toFixed(dec));

  const vendorName = (params.vendor || '').trim();
  const title = (params.title || '').trim() || 'Project Materials & Hardware';

  // Vendor heuristic
  let merchant = vendorName;
  if (!merchant) {
    if (params.category?.includes('Lumber') || params.category?.includes('Timber')) {
      merchant = 'Valley Timber & Milling Supply';
    } else if (params.category?.includes('Electrical') || params.category?.includes('Solar')) {
      merchant = 'Apex Solar & Electric Wholesale';
    } else if (params.category?.includes('Hardware') || params.category?.includes('Fasteners')) {
      merchant = 'National Industrial Fastener Co.';
    } else if (params.category?.includes('Plumbing')) {
      merchant = 'Precision Piping & Irrigation Hub';
    } else {
      merchant = 'Metropolitan Supply Depot';
    }
  }

  const receiptNum = params.receiptRef?.trim() || `RCP-${Math.floor(100000 + Math.random() * 900000)}`;

  // Primary item derived from title
  const mainLinePrice = Number(subtotal.toFixed(dec));
  const items: ReceiptItemLine[] = [
    {
      description: title.slice(0, 32).toUpperCase(),
      quantity: '1',
      unitPrice: mainLinePrice,
      total: mainLinePrice,
    },
  ];

  return {
    merchantName: merchant.toUpperCase(),
    storeAddress: '480 COMMERCIAL BLVD, BLDG 4',
    storePhone: '(555) 019-4820',
    cashier: 'REG #02 / OP 14',
    receiptNumber: receiptNum,
    date: params.date || new Date().toISOString().slice(0, 10),
    time: '14:26:08',
    items,
    subtotal,
    taxRatePct,
    taxAmount,
    total,
    currency,
    paymentMethod: (params.paymentMethod || 'CARD').toUpperCase(),
    cardLast4: String(Math.floor(1000 + Math.random() * 9000)),
    authCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
    footerMessage: 'THANK YOU FOR YOUR BUSINESS!\nRETAIN RECEIPT FOR WARRANTY & PROJECT AUDIT',
  };
}

export const SimulatedReceiptModal: React.FC<SimulatedReceiptModalProps> = ({
  isOpen,
  onClose,
  onAttachReceipt,
  initialTitle,
  initialVendor,
  initialCategory,
  initialAmount,
  initialCurrency,
  initialDate,
  initialReceiptRef,
  initialPaymentMethod,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [receiptData, setReceiptData] = useState<ReceiptData>(() =>
    deriveInitialReceiptData({
      title: initialTitle,
      vendor: initialVendor,
      category: initialCategory,
      amount: initialAmount,
      currency: initialCurrency,
      date: initialDate,
      receiptRef: initialReceiptRef,
      paymentMethod: initialPaymentMethod,
    })
  );

  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setReceiptData(
      deriveInitialReceiptData({
        title: initialTitle,
        vendor: initialVendor,
        category: initialCategory,
        amount: initialAmount,
        currency: initialCurrency,
        date: initialDate,
        receiptRef: initialReceiptRef,
        paymentMethod: initialPaymentMethod,
      })
    );
    setAiError(null);
  }, [isOpen, initialTitle, initialVendor, initialCategory, initialAmount, initialCurrency, initialDate, initialReceiptRef, initialPaymentMethod]);

  /**
   * Renders high-fidelity thermal paper receipt onto canvas
   */
  const renderReceiptToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Retina 2x scale
    const scale = 2;
    const width = 420;
    // Compute dynamic height based on item count
    const baseHeight = 620 + (receiptData.items.length * 28);
    const height = Math.max(680, baseHeight);

    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.scale(scale, scale);

    // Thermal paper cream/off-white background
    ctx.fillStyle = '#faf8f5';
    ctx.fillRect(0, 0, width, height);

    // Subtle paper grain / edges
    ctx.fillStyle = '#f2eee8';
    ctx.fillRect(0, 0, width, 8);
    ctx.fillRect(0, height - 8, width, 8);

    // Serrated jagged paper cut top & bottom
    ctx.fillStyle = '#1c1917'; // cutaway background color (outer slate)
    for (let x = 0; x < width; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 6, 6);
      ctx.lineTo(x + 12, 0);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x, height);
      ctx.lineTo(x + 6, height - 6);
      ctx.lineTo(x + 12, height);
      ctx.fill();
    }

    // Monospace thermal receipt typography
    ctx.fillStyle = '#171717';
    ctx.textAlign = 'center';

    let y = 36;

    // Store Header
    ctx.font = 'bold 17px "Courier New", Courier, monospace';
    ctx.fillText(receiptData.merchantName, width / 2, y);
    y += 18;

    ctx.font = '11px "Courier New", Courier, monospace';
    ctx.fillStyle = '#44403c';
    ctx.fillText(receiptData.storeAddress, width / 2, y);
    y += 15;
    ctx.fillText(receiptData.storePhone, width / 2, y);
    y += 18;

    // Dashed divider line
    const drawDashed = (curY: number) => {
      ctx.strokeStyle = '#a8a29e';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(24, curY);
      ctx.lineTo(width - 24, curY);
      ctx.stroke();
      ctx.setLineDash([]);
    };

    drawDashed(y);
    y += 16;

    // Metadata row
    ctx.font = '10px "Courier New", Courier, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#57534e';
    ctx.fillText(`DATE: ${receiptData.date}  ${receiptData.time}`, 26, y);
    ctx.textAlign = 'right';
    ctx.fillText(receiptData.cashier, width - 26, y);
    y += 14;

    ctx.textAlign = 'left';
    ctx.fillText(`TRANS: ${receiptData.receiptNumber}`, 26, y);
    ctx.textAlign = 'right';
    ctx.fillText('STATION #01', width - 26, y);
    y += 16;

    drawDashed(y);
    y += 20;

    // Table Header
    ctx.font = 'bold 11px "Courier New", Courier, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1c1917';
    ctx.fillText('QTY  DESCRIPTION', 26, y);
    ctx.textAlign = 'right';
    ctx.fillText('AMOUNT', width - 26, y);
    y += 14;

    // Items List
    ctx.font = '11px "Courier New", Courier, monospace';
    for (const item of receiptData.items) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1c1917';
      const desc = item.description.length > 22 ? `${item.description.slice(0, 21)}…` : item.description;
      ctx.fillText(`${item.quantity.padEnd(4, ' ')} ${desc}`, 26, y);

      ctx.textAlign = 'right';
      ctx.fillText(formatMoney(item.total, receiptData.currency), width - 26, y);
      y += 18;
    }

    y += 6;
    drawDashed(y);
    y += 20;

    // Subtotal & Tax
    ctx.font = '11px "Courier New", Courier, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#44403c';
    ctx.fillText('SUBTOTAL', 26, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(receiptData.subtotal, receiptData.currency), width - 26, y);
    y += 16;

    ctx.textAlign = 'left';
    ctx.fillText(`TAX (${receiptData.taxRatePct.toFixed(2)}%)`, 26, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(receiptData.taxAmount, receiptData.currency), width - 26, y);
    y += 20;

    // Grand Total (Large & Bold)
    ctx.font = 'bold 16px "Courier New", Courier, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0c0a09';
    ctx.fillText('TOTAL DUE', 26, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(receiptData.total, receiptData.currency), width - 26, y);
    y += 22;

    drawDashed(y);
    y += 18;

    // Payment Info
    ctx.font = '10px "Courier New", Courier, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#57534e';
    ctx.fillText(`PAYMENT: ${receiptData.paymentMethod}`, 26, y);
    ctx.textAlign = 'right';
    ctx.fillText(`CARD: ****${receiptData.cardLast4}`, width - 26, y);
    y += 14;
    ctx.textAlign = 'left';
    ctx.fillText(`AUTH: ${receiptData.authCode}`, 26, y);
    ctx.textAlign = 'right';
    ctx.fillText('CHIP READ: APPROVED', width - 26, y);
    y += 22;

    // Barcode Simulation
    const barcodeY = y;
    const barcodeHeight = 36;
    ctx.fillStyle = '#1c1917';
    // Draw realistic barcode stripe pattern
    const seed = receiptData.receiptNumber.split('').reduce((acc, c) => acc + c.charCodeAt(0), 17);
    let barX = 46;
    const barEndX = width - 46;
    while (barX < barEndX) {
      const barW = ((barX * seed) % 3) + 1;
      const spaceW = (((barX + 3) * seed) % 3) + 1;
      ctx.fillRect(barX, barcodeY, barW, barcodeHeight);
      barX += barW + spaceW;
    }
    y += barcodeHeight + 12;

    // Barcode Number
    ctx.font = '9px "Courier New", Courier, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#57534e';
    ctx.fillText(`* ${receiptData.receiptNumber} *`, width / 2, y);
    y += 20;

    // Footer Slogan / Disclaimer
    ctx.font = '9px "Courier New", Courier, monospace';
    const lines = receiptData.footerMessage.split('\n');
    for (const line of lines) {
      ctx.fillText(line, width / 2, y);
      y += 13;
    }

    // Official Stamp
    ctx.strokeStyle = '#059669';
    ctx.fillStyle = '#059669';
    ctx.lineWidth = 1.2;
    ctx.font = 'bold 8px "Courier New", Courier, monospace';
    ctx.strokeRect(width / 2 - 80, y + 2, 160, 20);
    ctx.fillText('PLANTERRA VERIFIED EXPENDITURE', width / 2, y + 15);
  }, [receiptData]);

  useEffect(() => {
    if (isOpen) {
      renderReceiptToCanvas();
    }
  }, [isOpen, renderReceiptToCanvas]);

  const handleAiEnhance = async () => {
    setIsAiGenerating(true);
    setAiError(null);
    try {
      const res = await fetch('/api/receipt/generate-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: initialTitle || receiptData.items[0]?.description,
          vendor: receiptData.merchantName,
          category: initialCategory,
          amount: receiptData.total,
          currency: receiptData.currency,
          date: receiptData.date,
        }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json') && !ct.includes('+json')) {
        throw new Error('Receipt item generation requires the PlanTerra backend server.');
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Unable to generate receipt items.');
      }

      setReceiptData((prev) => ({
        ...prev,
        merchantName: data.merchantName ? String(data.merchantName).toUpperCase() : prev.merchantName,
        storeAddress: data.storeAddress ? String(data.storeAddress).toUpperCase() : prev.storeAddress,
        storePhone: data.storePhone || prev.storePhone,
        cashier: data.cashier || prev.cashier,
        items: Array.isArray(data.items) && data.items.length > 0 ? data.items : prev.items,
        subtotal: typeof data.subtotal === 'number' ? data.subtotal : prev.subtotal,
        taxAmount: typeof data.taxAmount === 'number' ? data.taxAmount : prev.taxAmount,
        footerMessage: data.footerMessage || prev.footerMessage,
      }));
    } catch (err: unknown) {
      console.warn('AI receipt generation fallback:', err);
      setAiError(err instanceof Error ? err.message : 'AI generation unavailable. You can edit receipt lines directly.');
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleAttach = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      const rawDataUrl = canvas.toDataURL('image/png');
      const compressed = await compressImage(rawDataUrl, {
        maxWidth: 1200,
        maxHeight: 1800,
        quality: 0.88,
      });

      onAttachReceipt({
        dataUrl: compressed.dataUrl,
        thumbnailUrl: compressed.thumbnailUrl,
        receiptRef: receiptData.receiptNumber,
      });
      onClose();
    } catch (err) {
      console.error('Failed to attach receipt:', err);
    }
  };

  const handleAddItem = () => {
    setReceiptData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          description: 'SUPPLEMENTARY HARDWARE',
          quantity: '1',
          unitPrice: 0,
          total: 0,
        },
      ],
    }));
  };

  const handleRemoveItem = (idx: number) => {
    if (receiptData.items.length <= 1) return;
    setReceiptData((prev) => {
      const nextItems = prev.items.filter((_, i) => i !== idx);
      const newSub = nextItems.reduce((acc, it) => acc + (Number(it.total) || 0), 0);
      const newTax = Number((newSub * (prev.taxRatePct / 100)).toFixed(2));
      return {
        ...prev,
        items: nextItems,
        subtotal: newSub,
        taxAmount: newTax,
        total: Number((newSub + newTax).toFixed(2)),
      };
    });
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="simulated-receipt-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl rounded-2xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-paper-200 dark:border-stone-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="simulated-receipt-title" className="text-sm font-bold truncate">
                Simulated Receipt Generator
              </h2>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                Generate authentic thermal receipt documentation for expenditure record-keeping
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAiEnhance}
              disabled={isAiGenerating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-paper-200/70 dark:hover:bg-stone-700 transition-colors disabled:opacity-50"
              title="Use Gemini AI to synthesize realistic merchant line items"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isAiGenerating ? 'animate-spin' : ''}`} />
              <span>{isAiGenerating ? 'Synthesizing…' : 'AI Enhance'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowEditor((v) => !v)}
              className={`p-1.5 rounded-lg border transition-colors ${
                showEditor
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                  : 'bg-white dark:bg-stone-800 border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
              }`}
              title="Toggle receipt fields editor"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body: Split view of Preview + Editor */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Canvas Live Preview */}
          <div className={`${showEditor ? 'md:col-span-6' : 'md:col-span-12'} flex flex-col items-center justify-center min-w-0`}>
            <div className="shadow-xl rounded-lg overflow-hidden border border-paper-300 dark:border-stone-800 max-w-[340px] w-full bg-[#1c1917] p-2 flex justify-center">
              <canvas
                ref={canvasRef}
                className="w-full max-w-[320px] h-auto shadow-md block"
              />
            </div>
            {aiError && (
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-2 text-center max-w-sm">
                {aiError}
              </p>
            )}
          </div>

          {/* Optional Interactive Field Editor */}
          {showEditor && (
            <div className="md:col-span-6 space-y-4 text-xs">
              <div className="p-3 bg-paper-100/70 dark:bg-stone-950/50 rounded-xl border border-paper-200 dark:border-stone-800 space-y-3">
                <h3 className="font-semibold text-stone-900 dark:text-stone-100">Merchant &amp; Store Details</h3>
                <div className="space-y-1">
                  <label className="text-[11px] text-stone-600 dark:text-stone-400">Store / Merchant Name</label>
                  <input
                    type="text"
                    value={receiptData.merchantName}
                    onChange={(e) => setReceiptData({ ...receiptData, merchantName: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-stone-600 dark:text-stone-400">Address line</label>
                    <input
                      type="text"
                      value={receiptData.storeAddress}
                      onChange={(e) => setReceiptData({ ...receiptData, storeAddress: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-stone-600 dark:text-stone-400">Phone</label>
                    <input
                      type="text"
                      value={receiptData.storePhone}
                      onChange={(e) => setReceiptData({ ...receiptData, storePhone: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-stone-600 dark:text-stone-400">Receipt / Ref #</label>
                    <input
                      type="text"
                      value={receiptData.receiptNumber}
                      onChange={(e) => setReceiptData({ ...receiptData, receiptNumber: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-stone-600 dark:text-stone-400">Date</label>
                    <input
                      type="date"
                      value={receiptData.date}
                      onChange={(e) => setReceiptData({ ...receiptData, date: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Line Items Editor */}
              <div className="p-3 bg-paper-100/70 dark:bg-stone-950/50 rounded-xl border border-paper-200 dark:border-stone-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-stone-900 dark:text-stone-100">Itemized Breakdown</h3>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {receiptData.items.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => {
                          const next = [...receiptData.items];
                          next[idx] = { ...next[idx], description: e.target.value.toUpperCase() };
                          setReceiptData({ ...receiptData, items: next });
                        }}
                        placeholder="Item name"
                        className="flex-1 px-2 py-1 rounded bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        step="any"
                        value={item.total}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          const next = [...receiptData.items];
                          next[idx] = { ...next[idx], total: val };
                          const newSub = next.reduce((acc, it) => acc + (Number(it.total) || 0), 0);
                          const newTax = Number((newSub * (receiptData.taxRatePct / 100)).toFixed(2));
                          setReceiptData({
                            ...receiptData,
                            items: next,
                            subtotal: newSub,
                            taxAmount: newTax,
                            total: Number((newSub + newTax).toFixed(2)),
                          });
                        }}
                        className="w-20 px-2 py-1 rounded bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 font-mono text-[11px] text-right"
                      />
                      {receiptData.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="p-1 text-stone-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-paper-200 dark:border-stone-800 flex items-center justify-between gap-3 bg-paper-100/60 dark:bg-stone-950/50">
          <div className="text-[11px] text-stone-500 dark:text-stone-400">
            Renders a crisp thermal receipt image and attaches to expense #{receiptData.receiptNumber}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAttach}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Attach Receipt Image</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
