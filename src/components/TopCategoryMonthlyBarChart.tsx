import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { MatrixRow } from '../utils/cashflowMatrix';
import { formatCompactAxis, niceCeiling } from '../utils/chartHelpers';
import { compareCategoryNames } from '../utils/categories';
import { formatCurrency, FULL_MONTH_NAMES } from '../utils/defaults';
import { filterButtonClass } from './CategoryFilterTree';

interface TopCategoryMonthlyBarChartProps {
  year: number;
  incomeRows: MatrixRow[];
  expenseRows: MatrixRow[];
  currency: string;
  onSelectCategory?: (row: MatrixRow, monthIdx: number | null) => void;
}

const EXPENSE_COLORS = [
  '#2563eb', // blue-600
  '#e11d48', // rose-600
  '#d97706', // amber-600
  '#7c3aed', // violet-600
  '#ea580c', // orange-600
  '#0891b2', // cyan-600
  '#db2777', // pink-600
  '#4f46e5', // indigo-600
  '#ca8a04', // yellow-600
  '#dc2626', // red-600
  '#0d9488', // teal-600
  '#64748b', // slate-500
  '#3b82f6', // blue-500
  '#f43f5e', // rose-500
  '#f59e0b', // amber-500
  '#8b5cf6', // violet-500
  '#f97316', // orange-500
  '#06b6d4', // cyan-500
];

const INCOME_COLORS = [
  '#059669', // emerald-600
  '#0284c7', // sky-600
  '#0d9488', // teal-600
  '#2563eb', // blue-600
  '#4f46e5', // indigo-600
  '#0891b2', // cyan-600
  '#10b981', // emerald-500
  '#38bdf8', // sky-400
  '#6366f1', // indigo-500
  '#14b8a6', // teal-500
  '#7c3aed', // violet-600
  '#64748b', // slate-500
  '#34d399', // emerald-400
  '#0ea5e9', // sky-500
];

function hasRowActivity(row: MatrixRow): boolean {
  return (
    Math.abs(row.yearTotal) > 0.004 ||
    row.months.some((v) => Math.abs(v) > 0.004)
  );
}

interface CategorySeriesItem {
  row: MatrixRow;
  color: string;
  parentName: string | null;
  displayLabel: string;
}

interface ParentGroup {
  parent: CategorySeriesItem;
  children: CategorySeriesItem[];
}

interface FilterCategoryButtonProps {
  item: CategorySeriesItem;
  compact: boolean;
  isSelected: boolean;
  currency: string;
  formatAmount: (val: number) => string;
  onToggle: (catId: string) => void;
}

function FilterCategoryButton({
  item,
  compact,
  isSelected,
  currency,
  formatAmount,
  onToggle,
}: FilterCategoryButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onToggle(item.row.id)}
      title={`${item.displayLabel}: ${formatAmount(item.row.yearTotal)} (${isSelected ? 'Selected' : 'Unselected'})`}
      className={`${filterButtonClass(isSelected ? 'selected' : 'unselected', compact)} inline-flex items-center gap-1.5 text-left`}
    >
      <span
        className={`w-2 h-2 rounded-xs shrink-0 ${isSelected ? '' : 'opacity-45'}`}
        style={{ backgroundColor: item.color }}
      />
      <span className="truncate max-w-[180px]">{item.row.name}</span>
      <span className="text-[10px] font-mono tabular-nums opacity-70 shrink-0">
        {formatCompactAxis(item.row.yearTotal, currency)}
      </span>
    </button>
  );
}

