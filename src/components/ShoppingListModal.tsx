import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Printer,
  Search,
  ShoppingCart,
  Store,
  Tag,
  X,
} from 'lucide-react';
import { Project, toLocalIsoDate } from '../types/project';
import { formatMoney } from '../services/currencyService';
import {
  buildShoppingListGroups,
  formatShoppingListMarkdown,
} from '../services/plannerToolsService';
import { ToastTone } from './FeedbackUI';

interface ShoppingListModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  activeProject: Project | null;
  onToggleMaterialPurchased: (projectId: string, materialId: string) => void;
  onNotify: (message: string, tone?: ToastTone, title?: string) => void;
}

export const ShoppingListModal: React.FC<ShoppingListModalProps> = ({
  isOpen,
  onClose,
  projects,
  activeProject,
  onToggleMaterialPurchased,
  onNotify,
}) => {
  const [scope, setScope] = useState<'active' | 'portfolio'>(activeProject ? 'active' : 'portfolio');
  const [groupBy, setGroupBy] = useState<'store' | 'category'>('store');
  const [includePurchased, setIncludePurchased] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (!activeProject) setScope('portfolio');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeProject, onClose]);

  const rawGroups = useMemo(
    () =>
      buildShoppingListGroups(projects, {
        scope,
        activeProjectId: activeProject?.id,
        groupBy,
        includePurchased,
      }),
    [projects, scope, activeProject?.id, groupBy, includePurchased]
  );

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawGroups;
    return rawGroups
      .map((grp) => {
        const items = grp.items.filter(
          (it) =>
            it.item.toLowerCase().includes(q) ||
            it.category.toLowerCase().includes(q) ||
            it.supplier.toLowerCase().includes(q) ||
            it.projectName.toLowerCase().includes(q)
        );
        return {
          ...grp,
          items,
          remainingCount: items.filter((i) => !i.purchased).length,
        };
      })
      .filter((grp) => grp.items.length > 0);
  }, [rawGroups, searchQuery]);

  const totalRemainingItems = useMemo(
    () => filteredGroups.reduce((sum, g) => sum + g.remainingCount, 0),
    [filteredGroups]
  );

  const totalsByCurrency = useMemo(() => {
    const map = new Map<string, number>();
    for (const grp of filteredGroups) {
      for (const it of grp.items) {
        if (!it.purchased && it.trackCosts && it.estimatedCostBase > 0) {
          map.set(it.baseCurrency, (map.get(it.baseCurrency) || 0) + it.estimatedCostBase);
        }
      }
    }
    return Array.from(map.entries());
  }, [filteredGroups]);

  if (!isOpen) return null;

  const listTitle =
    scope === 'active' && activeProject
      ? `${activeProject.name} — Store Shopping List`
      : `PlanTerra Portfolio — Store Shopping List`;

  const handleCopyMarkdown = async () => {
    try {
      const md = formatShoppingListMarkdown(filteredGroups, listTitle);
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      onNotify('Copied store-ready Markdown shopping checklist.', 'success', 'Checklist Copied');
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      onNotify('Clipboard access was denied by browser.', 'warning');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto pt-print-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shopping-list-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-6 flex flex-col max-h-[90vh] pt-print-sheet">
        {/* Header (no-print actions hidden on print) */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between gap-3 bg-paper-100/80 dark:bg-stone-850/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center border border-amber-200 dark:border-amber-500/30 shrink-0 pt-no-print">
              <ShoppingCart className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="shopping-list-title" className="text-base font-bold text-stone-900 dark:text-stone-100">
                  {listTitle}
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {totalRemainingItems} needed · {toLocalIsoDate(new Date())}
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
                {totalsByCurrency.length > 0
                  ? `Estimated remaining: ${totalsByCurrency
                      .map(([curr, amt]) => formatMoney(amt, curr as any, { whole: false }))
                      .join(' + ')}`
                  : 'Check off items at the store to update your Bill of Materials in SQLite.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 pt-no-print">
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-paper-200/70 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-200 transition-colors"
            >
              {copiedMd ? (
                <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
              )}
              <span className="hidden sm:inline">{copiedMd ? 'Copied' : 'Copy .md'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print List</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shopping list"
              className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Controls Strip (Hidden on print) */}
        <div className="px-6 py-3 border-b border-paper-200 dark:border-stone-800 bg-paper-50 dark:bg-stone-900 flex flex-wrap items-center justify-between gap-2.5 shrink-0 text-xs pt-no-print">
          <div className="flex items-center gap-2 flex-wrap">
            {activeProject && (
              <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 p-0.5">
                <button
                  type="button"
                  onClick={() => setScope('active')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    scope === 'active'
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                  }`}
                >
                  Current Project
                </button>
                <button
                  type="button"
                  onClick={() => setScope('portfolio')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    scope === 'portfolio'
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                  }`}
                >
                  All Projects ({projects.length})
                </button>
              </div>
            )}

            <div className="inline-flex rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 p-0.5">
              <button
                type="button"
                onClick={() => setGroupBy('store')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  groupBy === 'store'
                    ? 'bg-amber-500 text-stone-950 font-semibold'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                <Store className="w-3 h-3" />
                <span>By Store</span>
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('category')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  groupBy === 'category'
                    ? 'bg-amber-500 text-stone-950 font-semibold'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                <Tag className="w-3 h-3" />
                <span>By Category</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600 dark:text-stone-400 cursor-pointer select-none pl-1">
              <input
                type="checkbox"
                checked={includePurchased}
                onChange={(e) => setIncludePurchased(e.target.checked)}
                className="accent-emerald-600 rounded"
              />
              <span>Show already acquired</span>
            </label>
          </div>

          <div className="relative min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter items or stores…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Grouped Shopping List Sheet */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 pt-print-body">
          {filteredGroups.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto opacity-80" />
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {searchQuery ? 'No matching shopping items' : 'All BOM materials acquired!'}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                {searchQuery
                  ? 'Clear your search filter or switch to All Projects.'
                  : 'Toggle "Show already acquired" to review purchased materials.'}
              </p>
            </div>
          ) : (
            filteredGroups.map((group) => (
              <section
                key={group.groupKey}
                className="rounded-xl border border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-850/80 overflow-hidden break-inside-avoid"
              >
                <div className="px-4 py-2.5 bg-paper-100/90 dark:bg-stone-800/80 border-b border-paper-200 dark:border-stone-800 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    {groupBy === 'store' ? (
                      <Store className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    ) : (
                      <Tag className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    )}
                    <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {group.groupKey}
                    </h3>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-600 dark:text-stone-400">
                      {group.remainingCount} item{group.remainingCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  {group.totalsByCurrency.length > 0 && (
                    <span className="text-xs font-mono font-bold tabular-nums text-amber-800 dark:text-amber-400">
                      Est:{' '}
                      {group.totalsByCurrency
                        .map((t) => formatMoney(t.amount, t.currency, { whole: false }))
                        .join(' + ')}
                    </span>
                  )}
                </div>

                <ul className="divide-y divide-paper-200 dark:divide-stone-800/80">
                  {group.items.map((it) => (
                    <li
                      key={`${it.projectId}-${it.materialId}`}
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 text-xs pt-task-card ${
                        it.purchased ? 'opacity-60 bg-paper-50/70 dark:bg-stone-900/40 pt-task-card-done' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleMaterialPurchased(it.projectId, it.materialId)}
                        className="flex items-start gap-3 text-left flex-1 min-w-0 group"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 pt-check-btn ${
                            it.purchased
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-stone-400 dark:border-stone-600 bg-white dark:bg-stone-900 group-hover:border-emerald-500'
                          }`}
                          aria-label={it.purchased ? `Mark ${it.item} unpurchased` : `Mark ${it.item} purchased`}
                        >
                          {it.purchased && <CheckCircle2 className="w-3 h-3 pt-check-pop" />}
                        </span>
                        <div className="min-w-0">
                          <span
                            className={`font-semibold block pt-task-title ${
                              it.purchased ? 'pt-task-title-done text-stone-500' : 'text-stone-900 dark:text-stone-100'
                            }`}
                          >
                            {it.item}
                          </span>
                          <span className="text-[11px] text-stone-600 dark:text-stone-400 flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-medium text-stone-800 dark:text-stone-300">
                              Qty: {it.quantity}
                            </span>
                            <span>·</span>
                            <span>{groupBy === 'store' ? it.category : it.supplier}</span>
                            {scope === 'portfolio' && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                  {it.projectName}
                                </span>
                              </>
                            )}
                          </span>
                        </div>
                      </button>

                      {it.trackCosts && (
                        <span className="font-mono tabular-nums font-semibold text-stone-800 dark:text-stone-200 shrink-0">
                          {formatMoney(it.estimatedCostBase, it.baseCurrency, { whole: false })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
