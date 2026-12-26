import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { Category, Transaction } from '../types/finance';
import { FireAnnualExpenseItem, FireExpenseWorksheet } from '../types/fire';
import { formatPeriodLabel, ReportPeriod } from '../utils/dateRange';
import { formatCurrency, generateId } from '../utils/defaults';
import { buildAnnualExpensesFromCashflow } from '../utils/fireExpenseWorksheet';
import { getAssetUrl } from '../utils/urlRouting';
import { normalizeCategorySortKey } from '../utils/categories';

interface ExpenseCompareActualsModalProps {
  open: boolean;
  currency: string;
  worksheet: FireExpenseWorksheet;
  cashflowTransactions: Transaction[];
  cashflowCategories: Category[];
  prev12Period: ReportPeriod;
  latest12Period: ReportPeriod | null;
  hasDistinctLatestPeriod: boolean;
  initialWindow: 'prev12' | 'latest12';
  onClose: () => void;
  onSave: (
    nextAnnualItems: FireAnnualExpenseItem[],
    periodLabel: string
  ) => void;
}

type CompareFilter = 'all' | 'differs' | 'missing';

interface DraftExpenseRow extends FireAnnualExpenseItem {
  projectedInput: string;
}

function toDraftRows(items: FireAnnualExpenseItem[]): DraftExpenseRow[] {
  return items.map((item) => ({
    ...item,
    projectedInput: String(Math.round(item.projectedAnnualAmount || 0)),
  }));
}