export function TopCategoryMonthlyBarChart({
  year,
  incomeRows,
  expenseRows,
  currency,
  onSelectCategory,
}: TopCategoryMonthlyBarChartProps) {
  const [flow, setFlow] = useState<'expense' | 'income'>('expense');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  // null = default (all top-level categories selected, no subcategories)
  const [customSelectionByFlow, setCustomSelectionByFlow] = useState<{
    expense: Set<string> | null;
    income: Set<string> | null;
  }>({ expense: null, income: null });
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);
  const [pinnedCatId, setPinnedCatId] = useState<string | null>(null);

  const {
    allSeries,
    topLevelItems,
    parentGroups,
    orphanChildren,
    allIds,
    topLevelIds,
    seriesById,
  } = useMemo(() => {
    const source = flow === 'expense' ? expenseRows : incomeRows;
    const palette = flow === 'expense' ? EXPENSE_COLORS : INCOME_COLORS;

    const activeRows = source.filter(hasRowActivity);
    const parentRows = activeRows
      .filter((r) => !r.isChild)
      .sort((a, b) => b.yearTotal - a.yearTotal);
    const parentIdSet = new Set(parentRows.map((r) => r.id));
    const parentNameMap = new Map(parentRows.map((r) => [r.id, r.name]));

    const childrenByParent = new Map<string, MatrixRow[]>();
    const orphans: MatrixRow[] = [];

    for (const r of activeRows) {
      if (!r.isChild) continue;
      if (r.parentId && parentIdSet.has(r.parentId)) {
        const list = childrenByParent.get(r.parentId) ?? [];
        list.push(r);
        childrenByParent.set(r.parentId, list);
      } else {
        orphans.push(r);
      }
    }

    for (const [, list] of childrenByParent) {
      list.sort((a, b) => b.yearTotal - a.yearTotal);
    }
    orphans.sort((a, b) => b.yearTotal - a.yearTotal);

    const flat: CategorySeriesItem[] = [];
    const topItems: CategorySeriesItem[] = [];
    const groups: ParentGroup[] = [];
    const byId = new Map<string, CategorySeriesItem>();
    let colorIdx = 0;

    // Assign palette colors to top-level categories first so defaults have max contrast
    const parentColorMap = new Map<string, string>();
    for (const p of parentRows) {
      parentColorMap.set(p.id, palette[colorIdx % palette.length]);
      colorIdx += 1;
    }

    for (const p of parentRows) {
      const parentItem: CategorySeriesItem = {
        row: p,
        color: parentColorMap.get(p.id) ?? palette[0],
        parentName: null,
        displayLabel: p.name,
      };
      topItems.push(parentItem);
      flat.push(parentItem);
      byId.set(p.id, parentItem);

      const childItems: CategorySeriesItem[] = [];
      for (const ch of childrenByParent.get(p.id) ?? []) {
        const pName = parentNameMap.get(p.id) ?? null;
        const item: CategorySeriesItem = {
          row: ch,
          color: palette[colorIdx % palette.length],
          parentName: pName,
          displayLabel: pName ? `${pName} › ${ch.name}` : ch.name,
        };
        colorIdx += 1;
        childItems.push(item);
        flat.push(item);
        byId.set(ch.id, item);
      }

      groups.push({ parent: parentItem, children: childItems });
    }

    const orphanItems: CategorySeriesItem[] = [];
    for (const ch of orphans) {
      const item: CategorySeriesItem = {
        row: ch,
        color: palette[colorIdx % palette.length],
        parentName: null,
        displayLabel: ch.name,
      };
      colorIdx += 1;
      orphanItems.push(item);
      flat.push(item);
      byId.set(ch.id, item);
    }

    return {
      allSeries: flat,
      topLevelItems: topItems,
      parentGroups: groups,
      orphanChildren: orphanItems,
      allIds: new Set(flat.map((s) => s.row.id)),
      topLevelIds: new Set(topItems.map((s) => s.row.id)),
      seriesById: byId,
    };
  }, [flow, expenseRows, incomeRows]);

  const customSelection = customSelectionByFlow[flow];

  const effectiveSelectedIds = useMemo(() => {
    if (customSelection === null) return topLevelIds;
    const filtered = new Set<string>();
    for (const id of customSelection) {
      if (allIds.has(id)) filtered.add(id);
    }
    return filtered;
  }, [customSelection, topLevelIds, allIds]);

  const selectedSeries = useMemo(
    () => allSeries.filter((item) => effectiveSelectedIds.has(item.row.id)),
    [allSeries, effectiveSelectedIds]
  );

  const selectedTopCount = useMemo(
    () => topLevelItems.filter((item) => effectiveSelectedIds.has(item.row.id)).length,
    [topLevelItems, effectiveSelectedIds]
  );

  const selectedSubCount = selectedSeries.length - selectedTopCount;
  const totalSubCount = allSeries.length - topLevelItems.length;

  const isDefaultSelection = useMemo(() => {
    if (customSelection === null) return true;
    if (effectiveSelectedIds.size !== topLevelIds.size) return false;
    for (const id of topLevelIds) {
      if (!effectiveSelectedIds.has(id)) return false;
    }
    return true;
  }, [customSelection, effectiveSelectedIds, topLevelIds]);

  const hasParentChildOverlap = useMemo(() => {
    for (const item of selectedSeries) {
      if (item.row.isChild && item.row.parentId && effectiveSelectedIds.has(item.row.parentId)) {
        return true;
      }
    }
    return false;
  }, [selectedSeries, effectiveSelectedIds]);

  const updateFlowSelection = (next: Set<string> | null) => {
    setCustomSelectionByFlow((prev) => ({
      ...prev,
      [flow]: next,
    }));
    if (pinnedCatId && next !== null && !next.has(pinnedCatId)) {
      setPinnedCatId(null);
    }
  };

  const toggleCategory = (catId: string) => {
    const next = new Set(effectiveSelectedIds);
    if (next.has(catId)) {
      next.delete(catId);
    } else {
      next.add(catId);
    }
    updateFlowSelection(next);
  };

  const selectTopLevelOnly = () => updateFlowSelection(null);
  const selectAllCategories = () => updateFlowSelection(new Set(allIds));
  const clearAllCategories = () => {
    setPinnedCatId(null);
    updateFlowSelection(new Set());
  };

  const { monthGroups, maxScaleValue, totalSelectedSum, activeMonthsCount, peakBar } =
    useMemo(() => {
      let rawMax = 0;
      let total = 0;
      let activeMonths = 0;
      let peak: { monthName: string; label: string; value: number; color: string } | null = null;

      const groups = FULL_MONTH_NAMES.map((fullName, mIdx) => {
        const bars = selectedSeries
          .map((item) => {
            const val = item.row.months[mIdx] ?? 0;
            const pos = Math.max(0, val);
            return {
              item,
              value: val,
              positiveValue: pos,
            };
          })
          .filter((b) => b.positiveValue > 0.004)
          .sort(
            (a, b) =>
              b.positiveValue - a.positiveValue ||
              compareCategoryNames(a.item.displayLabel, b.item.displayLabel)
          );

        const monthSum = bars.reduce((acc, b) => acc + b.positiveValue, 0);
        if (bars.length > 0) activeMonths += 1;
        total += monthSum;

        for (const b of bars) {
          if (b.positiveValue > rawMax) {
            rawMax = b.positiveValue;
            peak = {
              monthName: fullName,
              label: b.item.displayLabel,
              value: b.positiveValue,
              color: b.item.color,
            };
          }
        }

        return {
          mIdx,
          fullName,
          monthSum,
          bars,
        };
      });

      return {
        monthGroups: groups,
        maxScaleValue: niceCeiling(rawMax),
        totalSelectedSum: total,
        activeMonthsCount: Math.max(1, activeMonths),
        peakBar: peak as { monthName: string; label: string; value: number; color: string } | null,
      };
    }, [selectedSeries]);

  const activeHighlightId =
    hoveredCatId && effectiveSelectedIds.has(hoveredCatId)
      ? hoveredCatId
      : pinnedCatId && effectiveSelectedIds.has(pinnedCatId)
      ? pinnedCatId
      : null;

  const activeHighlightSeries = activeHighlightId
    ? seriesById.get(activeHighlightId) ?? null
    : null;

  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });
  const xTicks = [0, 0.25, 0.5, 0.75, 1];

  const filterSummaryText = (() => {
    if (selectedSeries.length === 0) return 'None selected';
    if (isDefaultSelection) {
      return `All ${topLevelItems.length} top-level`;
    }
    const parts: string[] = [];
    if (selectedTopCount > 0) parts.push(`${selectedTopCount} top-level`);
    if (selectedSubCount > 0) {
      parts.push(`${selectedSubCount} subcategor${selectedSubCount === 1 ? 'y' : 'ies'}`);
    }
    return parts.join(' · ');
  })();



  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Categories by Month ({year})
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Horizontal unstacked bars grouped by month · Click any bar to view transactions
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setFlow('expense');
                setHoveredCatId(null);
                setPinnedCatId(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                flow === 'expense'
                  ? 'bg-white dark:bg-[#1E272E] text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Expenses
            </button>
            <button
              type="button"
              onClick={() => {
                setFlow('income');
                setHoveredCatId(null);
                setPinnedCatId(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                flow === 'income'
                  ? 'bg-white dark:bg-[#1E272E] text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Income
            </button>
          </div>
        </div>
      </div>

      {allSeries.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          No active {flow === 'expense' ? 'expense' : 'income'} categories in {year}.
        </div>
      ) : (
        <>
          {/* Collapsible Category Filter */}
          <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsFilterOpen((prev) => !prev)}
                aria-expanded={isFilterOpen}
                className="inline-flex items-center gap-2 text-left group cursor-pointer"
              >
                <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Category Filter
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {filterSummaryText}
                </span>
                <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
                  {isFilterOpen ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </span>
              </button>

              <div className="flex items-center gap-2 text-xs">
                {!isDefaultSelection && (
                  <button
                    type="button"
                    onClick={selectTopLevelOnly}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset to top-level
                  </button>
                )}
              </div>
            </div>

            {isFilterOpen && (
              <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5 bg-white dark:bg-[#161D22]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Select any top-level categories or subcategories independently
                    {totalSubCount > 0 && ' · Parent totals include their subcategories'}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] shrink-0">
                    <button
                      type="button"
                      onClick={selectTopLevelOnly}
                      className="px-1.5 py-0.5 rounded font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Top-level only
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={selectAllCategories}
                      className="px-1.5 py-0.5 rounded font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      All
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={clearAllCategories}
                      className="px-1.5 py-0.5 rounded font-medium text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
                  {parentGroups.map(({ parent, children }) => (
                    <div key={parent.row.id} className="space-y-1.5">
                      <div>
                        <FilterCategoryButton
                          item={parent}
                          compact={false}
                          isSelected={effectiveSelectedIds.has(parent.row.id)}
                          currency={currency}
                          formatAmount={fmt}
                          onToggle={toggleCategory}
                        />
                      </div>
                      {children.length > 0 && (
                        <div className="ml-2.5 pl-2.5 border-l border-slate-200 dark:border-slate-700/80 flex flex-wrap gap-1.5">
                          {children.map((ch) => (
                            <FilterCategoryButton
                              key={ch.row.id}
                              item={ch}
                              compact={true}
                              isSelected={effectiveSelectedIds.has(ch.row.id)}
                              currency={currency}
                              formatAmount={fmt}
                              onToggle={toggleCategory}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {orphanChildren.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Other subcategories
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {orphanChildren.map((ch) => (
                        <FilterCategoryButton
                          key={ch.row.id}
                          item={ch}
                          compact={true}
                          isSelected={effectiveSelectedIds.has(ch.row.id)}
                          currency={currency}
                          formatAmount={fmt}
                          onToggle={toggleCategory}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {selectedSeries.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs text-slate-400">
                No categories selected. Choose one or more categories in the filter above.
              </p>
              <button
                type="button"
                onClick={selectTopLevelOnly}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-950/80 transition-colors cursor-pointer"
              >
                Select all top-level categories
              </button>
            </div>
          ) : (
            <>
              {/* Summary Readout Strip */}
              <div className="min-h-[30px] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
                {activeHighlightSeries ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: activeHighlightSeries.color }}
                      />
                      {activeHighlightSeries.displayLabel}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                      {fmt(activeHighlightSeries.row.yearTotal)} total
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {fmt(
                        activeHighlightSeries.row.yearTotal /
                          Math.max(
                            1,
                            activeHighlightSeries.row.months.filter((v) => v > 0.004).length
                          )
                      )}
                      /mo avg
                    </span>
                    {pinnedCatId && (
                      <button
                        type="button"
                        onClick={() => setPinnedCatId(null)}
                        className="ml-auto text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                      >
                        Clear highlight
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                      {fmt(totalSelectedSum)} total
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {fmt(totalSelectedSum / activeMonthsCount)}/mo avg
                    </span>
                    {peakBar && (
                      <>
                        <span className="text-slate-400 hidden sm:inline">·</span>
                        <span className="hidden sm:inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                          Peak:
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: peakBar.color }}
                          />
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {peakBar.label}
                          </span>
                          <span>({peakBar.monthName.slice(0, 3)})</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {fmt(peakBar.value)}
                          </span>
                        </span>
                      </>
                    )}
                  </>
                )}

                {hasParentChildOverlap && (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 sm:ml-auto">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    Totals include both parent and subcategory selections
                  </span>
                )}
              </div>

              {/* Interactive Legend (Hover to highlight, click to pin across months) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedSeries.map((item) => {
                  const isPinned = pinnedCatId === item.row.id;
                  const isDimmed = activeHighlightId !== null && activeHighlightId !== item.row.id;
                  return (
                    <button
                      key={item.row.id}
                      type="button"
                      onMouseEnter={() => setHoveredCatId(item.row.id)}
                      onMouseLeave={() => setHoveredCatId(null)}
                      onClick={() =>
                        setPinnedCatId((prev) => (prev === item.row.id ? null : item.row.id))
                      }
                      title={`Click to ${isPinned ? 'clear highlight for' : 'highlight'} ${item.displayLabel} across all months`}
                      className={`px-2 py-0.5 rounded-lg text-[11px] inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                        isPinned
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200 font-semibold'
                          : 'bg-white dark:bg-transparent border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      } ${isDimmed ? 'opacity-40' : ''}`}
                    >
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate max-w-[190px]">{item.displayLabel}</span>
                      <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                        {formatCompactAxis(item.row.yearTotal, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Horizontal Unstacked Bar Chart Grouped by Month */}
              <div className="overflow-x-auto thin-scrollbar border border-slate-200/80 dark:border-slate-800 rounded-xl">
                <div className="w-full sm:min-w-[520px]">
                  {/* Shared X-Axis Scale Header */}
                  <div className="sticky top-0 z-10 flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-2 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-[9px] sm:text-[10px] tracking-tight sm:tracking-normal font-mono tabular-nums text-slate-500 dark:text-slate-400 select-none">
                    <div className="w-[96px] sm:w-[190px] shrink-0 font-sans font-semibold text-[10px] sm:text-[11px] tracking-normal text-slate-600 dark:text-slate-300 truncate">
                      <span className="sm:hidden">Category</span>
                      <span className="hidden sm:inline">Month / Category</span>
                    </div>
                    <div className="flex-1 min-w-0 relative h-4">
                      {xTicks.map((ratio) => {
                        const isQuarter = ratio === 0.25 || ratio === 0.75;
                        const alignClass =
                          ratio === 0
                            ? 'left-0 translate-x-0'
                            : ratio === 1
                            ? 'right-0 translate-x-0'
                            : '-translate-x-1/2';
                        return (
                          <span
                            key={ratio}
                            style={ratio === 1 ? undefined : { left: `${ratio * 100}%` }}
                            className={`absolute top-0 leading-4 whitespace-nowrap ${alignClass} ${
                              isQuarter ? 'hidden sm:inline' : ''
                            }`}
                          >
                            {formatCompactAxis(maxScaleValue * ratio, currency)}
                          </span>
                        );
                      })}
                    </div>
                    <div className="w-[58px] sm:w-[84px] shrink-0 text-right font-sans font-semibold text-[10px] sm:text-[11px] tracking-normal text-slate-600 dark:text-slate-300">
                      Amount
                    </div>
                  </div>

                  {/* Month Groups */}
                  <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {monthGroups.map((group) => {
                      const hasBars = group.bars.length > 0;
                      return (
                        <div key={group.fullName} className="px-2 sm:px-3 py-1.5">
                          {/* Month Header */}
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span
                              className={`text-xs font-semibold ${
                                hasBars
                                  ? 'text-slate-900 dark:text-slate-100'
                                  : 'text-slate-400 dark:text-slate-500 font-medium'
                              }`}
                            >
                              {group.fullName}
                            </span>
                            <span
                              className={`font-mono tabular-nums text-[11px] ${
                                hasBars
                                  ? 'font-semibold text-slate-700 dark:text-slate-300'
                                  : 'text-slate-400 dark:text-slate-600'
                              }`}
                            >
                              {hasBars ? fmt(group.monthSum) : '—'}
                            </span>
                          </div>

                          {/* Category Bars for this Month */}
                          {hasBars ? (
                            <div className="space-y-0">
                              {group.bars.map(({ item, value, positiveValue }) => {
                                const widthPct =
                                  maxScaleValue > 0
                                    ? Math.min(100, (positiveValue / maxScaleValue) * 100)
                                    : 0;
                                const isDimmed =
                                  activeHighlightId !== null && activeHighlightId !== item.row.id;
                                const isActive = activeHighlightId === item.row.id;

                                return (
                                  <button
                                    key={`${group.mIdx}-${item.row.id}`}
                                    type="button"
                                    onMouseEnter={() => setHoveredCatId(item.row.id)}
                                    onMouseLeave={() => setHoveredCatId(null)}
                                    onClick={() => onSelectCategory?.(item.row, group.mIdx)}
                                    title={`${group.fullName} · ${item.displayLabel}: ${fmt(value)} (click to view transactions)`}
                                    className={`w-full flex items-center gap-1.5 sm:gap-3 py-0.5 rounded-md text-left transition-all cursor-pointer ${
                                      isActive
                                        ? 'bg-slate-100/90 dark:bg-slate-800/70'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                    } ${isDimmed ? 'opacity-30' : 'opacity-100'}`}
                                  >
                                    {/* Category Name */}
                                    <div className="w-[96px] sm:w-[190px] shrink-0 flex items-center gap-1 sm:gap-1.5 min-w-0 pl-0.5 sm:pl-2">
                                      <span
                                        className="w-2 h-2 rounded-xs shrink-0"
                                        style={{ backgroundColor: item.color }}
                                      />
                                      <span className="truncate text-[10.5px] sm:text-[11px] text-slate-700 dark:text-slate-300">
                                        {item.parentName ? (
                                          <>
                                            <span className="text-slate-400 dark:text-slate-500">
                                              {item.parentName} ›{' '}
                                            </span>
                                            <span className="font-medium">{item.row.name}</span>
                                          </>
                                        ) : (
                                          <span className="font-medium">{item.row.name}</span>
                                        )}
                                      </span>
                                    </div>

                                    {/* Horizontal Bar Track */}
                                    <div className="flex-1 min-w-0 relative h-3.5 flex items-center">
                                      {/* Vertical dashed gridlines */}
                                      <div className="pointer-events-none absolute inset-0">
                                        {xTicks.map((ratio) => {
                                          const isQuarter = ratio === 0.25 || ratio === 0.75;
                                          return (
                                            <div
                                              key={ratio}
                                              style={
                                                ratio === 1
                                                  ? { right: 0 }
                                                  : { left: `${ratio * 100}%` }
                                              }
                                              className={`absolute inset-y-[-1px] border-l ${
                                                ratio === 0
                                                  ? 'border-slate-300 dark:border-slate-700'
                                                  : 'border-dashed border-slate-200/80 dark:border-slate-800'
                                              } ${isQuarter ? 'hidden sm:block' : ''}`}
                                            />
                                          );
                                        })}
                                      </div>

                                      {/* Unstacked Horizontal Bar */}
                                      <div
                                        style={{
                                          width: `${Math.max(widthPct, 0.75)}%`,
                                          backgroundColor: item.color,
                                        }}
                                        className={`relative z-10 h-2.5 sm:h-3 rounded-r-sm transition-all duration-150 ${
                                          isActive ? 'brightness-110' : ''
                                        }`}
                                      />
                                    </div>

                                    {/* Right Value Label */}
                                    <div className="w-[58px] sm:w-[84px] shrink-0 text-right font-mono tabular-nums text-[10px] sm:text-[11px] font-medium text-slate-800 dark:text-slate-200">
                                      {fmt(value)}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400 dark:text-slate-600 pl-2">
                              No activity for selected categories
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