export function ExpenseCompareActualsModal({
  open,
  currency,
  worksheet,
  cashflowTransactions,
  cashflowCategories,
  prev12Period,
  latest12Period,
  hasDistinctLatestPeriod,
  initialWindow,
  onClose,
  onSave,
}: ExpenseCompareActualsModalProps) {
  const [selectedWindow, setSelectedWindow] = useState<'prev12' | 'latest12'>(initialWindow);
  const [filterMode, setFilterMode] = useState<CompareFilter>('all');
  const [draftRows, setDraftRows] = useState<DraftExpenseRow[]>([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemAmount, setNewItemAmount] = useState('');
  const [showAddCustom, setShowAddCustom] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedWindow(initialWindow);
    setFilterMode('all');
    setDraftRows(toDraftRows(worksheet.annualItems));
    setNewItemName('');
    setNewItemAmount('');
    setShowAddCustom(false);
  }, [open, initialWindow, worksheet.annualItems]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activePeriod: ReportPeriod =
    selectedWindow === 'latest12' && latest12Period ? latest12Period : prev12Period;
  const activePeriodLabel = useMemo(() => formatPeriodLabel(activePeriod), [activePeriod]);
  const prev12Label = useMemo(() => formatPeriodLabel(prev12Period), [prev12Period]);
  const latest12Label = useMemo(
    () => (latest12Period ? formatPeriodLabel(latest12Period) : null),
    [latest12Period]
  );

  const cashflowSource = useMemo(
    () =>
      buildAnnualExpensesFromCashflow(
        cashflowTransactions,
        cashflowCategories,
        activePeriod
      ),
    [cashflowTransactions, cashflowCategories, activePeriod]
  );

  // Lookup maps for Cashflow actuals
  const cashflowLookup = useMemo(() => {
    const byCatId = new Map<string, FireAnnualExpenseItem>();
    const byName = new Map<string, FireAnnualExpenseItem>();
    const byNormalizedName = new Map<string, FireAnnualExpenseItem>();
    for (const item of cashflowSource.items) {
      if (item.categoryId) byCatId.set(item.categoryId, item);
      byName.set(item.name.trim().toLowerCase(), item);
      const norm = normalizeCategorySortKey(item.name).toLowerCase();
      if (norm && !byNormalizedName.has(norm)) {
        byNormalizedName.set(norm, item);
      }
    }
    return { byCatId, byName, byNormalizedName };
  }, [cashflowSource.items]);

  const findCashflowMatch = (row: Pick<FireAnnualExpenseItem, 'categoryId' | 'name'>) => {
    if (row.categoryId && cashflowLookup.byCatId.has(row.categoryId)) {
      return cashflowLookup.byCatId.get(row.categoryId)!;
    }
    return (
      cashflowLookup.byName.get(row.name.trim().toLowerCase()) ??
      cashflowLookup.byNormalizedName.get(normalizeCategorySortKey(row.name).toLowerCase()) ??
      null
    );
  };

  // Cashflow items not yet present in draftRows
  const missingCashflowItems = useMemo(() => {
    const presentCatIds = new Set(
      draftRows.map((r) => r.categoryId).filter((id): id is string => Boolean(id))
    );
    const presentNames = new Set(draftRows.map((r) => r.name.trim().toLowerCase()));
    const presentNormalizedNames = new Set(
      draftRows.map((r) => normalizeCategorySortKey(r.name).toLowerCase()).filter(Boolean)
    );
    return cashflowSource.items.filter((cfItem) => {
      if (cfItem.categoryId && presentCatIds.has(cfItem.categoryId)) return false;
      if (presentNames.has(cfItem.name.trim().toLowerCase())) return false;
      const norm = normalizeCategorySortKey(cfItem.name).toLowerCase();
      if (norm && presentNormalizedNames.has(norm)) return false;
      return true;
    });
  }, [cashflowSource.items, draftRows]);

  const totals = useMemo(() => {
    const projectedTotal = draftRows.reduce(
      (sum, r) => sum + Math.max(0, Number(r.projectedAnnualAmount) || 0),
      0
    );
    const currentWorksheetTotal = worksheet.annualItems.reduce(
      (sum, r) => sum + Math.max(0, Number(r.projectedAnnualAmount) || 0),
      0
    );
    const cashflowTotal = cashflowSource.totalHistorical;
    const diffVsCashflow = projectedTotal - cashflowTotal;
    return {
      projectedTotal,
      currentWorksheetTotal,
      cashflowTotal,
      diffVsCashflow,
    };
  }, [cashflowSource.totalHistorical, draftRows, worksheet.annualItems]);

  const visibleDraftRows = useMemo(() => {
    if (filterMode === 'missing') return [];
    if (filterMode === 'all') return draftRows;
    return draftRows.filter((row) => {
      const match = findCashflowMatch(row);
      if (!match) return true;
      const projDiff = Math.abs(row.projectedAnnualAmount - match.historical12mAmount) > 1;
      const histDiff = Math.abs(row.historical12mAmount - match.historical12mAmount) > 1;
      return projDiff || histDiff;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftRows, filterMode, cashflowLookup]);

  const visibleMissingItems = useMemo(() => {
    if (filterMode === 'differs') return missingCashflowItems.filter((i) => i.historical12mAmount > 0);
    return missingCashflowItems;
  }, [filterMode, missingCashflowItems]);

  if (!open) return null;

  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });
  const fmtSigned = (val: number) => {
    const rounded = Math.round(val);
    if (rounded === 0) return fmt(0);
    return `${rounded > 0 ? '+' : '−'}${fmt(Math.abs(rounded))}`;
  };

  const handleUpdateProjectedDraft = (rowId: string, raw: string) => {
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const parsed = raw.trim() === '' ? row.projectedAnnualAmount : Number(raw);
        const validNum =
          raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 0
            ? Math.round(parsed)
            : row.projectedAnnualAmount;
        return {
          ...row,
          projectedInput: raw,
          projectedAnnualAmount: validNum,
        };
      })
    );
  };

  const handleBlurProjectedDraft = (rowId: string) => {
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const trimmed = row.projectedInput.trim();
        if (trimmed === '') {
          return {
            ...row,
            projectedAnnualAmount: 0,
            projectedInput: '0',
          };
        }
        const parsed = Number(trimmed);
        const clean = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
        return {
          ...row,
          projectedAnnualAmount: clean,
          projectedInput: String(clean),
        };
      })
    );
  };

  const handleUpdateName = (rowId: string, name: string) => {
    setDraftRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, name } : row))
    );
  };

  const handleUseCashflowActual = (
    rowId: string,
    actualAmount: number,
    updateProjected: boolean
  ) => {
    const clean = Math.max(0, Math.round(actualAmount));
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          historical12mAmount: clean,
          ...(updateProjected
            ? {
                projectedAnnualAmount: clean,
                projectedInput: String(clean),
              }
            : {}),
        };
      })
    );
  };

  const handleRemoveRow = (rowId: string) => {
    setDraftRows((prev) => prev.filter((row) => row.id !== rowId));
  };

  const handleAddMissingItem = (cfItem: FireAnnualExpenseItem) => {
    const cleanAmount = Math.max(0, Math.round(cfItem.historical12mAmount));
    setDraftRows((prev) => [
      ...prev,
      {
        ...cfItem,
        id: generateId('exp_ann'),
        historical12mAmount: cleanAmount,
        projectedAnnualAmount: cleanAmount,
        projectedInput: String(cleanAmount),
      },
    ]);
  };

  const handleAddAllMissingNonZero = () => {
    const toAdd = missingCashflowItems.filter((i) => i.historical12mAmount > 0);
    if (toAdd.length === 0) return;
    setDraftRows((prev) => [
      ...prev,
      ...toAdd.map((cfItem) => {
        const cleanAmount = Math.max(0, Math.round(cfItem.historical12mAmount));
        return {
          ...cfItem,
          id: generateId('exp_ann'),
          historical12mAmount: cleanAmount,
          projectedAnnualAmount: cleanAmount,
          projectedInput: String(cleanAmount),
        };
      }),
    ]);
  };

  const handleSyncAllToActuals = () => {
    setDraftRows((prev) =>
      prev.map((row) => {
        const match = findCashflowMatch(row);
        if (!match) return row;
        const clean = Math.max(0, Math.round(match.historical12mAmount));
        return {
          ...row,
          historical12mAmount: clean,
          projectedAnnualAmount: clean,
          projectedInput: String(clean),
        };
      })
    );
  };

  const handleAddCustomRow = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newItemName.trim();
    if (!cleanName) return;
    const parsed = Math.max(0, Math.round(Number(newItemAmount) || 0));
    const created: DraftExpenseRow = {
      id: generateId('exp_ann'),
      categoryId: null,
      name: cleanName,
      historical12mAmount: 0,
      projectedAnnualAmount: parsed,
      projectedInput: String(parsed),
      notes: 'Manual expense',
    };
    setDraftRows((prev) => [...prev, created]);
    setNewItemName('');
    setNewItemAmount('');
    setShowAddCustom(false);
  };

  const handleCommit = () => {
    const cleaned: FireAnnualExpenseItem[] = draftRows
      .filter((r) => r.name.trim().length > 0)
      .map(({ projectedInput: _ignored, ...rest }) => ({
        ...rest,
        name: rest.name.trim(),
        historical12mAmount: Math.max(0, Math.round(rest.historical12mAmount || 0)),
        projectedAnnualAmount: Math.max(0, Math.round(rest.projectedAnnualAmount || 0)),
      }));
    onSave(cleaned, activePeriodLabel);
    onClose();
  };

  const hasOutOfSyncActuals = draftRows.some((row) => {
    const match = findCashflowMatch(row);
    return (
      match &&
      (Math.abs(row.projectedAnnualAmount - match.historical12mAmount) > 1 ||
        Math.abs(row.historical12mAmount - match.historical12mAmount) > 1)
    );
  });

  const nonZeroMissingCount = missingCashflowItems.filter((i) => i.historical12mAmount > 0).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-actuals-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 flex items-center justify-center shrink-0">
              <img
                src={getAssetUrl('assets/clear-cashflow-logo.png')}
                alt="ClearCashflow"
                referrerPolicy="no-referrer"
                className="w-5 h-5 object-contain shrink-0"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="compare-actuals-modal-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Compare to ClearCashflow Actuals
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 sm:hidden font-mono tabular-nums">
                {activePeriodLabel} 12-month actuals
              </p>
              <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
                Compare your projected expenses with 12-month ClearCashflow spending ({activePeriodLabel}). Add missing categories, update individual rows from actuals, or edit amounts manually.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close compare to actuals modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Compact 3-Column Summary Strip */}
        <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-2 py-1.5 sm:px-4 sm:py-2 shrink-0">
          <div className="px-1.5 sm:px-2 min-w-0 text-center sm:text-left">
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">Actuals</span>
              <span className="hidden sm:inline">Cashflow Actuals ({activePeriodLabel})</span>
            </p>
            <p className="font-mono tabular-nums font-semibold text-xs sm:text-base text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {fmt(totals.cashflowTotal)}
              <span className="text-[10px] sm:text-xs font-normal text-slate-500 dark:text-slate-400">/yr</span>
            </p>
          </div>
          <div className="px-1.5 sm:px-2 min-w-0 text-center sm:text-left">
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">Projected</span>
              <span className="hidden sm:inline">Projected Regular (Draft)</span>
            </p>
            <p className="font-mono tabular-nums font-semibold text-xs sm:text-base text-blue-600 dark:text-blue-400 truncate mt-0.5">
              {fmt(totals.projectedTotal)}
              <span className="text-[10px] sm:text-xs font-normal text-slate-500 dark:text-slate-400">/yr</span>
            </p>
          </div>
          <div className="px-1.5 sm:px-2 min-w-0 text-center sm:text-left">
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">Diff</span>
              <span className="hidden sm:inline">Diff vs. Actuals</span>
            </p>
            <p
              className={`font-mono tabular-nums font-semibold text-xs sm:text-base truncate mt-0.5 ${
                Math.round(totals.diffVsCashflow) > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : Math.round(totals.diffVsCashflow) < 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {fmtSigned(totals.diffVsCashflow)}
              <span className="text-[10px] sm:text-xs font-normal text-slate-500 dark:text-slate-400">/yr</span>
            </p>
          </div>
        </div>

        {/* Toolbar */}
        <div className="px-3 py-2 sm:px-5 sm:py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label="Filter expense comparison rows"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: `All (${draftRows.length + missingCashflowItems.length})`, short: `All (${draftRows.length + missingCashflowItems.length})` },
                  { id: 'differs', label: 'Differences', short: 'Diff' },
                  { id: 'missing', label: `Not in Worksheet (${missingCashflowItems.length})`, short: `Missing (${missingCashflowItems.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    filterMode === tab.id
                      ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="sm:hidden">{tab.short}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              ))}
            </div>

            {hasDistinctLatestPeriod && latest12Label && (
              <select
                aria-label="Select 12-month Cashflow comparison period"
                value={selectedWindow}
                onChange={(e) => setSelectedWindow(e.target.value as 'prev12' | 'latest12')}
                className="min-h-[28px] sm:min-h-[30px] max-w-[130px] sm:max-w-none bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="prev12">Prev 12 mo ({prev12Label})</option>
                <option value="latest12">Latest 12 mo ({latest12Label})</option>
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 ml-auto">
            {nonZeroMissingCount > 0 && (
              <button
                type="button"
                onClick={handleAddAllMissingNonZero}
                className="min-h-[28px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-[10px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Add {nonZeroMissingCount} Missing</span>
              </button>
            )}

            {hasOutOfSyncActuals && (
              <button
                type="button"
                onClick={handleSyncAllToActuals}
                className="min-h-[28px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-[10px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Match Actuals</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddCustom((v) => !v)}
              className="min-h-[28px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-[10px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span>Add Expense</span>
            </button>
          </div>
        </div>

        {/* Optional Inline Custom Expense Add Form */}
        {showAddCustom && (
          <form
            onSubmit={handleAddCustomRow}
            className="px-3 py-2 sm:px-4 sm:py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex flex-wrap items-center gap-2 shrink-0"
          >
            <input
              type="text"
              placeholder="Expense name"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              className="flex-1 min-w-[140px] min-h-[30px] sm:min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 sm:px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              autoFocus
            />
            <input
              type="number"
              min={0}
              step={100}
              placeholder="Annual $"
              value={newItemAmount}
              onChange={(e) => setNewItemAmount(e.target.value)}
              className="w-24 sm:w-32 min-h-[30px] sm:min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 sm:px-2.5 py-1 text-xs font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <button
              type="submit"
              disabled={!newItemName.trim()}
              className="min-h-[30px] sm:min-h-[32px] px-2.5 sm:px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Add Row
            </button>
            <button
              type="button"
              onClick={() => setShowAddCustom(false)}
              className="min-h-[30px] sm:min-h-[32px] px-2 py-1 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Comparison Data: Mobile Cards + Desktop Table */}
        <div className="flex-1 overflow-y-auto thin-scrollbar bg-slate-50/50 dark:bg-[#11161A]">
          {visibleDraftRows.length === 0 && visibleMissingItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {filterMode === 'differs'
                ? 'All worksheet expenses already match ClearCashflow 12-month actuals.'
                : filterMode === 'missing'
                ? 'Every ClearCashflow expense category is already included in your worksheet.'
                : 'No expense items or ClearCashflow categories found yet.'}
            </div>
          ) : (
            <>
              {/* Mobile View (< sm): Compact Stacked Cards */}
              <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
                {visibleDraftRows.map((row) => {
                  const match = findCashflowMatch(row);
                  const cfActual = match ? Math.round(match.historical12mAmount) : null;
                  const diff = cfActual !== null ? row.projectedAnnualAmount - cfActual : null;
                  const isProjSynced = cfActual !== null && Math.abs(row.projectedAnnualAmount - cfActual) <= 1;
                  const isHistStale = cfActual !== null && Math.abs(row.historical12mAmount - cfActual) > 1;

                  return (
                    <div key={row.id} className="p-3 space-y-2 hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                      {/* Name & Quick Actions */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <input
                            type="text"
                            aria-label={`Expense name for ${row.name}`}
                            value={row.name}
                            onChange={(e) => handleUpdateName(row.id, e.target.value)}
                            className="w-full bg-transparent border-b border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 font-medium text-xs text-slate-900 dark:text-slate-100 px-1 py-0.5 -ml-1 focus:bg-white dark:focus:bg-[#1B2329] rounded focus:outline-none"
                          />
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 px-1 truncate">
                            {match ? 'Cashflow matched' : 'Manual'}
                            {isHistStale && (
                              <span className="text-amber-700 dark:text-amber-400">
                                {' '}· Saved actual {fmt(row.historical12mAmount)}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {cfActual !== null && (!isProjSynced || isHistStale) && (
                            <button
                              type="button"
                              onClick={() => handleUseCashflowActual(row.id, cfActual, true)}
                              className="min-h-[26px] px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-[10px] font-medium text-blue-700 dark:text-blue-300 whitespace-nowrap cursor-pointer"
                            >
                              {isProjSynced ? 'Sync' : 'Use Actual'}
                            </button>
                          )}
                          {cfActual !== null && isProjSynced && !isHistStale && (
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-0.5 px-1 font-medium">
                              <Check className="w-3 h-3" />
                              Synced
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            aria-label={`Remove ${row.name}`}
                            className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Numbers Grid: Actual | Projected Input | Diff */}
                      <div className="grid grid-cols-3 items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/60 text-xs">
                        <div>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">Actual (12m)</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                            {cfActual !== null ? fmt(cfActual) : '—'}
                          </span>
                        </div>

                        <div>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">Projected ($/yr)</span>
                          <input
                            type="number"
                            min={0}
                            step={100}
                            aria-label={`Projected annual expense for ${row.name}`}
                            value={row.projectedInput}
                            onChange={(e) => handleUpdateProjectedDraft(row.id, e.target.value)}
                            onBlur={() => handleBlurProjectedDraft(row.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            className="w-full min-h-[28px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-md px-1.5 py-0.5 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600/40"
                          />
                        </div>

                        <div className="text-right">
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">Diff vs. Actual</span>
                          <span className="font-mono tabular-nums text-xs">
                            {diff === null ? (
                              <span className="text-slate-400">—</span>
                            ) : Math.abs(diff) <= 1 ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">Matched</span>
                            ) : (
                              <span className={diff > 0 ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                                {fmtSigned(diff)}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Missing Cashflow Items on Mobile */}
                {visibleMissingItems.length > 0 && (
                  <div className="p-2.5 bg-slate-50/80 dark:bg-slate-900/50">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
                      Not in Worksheet ({visibleMissingItems.length})
                    </p>
                    <div className="space-y-1.5">
                      {visibleMissingItems.map((cfItem) => (
                        <div
                          key={cfItem.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-xs text-slate-900 dark:text-slate-100 truncate">
                              {cfItem.name}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              Cashflow 12m: {fmt(cfItem.historical12mAmount)}/yr
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddMissingItem(cfItem)}
                            className="min-h-[28px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Actual</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop View (>= sm): Structured Tabular Grid */}
              <table className="hidden sm:table w-full text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="text-left font-medium px-4 py-2">Expense Item</th>
                    <th className="text-right font-medium px-3 py-2 whitespace-nowrap">
                      Cashflow 12m
                    </th>
                    <th className="text-right font-medium px-3 py-2 whitespace-nowrap">
                      Projected ($/yr)
                    </th>
                    <th className="text-right font-medium px-3 py-2 whitespace-nowrap">
                      Diff vs. Actual
                    </th>
                    <th className="text-right font-medium px-4 py-2 whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {visibleDraftRows.map((row) => {
                    const match = findCashflowMatch(row);
                    const cfActual = match ? Math.round(match.historical12mAmount) : null;
                    const diff = cfActual !== null ? row.projectedAnnualAmount - cfActual : null;
                    const isProjSynced = cfActual !== null && Math.abs(row.projectedAnnualAmount - cfActual) <= 1;
                    const isHistStale = cfActual !== null && Math.abs(row.historical12mAmount - cfActual) > 1;

                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors"
                      >
                        <td className="px-4 py-2 align-middle">
                          <input
                            type="text"
                            aria-label={`Expense name for ${row.name}`}
                            value={row.name}
                            onChange={(e) => handleUpdateName(row.id, e.target.value)}
                            className="w-full min-w-[140px] bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:bg-white dark:focus:bg-[#1B2329] focus:border-blue-500 rounded-md px-1.5 py-0.5 -ml-1.5 font-medium text-slate-900 dark:text-slate-100 focus:outline-none"
                          />
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {match
                              ? `ClearCashflow match${match.notes ? ` · ${match.notes}` : ''}`
                              : 'Manual / custom expense'}
                            {isHistStale && (
                              <span className="text-amber-700 dark:text-amber-400">
                                {' '}
                                · Saved actual {fmt(row.historical12mAmount)}
                              </span>
                            )}
                          </p>
                        </td>

                        <td className="px-3 py-2 text-right font-mono tabular-nums align-middle whitespace-nowrap text-slate-700 dark:text-slate-200">
                          {cfActual !== null ? (
                            <div>
                              <span>{fmt(cfActual)}</span>
                              {isHistStale && !isProjSynced && (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => handleUseCashflowActual(row.id, cfActual, false)}
                                    className="text-[10px] font-sans text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                  >
                                    Update ref only
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>

                        <td className="px-3 py-2 text-right align-middle">
                          <input
                            type="number"
                            min={0}
                            step={100}
                            aria-label={`Projected annual expense for ${row.name}`}
                            value={row.projectedInput}
                            onChange={(e) => handleUpdateProjectedDraft(row.id, e.target.value)}
                            onBlur={() => handleBlurProjectedDraft(row.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            className="w-28 min-h-[30px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-right text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                          />
                        </td>

                        <td className="px-3 py-2 text-right font-mono tabular-nums align-middle whitespace-nowrap">
                          {diff === null ? (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          ) : Math.abs(diff) <= 1 ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Matched</span>
                          ) : (
                            <span
                              className={
                                diff > 0
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {fmtSigned(diff)}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-2 text-right align-middle whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {cfActual !== null && (!isProjSynced || isHistStale) && (
                              <button
                                type="button"
                                onClick={() => handleUseCashflowActual(row.id, cfActual, true)}
                                className="min-h-[28px] px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-[11px] font-medium text-blue-700 dark:text-blue-300 whitespace-nowrap cursor-pointer"
                              >
                                {isProjSynced ? 'Sync Actual' : 'Use Actual'}
                              </button>
                            )}
                            {cfActual !== null && isProjSynced && !isHistStale && (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 px-1">
                                <Check className="w-3 h-3" />
                                Synced
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              aria-label={`Remove ${row.name}`}
                              title={`Remove ${row.name}`}
                              className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {/* Cashflow Categories Missing from Worksheet on Desktop */}
                  {visibleMissingItems.length > 0 && (
                    <>
                      <tr className="bg-slate-50/80 dark:bg-slate-900/50">
                        <td
                          colSpan={5}
                          className="px-4 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          In ClearCashflow — Not Yet in Expense Worksheet ({visibleMissingItems.length})
                        </td>
                      </tr>
                      {visibleMissingItems.map((cfItem) => (
                        <tr
                          key={cfItem.id}
                          className="bg-blue-50/20 dark:bg-blue-950/10 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors"
                        >
                          <td className="px-4 py-2 align-middle">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {cfItem.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              ClearCashflow category{cfItem.notes ? ` · ${cfItem.notes}` : ''}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums align-middle whitespace-nowrap font-medium text-slate-800 dark:text-slate-100">
                            {fmt(cfItem.historical12mAmount)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums align-middle whitespace-nowrap text-slate-400 dark:text-slate-500">
                            Not added
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums align-middle whitespace-nowrap text-slate-400 dark:text-slate-500">
                            —
                          </td>
                          <td className="px-4 py-2 text-right align-middle whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleAddMissingItem(cfItem)}
                              className="min-h-[28px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Actual</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {draftRows.length} worksheet item{draftRows.length === 1 ? '' : 's'} · New regular total{' '}
            <strong className="text-slate-800 dark:text-slate-200">{fmt(totals.projectedTotal)}/yr</strong>
          </p>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCommit}
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shrink-0"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
