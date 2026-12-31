import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Filter,
  Layers,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import type { Category, DrillDownContext, Transaction } from "../types/finance";
import { compareCategoryNames } from "../utils/categories";
import {
  type CategoryComparisonRow,
  type ComparisonAmountMode,
  computeCategoryMultiYearComparison,
} from "../utils/categoryComparison";
import { formatCurrency } from "../utils/defaults";
import { exportYoYComparisonPdf } from "../utils/reportPdfExport";
import {
  downloadCsvRows,
  serializeDelimitedRows,
} from "../utils/tabularExport";
import { CategoryFilterTree, getFilterCategoryIds } from "./CategoryFilterTree";
import { ComparisonChartSection } from "./ComparisonChartSection";
import { ComparisonTableRow, ComparisonTotalsRow } from "./ComparisonTableRow";
import { NumericInput } from "./NumericInput";
import { ReportActionsBar } from "./ReportActionsBar";

interface CategoryAveragesComparisonViewProps {
  transactionsByYear: Map<number, Transaction[]>;
  availableYears: number[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
  categories: Category[];
  currency: string;
  onDrillDown: (context: DrillDownContext) => void;
  onOpenImport: () => void;
  onGoToUncategorized: () => void;
  initialPriorYear?: number;
  initialAmountMode?: ComparisonAmountMode;
  onComparisonSettingsChange?: (settings: {
    priorYear?: number;
    amountMode?: ComparisonAmountMode;
  }) => void;
}

const EXPENSE_CHART_THRESHOLD_STORAGE_KEY =
  "meridian_yoy_expense_chart_threshold";
const INCOME_CHART_THRESHOLD_STORAGE_KEY =
  "meridian_yoy_income_chart_threshold";
const EXPENSE_CHART_PCT_THRESHOLD_STORAGE_KEY =
  "meridian_yoy_expense_chart_pct_threshold";
const INCOME_CHART_PCT_THRESHOLD_STORAGE_KEY =
  "meridian_yoy_income_chart_pct_threshold";
const DEFAULT_CHANGE_THRESHOLD = 0;

function readInitialThreshold(storageKey: string): number {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.round(parsed);
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_CHANGE_THRESHOLD;
}

function getCurrencySymbol(currency: string): string {
  try {
    const part = new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
    })
      .formatToParts(0)
      .find((p) => p.type === "currency");
    return part?.value || "$";
  } catch {
    return "$";
  }
}

type ComparisonSortBy = "spend" | "diff_asc" | "diff_desc" | "name";
type ComparisonFlowFilter = "expense" | "income" | "all";

function filterRowsBySearch(
  allRows: CategoryComparisonRow[],
  filtered: CategoryComparisonRow[],
  searchQuery: string,
): CategoryComparisonRow[] {
  const q = searchQuery.toLowerCase().trim();
  if (!q) return filtered;
  const matchingIds = new Set<string>();
  for (const r of allRows) {
    if (r.name.toLowerCase().includes(q)) {
      matchingIds.add(r.id);
      if (r.parentId) matchingIds.add(r.parentId);
    }
  }
  return filtered.filter((r) => matchingIds.has(r.id));
}

function rowPassesThresholds(
  r: CategoryComparisonRow,
  tableMinDiff: number,
  tableMinPct: number,
): boolean {
  const passesDiff =
    tableMinDiff <= 0 ||
    (r.diffVsPrevYear !== null && Math.abs(r.diffVsPrevYear) >= tableMinDiff);
  const passesPct =
    tableMinPct <= 0 ||
    (r.percentChangeVsPrevYear !== null
      ? Math.abs(r.percentChangeVsPrevYear) >= tableMinPct
      : r.diffVsPrevYear !== null && r.diffVsPrevYear > 0);
  return passesDiff && passesPct;
}

function filterRowsByThresholds(
  filtered: CategoryComparisonRow[],
  immediatePrior: number | null,
  tableMinDiff: number,
  tableMinPct: number,
): CategoryComparisonRow[] {
  if (immediatePrior === null || (tableMinDiff <= 0 && tableMinPct <= 0)) {
    return filtered;
  }
  const matchingIds = new Set<string>();
  for (const r of filtered) {
    if (rowPassesThresholds(r, tableMinDiff, tableMinPct)) {
      matchingIds.add(r.id);
      if (r.parentId) matchingIds.add(r.parentId);
    }
  }
  return filtered.filter((r) => matchingIds.has(r.id));
}

function sortComparisonRowsHierarchy(
  filtered: CategoryComparisonRow[],
  sortBy: ComparisonSortBy,
  collapsedParents: Set<string>,
): CategoryComparisonRow[] {
  if (sortBy === "name") return filtered;

  const comparator = (a: CategoryComparisonRow, b: CategoryComparisonRow) => {
    if (sortBy === "spend") return b.focusYearAvg - a.focusYearAvg;
    if (sortBy === "diff_desc")
      return (b.diffVsPrevYear ?? 0) - (a.diffVsPrevYear ?? 0);
    return (a.diffVsPrevYear ?? 0) - (b.diffVsPrevYear ?? 0);
  };

  const topLevel = filtered.filter((r) => !r.isChild).sort(comparator);
  const reordered: CategoryComparisonRow[] = [];
  for (const parent of topLevel) {
    reordered.push(parent);
    if (parent.isParent && !collapsedParents.has(parent.id)) {
      const children = filtered
        .filter((r) => r.parentId === parent.id)
        .sort(comparator);
      for (const c of children) reordered.push(c);
    }
  }
  return reordered;
}

function filterAndSortComparisonRows(
  rows: CategoryComparisonRow[],
  options: {
    showInactive: boolean;
    searchQuery: string;
    collapsedParents: Set<string>;
    sortBy: ComparisonSortBy;
    immediatePrior: number | null;
    tableMinDiff: number;
    tableMinPct: number;
  },
): CategoryComparisonRow[] {
  let filtered = options.showInactive
    ? rows
    : rows.filter((r) => r.hasActivityAnyYear);
  filtered = filterRowsBySearch(rows, filtered, options.searchQuery);
  filtered = filterRowsByThresholds(
    filtered,
    options.immediatePrior,
    options.tableMinDiff,
    options.tableMinPct,
  );
  filtered = filtered.filter(
    (r) =>
      !(r.isChild && r.parentId && options.collapsedParents.has(r.parentId)),
  );
  return sortComparisonRowsHierarchy(
    filtered,
    options.sortBy,
    options.collapsedParents,
  );
}

function parsePositiveThreshold(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function rowPassesChartThresholds(
  r: CategoryComparisonRow,
  immediatePrior: number | null,
  dollarThreshold: number,
  pctThreshold: number,
): boolean {
  if (immediatePrior === null) return true;
  if (
    dollarThreshold > 0 &&
    (r.diffVsPrevYear === null || Math.abs(r.diffVsPrevYear) <= dollarThreshold)
  ) {
    return false;
  }
  if (pctThreshold > 0) {
    const passesPct =
      r.percentChangeVsPrevYear !== null
        ? Math.abs(r.percentChangeVsPrevYear) > pctThreshold
        : r.diffVsPrevYear !== null && r.diffVsPrevYear > 0;
    if (!passesPct) return false;
  }
  return true;
}

function computeMaxComparisonChartBar(
  rows: CategoryComparisonRow[],
  activeComparedYears: number[],
  isAnnual: boolean,
): number {
  let max = 100;
  for (const cat of rows) {
    for (const y of activeComparedYears) {
      const stat = cat.byYear.get(y);
      const val = isAnnual ? (stat?.total ?? 0) : (stat?.monthlyAvg ?? 0);
      if (val > max) max = val;
    }
  }
  return max;
}

function ComparisonControlsFilterPanel({
  focusYear,
  flowFilter,
  isAnnual,
  calcBasis,
  searchQuery,
  availableYears,
  priorAvailableYears,
  selectedPriorYears,
  activeMonthsFocusYear,
  totalInactiveCount,
  showInactive,
  sortBy,
  categories,
  selectedCategoryIds,
  onSelectFocusYear,
  onSelectPriorYear,
  onSetCalcBasis,
  onSetSearchQuery,
  onSetFlowFilter,
  onToggleShowInactive,
  onSetSortBy,
  onExpandAll,
  onCollapseAll,
  onChangeCategoryIds,
}: {
  focusYear: number;
  flowFilter: ComparisonFlowFilter;
  isAnnual: boolean;
  calcBasis: "active" | "calendar";
  searchQuery: string;
  availableYears: number[];
  priorAvailableYears: number[];
  selectedPriorYears: number[];
  activeMonthsFocusYear: number;
  totalInactiveCount: number;
  showInactive: boolean;
  sortBy: ComparisonSortBy;
  categories: Category[];
  selectedCategoryIds: Set<string>;
  onSelectFocusYear: (year: number) => void;
  onSelectPriorYear: (year: number) => void;
  onSetCalcBasis: (basis: "active" | "calendar") => void;
  onSetSearchQuery: (q: string) => void;
  onSetFlowFilter: (flow: ComparisonFlowFilter) => void;
  onToggleShowInactive: () => void;
  onSetSortBy: (sort: ComparisonSortBy) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onChangeCategoryIds: (ids: Set<string>) => void;
}) {
  return (
    <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-3 bg-white dark:bg-[#161D22]">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label
              htmlFor="comparison-focus-year"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5"
            >
              Focus Year
            </label>
            <select
              id="comparison-focus-year"
              aria-label="Select comparison focus year"
              value={focusYear}
              onChange={(e) => onSelectFocusYear(Number(e.target.value))}
              className="min-h-[36px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 cursor-pointer"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          {priorAvailableYears.length > 0 && (
            <div>
              <label
                htmlFor="comparison-prior-year"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5"
              >
                Compare with Year
              </label>
              <select
                id="comparison-prior-year"
                aria-label="Select year to compare"
                value={selectedPriorYears[0] ?? ""}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) onSelectPriorYear(val);
                }}
                className="min-h-[36px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {priorAvailableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="comparison-calc-basis"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5"
            >
              Monthly Calculation
            </label>
            <select
              id="comparison-calc-basis"
              value={calcBasis}
              disabled={isAnnual}
              title={isAnnual ? "Applies to Monthly Avg mode" : undefined}
              onChange={(e) =>
                onSetCalcBasis(e.target.value as "active" | "calendar")
              }
              className={`min-h-[36px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 ${
                isAnnual ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              <option value="active">
                Active Months ({focusYear}: {activeMonthsFocusYear} mo)
              </option>
              <option value="calendar">Full Calendar Year (12 mo)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[150px] sm:min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search category…"
              value={searchQuery}
              onChange={(e) => onSetSearchQuery(e.target.value)}
              className="w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
            {(
              [
                { id: "expense", label: "Expenses" },
                { id: "income", label: "Income" },
                { id: "all", label: "All" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onSetFlowFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  flowFilter === f.id
                    ? "bg-white dark:bg-[#1E272E] text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleShowInactive}
            className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-xl border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              showInactive
                ? "bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                : "bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            {showInactive ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>
              {showInactive
                ? "Showing Inactive"
                : `Hide Inactive (${totalInactiveCount})`}
            </span>
          </button>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="w-3.5 h-3.5" />
          <span>Sort by:</span>
          {(
            [
              {
                id: "spend",
                label: isAnnual
                  ? "Highest Annual Spend"
                  : "Highest Monthly Spend",
              },
              { id: "diff_desc", label: "Highest Increase" },
              { id: "diff_asc", label: "Highest Savings" },
              { id: "name", label: "Category Order" },
            ] as const
          ).map((option, idx) => (
            <span key={option.id} className="inline-flex items-center gap-1.5">
              {idx > 0 && <span>·</span>}
              <button
                type="button"
                onClick={() => onSetSortBy(option.id)}
                className={`font-medium hover:underline ${
                  sortBy === option.id
                    ? "text-blue-600 dark:text-blue-400 font-semibold"
                    : ""
                }`}
              >
                {option.label}
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExpandAll}
            className="text-slate-600 dark:text-slate-400 hover:underline inline-flex items-center gap-1"
          >
            <Layers className="w-3 h-3" />
            Expand All
          </button>
          <span>·</span>
          <button
            type="button"
            onClick={onCollapseAll}
            className="text-slate-600 dark:text-slate-400 hover:underline"
          >
            Collapse All
          </button>
        </div>
      </div>

      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
        <CategoryFilterTree
          categories={categories}
          selectedCategoryIds={selectedCategoryIds}
          onChangeCategoryIds={onChangeCategoryIds}
          includeExcluded={false}
          includeUncategorized={true}
        />
      </div>
    </div>
  );
}

function ComparisonControlsBar({
  filtersExpanded,
  onToggleExpanded,
  focusYear,
  validPriorsList,
  flowFilter,
  isAnnual,
  calcBasis,
  isAllCategoriesSelected,
  selectedFilterCategoryCount,
  totalFilterCategoryCount,
  searchQuery,
  txCount,
  availableYears,
  priorAvailableYears,
  selectedPriorYears,
  activeMonthsFocusYear,
  totalInactiveCount,
  showInactive,
  sortBy,
  categories,
  selectedCategoryIds,
  onSetAmountMode,
  onResetFilters,
  onSelectFocusYear,
  onSelectPriorYear,
  onSetCalcBasis,
  onSetSearchQuery,
  onSetFlowFilter,
  onToggleShowInactive,
  onSetSortBy,
  onExpandAll,
  onCollapseAll,
  onChangeCategoryIds,
}: {
  filtersExpanded: boolean;
  onToggleExpanded: () => void;
  focusYear: number;
  validPriorsList: number[];
  flowFilter: ComparisonFlowFilter;
  isAnnual: boolean;
  calcBasis: "active" | "calendar";
  isAllCategoriesSelected: boolean;
  selectedFilterCategoryCount: number;
  totalFilterCategoryCount: number;
  searchQuery: string;
  txCount: number;
  availableYears: number[];
  priorAvailableYears: number[];
  selectedPriorYears: number[];
  activeMonthsFocusYear: number;
  totalInactiveCount: number;
  showInactive: boolean;
  sortBy: ComparisonSortBy;
  categories: Category[];
  selectedCategoryIds: Set<string>;
  onSetAmountMode: (mode: ComparisonAmountMode) => void;
  onResetFilters: () => void;
  onSelectFocusYear: (year: number) => void;
  onSelectPriorYear: (year: number) => void;
  onSetCalcBasis: (basis: "active" | "calendar") => void;
  onSetSearchQuery: (q: string) => void;
  onSetFlowFilter: (flow: ComparisonFlowFilter) => void;
  onToggleShowInactive: () => void;
  onSetSortBy: (sort: ComparisonSortBy) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onChangeCategoryIds: (ids: Set<string>) => void;
}) {
  const flowLabel =
    flowFilter === "expense"
      ? "Expenses"
      : flowFilter === "income"
        ? "Income"
        : "All";
  const modeSummary = isAnnual
    ? "Total Annual"
    : calcBasis === "active"
      ? "Monthly Avg (Active mo)"
      : "Monthly Avg (12 mo)";

  return (
    <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={filtersExpanded}
          className="inline-flex items-center gap-2 text-left group cursor-pointer"
        >
          <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Filters &amp; Comparison Options
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {focusYear}
            {validPriorsList.length > 0
              ? ` vs ${validPriorsList.join(", ")}`
              : ""}
            {" · "}
            {flowLabel}
            {" · "}
            {modeSummary}
            {!isAllCategoriesSelected
              ? ` · ${selectedFilterCategoryCount}/${totalFilterCategoryCount} categories`
              : ""}
          </span>
          <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
            {filtersExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <fieldset
            aria-label="Comparison amount mode"
            className="inline-flex items-center p-0.5 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg font-sans shrink-0 m-0"
          >
            <button
              type="button"
              onClick={() => onSetAmountMode("monthly")}
              aria-pressed={!isAnnual}
              className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                !isAnnual
                  ? "bg-blue-600 text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Monthly Avg
            </button>
            <button
              type="button"
              onClick={() => onSetAmountMode("annual")}
              aria-pressed={isAnnual}
              className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                isAnnual
                  ? "bg-blue-600 text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Total Annual
            </button>
          </fieldset>

          {(!isAllCategoriesSelected || searchQuery.trim() !== "") && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2 py-1 rounded-lg text-[11px] font-sans font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          <span className="hidden sm:inline">
            {txCount.toLocaleString()} transaction{txCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {filtersExpanded && (
        <ComparisonControlsFilterPanel
          focusYear={focusYear}
          flowFilter={flowFilter}
          isAnnual={isAnnual}
          calcBasis={calcBasis}
          searchQuery={searchQuery}
          availableYears={availableYears}
          priorAvailableYears={priorAvailableYears}
          selectedPriorYears={selectedPriorYears}
          activeMonthsFocusYear={activeMonthsFocusYear}
          totalInactiveCount={totalInactiveCount}
          showInactive={showInactive}
          sortBy={sortBy}
          categories={categories}
          selectedCategoryIds={selectedCategoryIds}
          onSelectFocusYear={onSelectFocusYear}
          onSelectPriorYear={onSelectPriorYear}
          onSetCalcBasis={onSetCalcBasis}
          onSetSearchQuery={onSetSearchQuery}
          onSetFlowFilter={onSetFlowFilter}
          onToggleShowInactive={onToggleShowInactive}
          onSetSortBy={onSetSortBy}
          onExpandAll={onExpandAll}
          onCollapseAll={onCollapseAll}
          onChangeCategoryIds={onChangeCategoryIds}
        />
      )}
    </div>
  );
}

function ComparisonFlowKpiCard({
  title,
  value,
  valueClassName,
  suffix,
  hasPrior,
  diff,
  pct,
  diffIsPositiveGood,
  immediatePrior,
  activeMonthsCount,
  fmt,
  onClick,
}: {
  title: string;
  value: number;
  valueClassName: string;
  suffix: string;
  hasPrior: boolean;
  diff: number | null;
  pct: number | null;
  diffIsPositiveGood: boolean;
  immediatePrior: number | null;
  activeMonthsCount: number;
  fmt: (val: number, showPlus?: boolean) => string;
  onClick: () => void;
}) {
  const isFavorable =
    diff !== null && (diffIsPositiveGood ? diff >= 0 : diff <= 0);
  const diffColorClass = isFavorable
    ? "text-emerald-700 dark:text-emerald-400 font-semibold"
    : "text-rose-600 dark:text-rose-400 font-semibold";
  const pctLabel =
    pct !== null ? `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%` : "";

  return (
    <button
      type="button"
      onClick={onClick}
      className="min-w-0 text-left bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 hover:border-blue-500/50 transition-colors"
    >
      <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
        {title}
      </p>
      <p
        className={`mt-0.5 font-mono tabular-nums text-[13px] sm:text-xl font-bold truncate ${valueClassName}`}
      >
        {fmt(value)}
        {suffix}
      </p>
      <p className="mt-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums truncate flex items-center gap-1">
        {hasPrior && diff !== null ? (
          <>
            <span className={diffColorClass}>
              {fmt(diff, true)}
              {suffix}
            </span>
            <span className="text-slate-400 text-[10px]">
              ({pctLabel} vs {immediatePrior})
            </span>
          </>
        ) : (
          <span className="text-slate-400">
            {activeMonthsCount} active months
          </span>
        )}
      </p>
    </button>
  );
}

function ComparisonKpiStrip({
  isAnnual,
  focusYear,
  immediatePrior,
  summary,
  fmt,
  onDrillFlowYear,
}: {
  isAnnual: boolean;
  focusYear: number;
  immediatePrior: number | null;
  summary: ReturnType<typeof computeCategoryMultiYearComparison>;
  fmt: (val: number, showPlus?: boolean) => string;
  onDrillFlowYear: (
    flow: "income" | "expense" | "all",
    year: number,
    label: string,
  ) => void;
}) {
  const activeMonthsCount = summary.activeMonthsByYear.get(focusYear) ?? 1;
  const suffix = isAnnual ? "" : "/mo";

  return (
    <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
      <ComparisonFlowKpiCard
        title={
          isAnnual
            ? `Total Expenses (${focusYear})`
            : `Monthly Expenses (${focusYear})`
        }
        value={summary.focusExpenseMonthlyAvg}
        valueClassName="text-slate-900 dark:text-slate-100"
        suffix={suffix}
        hasPrior={summary.prevExpenseMonthlyAvg !== null}
        diff={summary.expenseMonthlyDiff}
        pct={summary.expenseMonthlyPercent}
        diffIsPositiveGood={false}
        immediatePrior={immediatePrior}
        activeMonthsCount={activeMonthsCount}
        fmt={fmt}
        onClick={() =>
          onDrillFlowYear("expense", focusYear, `${focusYear} Total Expenses`)
        }
      />

      <ComparisonFlowKpiCard
        title={
          isAnnual
            ? `Total Income (${focusYear})`
            : `Monthly Income (${focusYear})`
        }
        value={summary.focusIncomeMonthlyAvg}
        valueClassName="text-emerald-700 dark:text-emerald-400"
        suffix={suffix}
        hasPrior={summary.prevIncomeMonthlyAvg !== null}
        diff={summary.incomeMonthlyDiff}
        pct={summary.incomeMonthlyPercent}
        diffIsPositiveGood={true}
        immediatePrior={immediatePrior}
        activeMonthsCount={activeMonthsCount}
        fmt={fmt}
        onClick={() =>
          onDrillFlowYear("income", focusYear, `${focusYear} Total Income`)
        }
      />

      <div className="min-w-0 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5">
        <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {isAnnual ? "Net Annual Cashflow" : "Net Monthly Cashflow"}
        </p>
        <p
          className={`mt-0.5 font-mono tabular-nums text-[13px] sm:text-xl font-bold truncate ${
            summary.focusNetMonthlyAvg >= 0
              ? "text-blue-600 dark:text-blue-400"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          {fmt(summary.focusNetMonthlyAvg, true)}
          {suffix}
        </p>
        <p className="mt-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums truncate">
          {summary.prevNetMonthlyAvg !== null &&
          summary.netMonthlyDiff !== null ? (
            <span
              className={
                summary.netMonthlyDiff >= 0
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }
            >
              {fmt(summary.netMonthlyDiff, true)}
              {suffix} vs {immediatePrior}
            </span>
          ) : (
            <span className="text-slate-400">
              {isAnnual ? "Net annual savings" : "Net monthly savings"}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

function ComparisonNetSummaryRow({
  isAnnual,
  validPriorsList,
  showPriorMultiYearAvg,
  immediatePrior,
  summary,
  fmt,
}: {
  isAnnual: boolean;
  validPriorsList: number[];
  showPriorMultiYearAvg: boolean;
  immediatePrior: number | null;
  summary: ReturnType<typeof computeCategoryMultiYearComparison>;
  fmt: (val: number, showPlus?: boolean) => string;
}) {
  const netMap = isAnnual
    ? summary.totalNetByYear
    : summary.monthlyAvgNetByYear;
  const priorAvg =
    validPriorsList.reduce((s, yr) => s + (netMap.get(yr) ?? 0), 0) /
    Math.max(1, validPriorsList.length);

  return (
    <tr className="bg-blue-50/50 dark:bg-blue-950/30 font-bold border-t-2 border-blue-300 dark:border-blue-800 text-xs">
      <td className="py-2.5 px-3 font-sans text-blue-950 dark:text-blue-100">
        {isAnnual ? "Net Annual Cashflow" : "Net Monthly Cashflow"}
      </td>
      {validPriorsList.map((yr) => {
        const net = netMap.get(yr) ?? 0;
        return (
          <td
            key={yr}
            className={`py-2.5 px-3 text-right font-bold ${
              net >= 0
                ? "text-slate-800 dark:text-slate-200"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {fmt(net, true)}
          </td>
        );
      })}
      {showPriorMultiYearAvg && (
        <td className="py-2.5 px-3 text-right text-slate-500">
          {fmt(priorAvg, true)}
        </td>
      )}
      <td
        className={`py-2.5 px-3 text-right font-bold bg-blue-50/70 dark:bg-blue-950/40 ${
          summary.focusNetMonthlyAvg >= 0
            ? "text-blue-600 dark:text-blue-400"
            : "text-rose-600 dark:text-rose-400"
        }`}
      >
        {fmt(summary.focusNetMonthlyAvg, true)}
      </td>
      {immediatePrior !== null && (
        <>
          <td
            className={`py-2.5 px-3 text-right whitespace-nowrap ${
              (summary.netMonthlyDiff ?? 0) >= 0
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {summary.netMonthlyDiff !== null
              ? fmt(summary.netMonthlyDiff, true)
              : "—"}
          </td>
          <td className="py-2.5 px-3" />
        </>
      )}
    </tr>
  );
}

export function CategoryAveragesComparisonView({
  transactionsByYear,
  availableYears,
  selectedYear,
  onSelectYear,
  categories,
  currency,
  onDrillDown,
  onGoToUncategorized,
  initialPriorYear,
  initialAmountMode,
  onComparisonSettingsChange,
}: CategoryAveragesComparisonViewProps) {
  const focusYear = selectedYear;

  const priorAvailableYears = useMemo(
    () => availableYears.filter((y) => y < focusYear).sort((a, b) => b - a),
    [availableYears, focusYear],
  );

  const [selectedPriorYears, setSelectedPriorYears] = useState<number[]>(() => {
    if (initialPriorYear && priorAvailableYears.includes(initialPriorYear)) {
      return [initialPriorYear];
    }
    return priorAvailableYears.slice(0, 1);
  });
  const prevFocusYearRef = useRef<number>(focusYear);

  useEffect(() => {
    const focusChanged = prevFocusYearRef.current !== focusYear;
    prevFocusYearRef.current = focusYear;

    if (focusChanged) {
      if (initialPriorYear && priorAvailableYears.includes(initialPriorYear)) {
        setSelectedPriorYears([initialPriorYear]);
      } else {
        setSelectedPriorYears(priorAvailableYears.slice(0, 1));
      }
      return;
    }

    setSelectedPriorYears((prev) => {
      const valid = prev.filter((y) => priorAvailableYears.includes(y));
      const next =
        valid.length === 0 && priorAvailableYears.length > 0
          ? priorAvailableYears.slice(0, 1)
          : valid.slice(0, 1);
      if (next.length === prev.length && next.every((y, i) => y === prev[i])) {
        return prev;
      }
      return next;
    });
  }, [focusYear, priorAvailableYears, initialPriorYear]);

  // Synchronize external changes from Back/Forward buttons
  useEffect(() => {
    if (initialPriorYear && priorAvailableYears.includes(initialPriorYear)) {
      setSelectedPriorYears((prev) =>
        prev[0] === initialPriorYear ? prev : [initialPriorYear],
      );
    }
  }, [initialPriorYear, priorAvailableYears]);

  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [flowFilter, setFlowFilter] = useState<"expense" | "income" | "all">(
    "all",
  );
  const [showInactive, setShowInactive] = useState(false);
  const [amountMode, setAmountMode] = useState<ComparisonAmountMode>(
    () => initialAmountMode ?? "monthly",
  );

  useEffect(() => {
    if (initialAmountMode) {
      setAmountMode((prev) =>
        prev === initialAmountMode ? prev : initialAmountMode,
      );
    }
  }, [initialAmountMode]);

  const lastEmittedCompRef = useRef<string>("");
  // Notify parent of comparison settings changes for URL synchronization
  useEffect(() => {
    const priorYear = selectedPriorYears[0];
    const key = `${priorYear ?? ""}|${amountMode}`;
    if (lastEmittedCompRef.current === key) return;
    lastEmittedCompRef.current = key;
    onComparisonSettingsChange?.({
      priorYear,
      amountMode,
    });
  }, [selectedPriorYears, amountMode, onComparisonSettingsChange]);
  const [calcBasis, setCalcBasis] = useState<"active" | "calendar">("active");
  const isAnnual = amountMode === "annual";
  const unitSuffix = isAnnual ? "/yr" : "/mo";
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedParents, setCollapsedParents] = useState<Set<string>>(
    new Set(),
  );
  const [sortBy, setSortBy] = useState<
    "spend" | "diff_asc" | "diff_desc" | "name"
  >("spend");
  const [expenseChartThreshold, setExpenseChartThreshold] = useState<number>(
    () => readInitialThreshold(EXPENSE_CHART_THRESHOLD_STORAGE_KEY),
  );
  const [expenseChartThresholdInput, setExpenseChartThresholdInput] =
    useState<string>(() =>
      String(readInitialThreshold(EXPENSE_CHART_THRESHOLD_STORAGE_KEY)),
    );
  const [incomeChartThreshold, setIncomeChartThreshold] = useState<number>(() =>
    readInitialThreshold(INCOME_CHART_THRESHOLD_STORAGE_KEY),
  );
  const [incomeChartThresholdInput, setIncomeChartThresholdInput] =
    useState<string>(() =>
      String(readInitialThreshold(INCOME_CHART_THRESHOLD_STORAGE_KEY)),
    );
  const [expenseChartPctThreshold, setExpenseChartPctThreshold] =
    useState<number>(() =>
      readInitialThreshold(EXPENSE_CHART_PCT_THRESHOLD_STORAGE_KEY),
    );
  const [expenseChartPctThresholdInput, setExpenseChartPctThresholdInput] =
    useState<string>(() =>
      String(readInitialThreshold(EXPENSE_CHART_PCT_THRESHOLD_STORAGE_KEY)),
    );
  const [incomeChartPctThreshold, setIncomeChartPctThreshold] =
    useState<number>(() =>
      readInitialThreshold(INCOME_CHART_PCT_THRESHOLD_STORAGE_KEY),
    );
  const [incomeChartPctThresholdInput, setIncomeChartPctThresholdInput] =
    useState<string>(() =>
      String(readInitialThreshold(INCOME_CHART_PCT_THRESHOLD_STORAGE_KEY)),
    );
  const [tableDiffThresholdInput, setTableDiffThresholdInput] =
    useState<string>("");
  const [tablePctThresholdInput, setTablePctThresholdInput] =
    useState<string>("");
  const { copied: copiedTsv, copyText } = useCopyToClipboard();

  const currencySymbol = useMemo(() => getCurrencySymbol(currency), [currency]);

  const handleChartThresholdChange = (
    raw: string,
    setInput: (val: string) => void,
    setThreshold: (val: number) => void,
    storageKey: string,
  ) => {
    setInput(raw);
    const trimmed = raw.trim();
    if (trimmed === "") return;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      setThreshold(parsed);
      try {
        window.localStorage.setItem(storageKey, String(parsed));
      } catch {
        // Ignore storage access errors
      }
    }
  };

  const handleChartThresholdBlur = (
    input: string,
    current: number,
    setInput: (val: string) => void,
    setThreshold: (val: number) => void,
    storageKey: string,
  ) => {
    const trimmed = input.trim();
    const parsed = Number(trimmed);
    if (trimmed === "" || !Number.isFinite(parsed) || parsed < 0) {
      setInput(String(current));
    } else {
      setThreshold(parsed);
      setInput(String(parsed));
      try {
        window.localStorage.setItem(storageKey, String(parsed));
      } catch {
        // Ignore storage access errors
      }
    }
  };

  const tableMinDiff = useMemo(
    () => parsePositiveThreshold(tableDiffThresholdInput),
    [tableDiffThresholdInput],
  );

  const tableMinPct = useMemo(
    () => parsePositiveThreshold(tablePctThresholdInput),
    [tablePctThresholdInput],
  );

  const allFilterCategoryIds = useMemo(
    () =>
      getFilterCategoryIds(categories, {
        includeExcluded: false,
        includeUncategorized: true,
      }),
    [categories],
  );

  const [selectedCategoryIds, setSelectedCategoryIds] = useState<Set<string>>(
    () =>
      getFilterCategoryIds(categories, {
        includeExcluded: false,
        includeUncategorized: true,
      }),
  );

  useEffect(() => {
    setSelectedCategoryIds((prev) => {
      if (prev.size === 0 && categories.length > 0) {
        return getFilterCategoryIds(categories, {
          includeExcluded: false,
          includeUncategorized: true,
        });
      }
      return prev;
    });
  }, [categories]);

  const totalFilterCategoryCount = allFilterCategoryIds.size;
  const selectedFilterCategoryCount = useMemo(() => {
    let count = 0;
    for (const id of allFilterCategoryIds) {
      if (selectedCategoryIds.has(id)) count += 1;
    }
    return count;
  }, [allFilterCategoryIds, selectedCategoryIds]);

  const isAllCategoriesSelected =
    selectedFilterCategoryCount >= totalFilterCategoryCount;

  const activeComparedYears = useMemo(() => {
    const validPriors = selectedPriorYears.filter((y) => y < focusYear);
    return [focusYear, ...validPriors].sort((a, b) => b - a);
  }, [focusYear, selectedPriorYears]);

  const summary = useMemo(() => {
    return computeCategoryMultiYearComparison(
      transactionsByYear,
      categories,
      focusYear,
      activeComparedYears,
      {
        calculationBasis: calcBasis,
        amountMode,
        selectedCategoryIds: isAllCategoriesSelected
          ? undefined
          : selectedCategoryIds,
      },
    );
  }, [
    transactionsByYear,
    categories,
    focusYear,
    activeComparedYears,
    calcBasis,
    amountMode,
    isAllCategoriesSelected,
    selectedCategoryIds,
  ]);

  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  const selectPriorYear = (year: number) => {
    setSelectedPriorYears([year]);
  };

  const toggleParentCollapse = (id: string) => {
    setCollapsedParents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const collapseAll = () => {
    const allParentIds = new Set<string>();
    for (const r of [...summary.expenseRows, ...summary.incomeRows]) {
      if (r.isParent) allParentIds.add(r.id);
    }
    setCollapsedParents(allParentIds);
  };

  const expandAll = () => {
    setCollapsedParents(new Set());
  };

  const immediatePrior = summary.immediatePriorYear;

  const processRows = useCallback(
    (rows: CategoryComparisonRow[]) =>
      filterAndSortComparisonRows(rows, {
        showInactive,
        searchQuery,
        collapsedParents,
        sortBy,
        immediatePrior,
        tableMinDiff,
        tableMinPct,
      }),
    [
      showInactive,
      searchQuery,
      collapsedParents,
      sortBy,
      immediatePrior,
      tableMinDiff,
      tableMinPct,
    ],
  );

  const displayedExpenseRows = useMemo(
    () => processRows(summary.expenseRows),
    [summary.expenseRows, processRows],
  );

  const displayedIncomeRows = useMemo(
    () => processRows(summary.incomeRows),
    [summary.incomeRows, processRows],
  );

  const inactiveExpenseCount = useMemo(
    () => summary.expenseRows.filter((r) => !r.hasActivityAnyYear).length,
    [summary.expenseRows],
  );
  const inactiveIncomeCount = useMemo(
    () => summary.incomeRows.filter((r) => !r.hasActivityAnyYear).length,
    [summary.incomeRows],
  );
  const totalInactiveCount = inactiveExpenseCount + inactiveIncomeCount;

  const topExpenseCategoriesForChart = useMemo(
    () =>
      summary.expenseRows
        .filter(
          (r) =>
            !r.isChild &&
            (showInactive || r.hasActivityAnyYear) &&
            rowPassesChartThresholds(
              r,
              immediatePrior,
              expenseChartThreshold,
              expenseChartPctThreshold,
            ),
        )
        .sort(
          (a, b) =>
            b.focusYearAvg - a.focusYearAvg ||
            compareCategoryNames(a.name, b.name),
        ),
    [
      summary.expenseRows,
      showInactive,
      immediatePrior,
      expenseChartThreshold,
      expenseChartPctThreshold,
    ],
  );

  const topIncomeCategoriesForChart = useMemo(
    () =>
      summary.incomeRows
        .filter(
          (r) =>
            !r.isChild &&
            (showInactive || r.hasActivityAnyYear) &&
            rowPassesChartThresholds(
              r,
              immediatePrior,
              incomeChartThreshold,
              incomeChartPctThreshold,
            ),
        )
        .sort(
          (a, b) =>
            b.focusYearAvg - a.focusYearAvg ||
            compareCategoryNames(a.name, b.name),
        ),
    [
      summary.incomeRows,
      showInactive,
      immediatePrior,
      incomeChartThreshold,
      incomeChartPctThreshold,
    ],
  );

  const maxExpenseChartBar = useMemo(
    () =>
      computeMaxComparisonChartBar(
        topExpenseCategoriesForChart,
        activeComparedYears,
        isAnnual,
      ),
    [topExpenseCategoriesForChart, activeComparedYears, isAnnual],
  );

  const maxIncomeChartBar = useMemo(
    () =>
      computeMaxComparisonChartBar(
        topIncomeCategoriesForChart,
        activeComparedYears,
        isAnnual,
      ),
    [topIncomeCategoriesForChart, activeComparedYears, isAnnual],
  );

  const openCellDrillDown = (row: CategoryComparisonRow, year: number) => {
    const stat = row.byYear.get(year);
    const subtitle = isAnnual
      ? `${year} full year · ${stat?.txCount ?? 0} tx`
      : `${year} (${stat?.activeMonths ?? 1} active mo) · ${stat?.txCount ?? 0} tx`;
    onDrillDown({
      title: row.name,
      subtitle,
      year,
      month: null,
      categoryId: row.isUncategorized ? "uncategorized" : row.id,
      includeChildren: row.isParent,
      flowType: row.isUncategorized ? row.flow : "all",
    });
  };

  const openFlowYearDrillDown = (
    flow: "income" | "expense" | "all",
    year: number,
    label: string,
  ) => {
    onDrillDown({
      title: label,
      subtitle: `${year} full year`,
      year,
      month: null,
      categoryId: null,
      flowType: flow,
    });
  };

  const validPriorsList = useMemo(
    () => activeComparedYears.filter((y) => y !== focusYear),
    [activeComparedYears, focusYear],
  );
  const showPriorMultiYearAvg = activeComparedYears.length > 2;
  const totalTableColumns =
    2 +
    validPriorsList.length +
    (showPriorMultiYearAvg ? 1 : 0) +
    (immediatePrior !== null ? 2 : 0);

  const maxAbsTableDiff = useMemo(() => {
    let max = 0;
    const scan = (rows: CategoryComparisonRow[]) => {
      for (let i = 0; i < rows.length; i += 1) {
        const d = rows[i].diffVsPrevYear;
        if (d !== null) {
          const abs = Math.abs(d);
          if (abs > max) max = abs;
        }
      }
    };
    if (flowFilter === "expense" || flowFilter === "all")
      scan(displayedExpenseRows);
    if (flowFilter === "income" || flowFilter === "all")
      scan(displayedIncomeRows);
    return max;
  }, [flowFilter, displayedExpenseRows, displayedIncomeRows]);

  const focusYearTransactions = useMemo(
    () => transactionsByYear.get(focusYear) ?? [],
    [transactionsByYear, focusYear],
  );

  const focusYearUncategorizedCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < focusYearTransactions.length; i += 1) {
      if (!focusYearTransactions[i].categoryId) count += 1;
    }
    return count;
  }, [focusYearTransactions]);

  const buildComparisonExportRows = (): Array<Array<string | number>> => {
    const colSuffix = isAnnual ? "Total" : "Avg/Mo";
    const rows: Array<Array<string | number>> = [
      [
        "Section",
        "Category",
        ...activeComparedYears.map((y) => `${y} ${colSuffix}`),
        immediatePrior ? `Diff vs ${immediatePrior}` : "Diff vs Prior",
        immediatePrior ? `% vs ${immediatePrior}` : "% vs Prior",
      ],
    ];

    const pushRow = (section: string, r: CategoryComparisonRow) => {
      const label = r.isChild ? `  ${r.name}` : r.name;
      const yearVals = activeComparedYears.map((y) => {
        const stat = r.byYear.get(y);
        return (
          isAnnual ? (stat?.total ?? 0) : (stat?.monthlyAvg ?? 0)
        ).toFixed(2);
      });
      const diff = r.diffVsPrevYear !== null ? r.diffVsPrevYear.toFixed(2) : "";
      const pct =
        r.percentChangeVsPrevYear !== null
          ? `${r.percentChangeVsPrevYear.toFixed(1)}%`
          : "";
      rows.push([section, label, ...yearVals, diff, pct]);
    };

    if (flowFilter !== "income") {
      for (const r of displayedExpenseRows) pushRow("Expense", r);
    }
    if (flowFilter !== "expense") {
      for (const r of displayedIncomeRows) pushRow("Income", r);
    }
    return rows;
  };

  const handleCopyTsv = () => {
    void copyText(serializeDelimitedRows(buildComparisonExportRows(), "\t"));
  };

  const handleDownloadCsv = () => {
    downloadCsvRows(
      buildComparisonExportRows(),
      `yoy-comparison-${focusYear}.csv`,
    );
  };

  const handleExportPdf = () => {
    exportYoYComparisonPdf({
      focusYear,
      currency,
      summary,
      activeComparedYears,
      immediatePrior,
      flowFilter,
      calcBasis,
      amountMode,
      displayedExpenseRows,
      displayedIncomeRows,
      selectedCategoryCount: selectedFilterCategoryCount,
      totalCategoryCount: totalFilterCategoryCount,
      searchQuery,
      showInactive,
    });
  };

  return (
    <div className="space-y-3.5">
      <ReportActionsBar
        year={focusYear}
        availableYears={availableYears}
        hideScopeSelector
        yearAriaLabel="Select comparison focus year"
        transactionCount={focusYearTransactions.length}
        uncategorizedCount={focusYearUncategorizedCount}
        onGoToUncategorized={onGoToUncategorized}
        summary={
          validPriorsList.length > 0 ? (
            <span>
              {focusYear} vs {validPriorsList.join(", ")}
            </span>
          ) : (
            <span>{focusYear} · No prior year selected</span>
          )
        }
        copiedTsv={copiedTsv}
        onCopyTsv={handleCopyTsv}
        onExportCsv={handleDownloadCsv}
        onExportPdf={handleExportPdf}
      />

      <ComparisonControlsBar
        filtersExpanded={filtersExpanded}
        onToggleExpanded={() => setFiltersExpanded((v) => !v)}
        focusYear={focusYear}
        validPriorsList={validPriorsList}
        flowFilter={flowFilter}
        isAnnual={isAnnual}
        calcBasis={calcBasis}
        isAllCategoriesSelected={isAllCategoriesSelected}
        selectedFilterCategoryCount={selectedFilterCategoryCount}
        totalFilterCategoryCount={totalFilterCategoryCount}
        searchQuery={searchQuery}
        txCount={focusYearTransactions.length}
        availableYears={availableYears}
        priorAvailableYears={priorAvailableYears}
        selectedPriorYears={selectedPriorYears}
        activeMonthsFocusYear={summary.activeMonthsByYear.get(focusYear) ?? 1}
        totalInactiveCount={totalInactiveCount}
        showInactive={showInactive}
        sortBy={sortBy}
        categories={categories}
        selectedCategoryIds={selectedCategoryIds}
        onSetAmountMode={setAmountMode}
        onResetFilters={() => {
          setSelectedCategoryIds(new Set(allFilterCategoryIds));
          setSearchQuery("");
        }}
        onSelectFocusYear={onSelectYear}
        onSelectPriorYear={selectPriorYear}
        onSetCalcBasis={setCalcBasis}
        onSetSearchQuery={setSearchQuery}
        onSetFlowFilter={setFlowFilter}
        onToggleShowInactive={() => setShowInactive((v) => !v)}
        onSetSortBy={setSortBy}
        onExpandAll={expandAll}
        onCollapseAll={collapseAll}
        onChangeCategoryIds={setSelectedCategoryIds}
      />

      <ComparisonKpiStrip
        isAnnual={isAnnual}
        focusYear={focusYear}
        immediatePrior={immediatePrior}
        summary={summary}
        fmt={fmt}
        onDrillFlowYear={openFlowYearDrillDown}
      />

      {(flowFilter === "expense" || flowFilter === "all") && (
        <ComparisonChartSection
          flowFilter="expense"
          focusYear={focusYear}
          immediatePrior={immediatePrior}
          topCategoriesForChart={topExpenseCategoriesForChart}
          maxChartBar={maxExpenseChartBar}
          currency={currency}
          amountMode={amountMode}
          threshold={expenseChartThreshold}
          thresholdInput={expenseChartThresholdInput}
          onThresholdInputChange={(val) =>
            handleChartThresholdChange(
              val,
              setExpenseChartThresholdInput,
              setExpenseChartThreshold,
              EXPENSE_CHART_THRESHOLD_STORAGE_KEY,
            )
          }
          onThresholdBlur={() =>
            handleChartThresholdBlur(
              expenseChartThresholdInput,
              expenseChartThreshold,
              setExpenseChartThresholdInput,
              setExpenseChartThreshold,
              EXPENSE_CHART_THRESHOLD_STORAGE_KEY,
            )
          }
          pctThreshold={expenseChartPctThreshold}
          pctThresholdInput={expenseChartPctThresholdInput}
          onPctThresholdInputChange={(val) =>
            handleChartThresholdChange(
              val,
              setExpenseChartPctThresholdInput,
              setExpenseChartPctThreshold,
              EXPENSE_CHART_PCT_THRESHOLD_STORAGE_KEY,
            )
          }
          onPctThresholdBlur={() =>
            handleChartThresholdBlur(
              expenseChartPctThresholdInput,
              expenseChartPctThreshold,
              setExpenseChartPctThresholdInput,
              setExpenseChartPctThreshold,
              EXPENSE_CHART_PCT_THRESHOLD_STORAGE_KEY,
            )
          }
          onShowAll={() => {
            handleChartThresholdChange(
              "0",
              setExpenseChartThresholdInput,
              setExpenseChartThreshold,
              EXPENSE_CHART_THRESHOLD_STORAGE_KEY,
            );
            handleChartThresholdChange(
              "0",
              setExpenseChartPctThresholdInput,
              setExpenseChartPctThreshold,
              EXPENSE_CHART_PCT_THRESHOLD_STORAGE_KEY,
            );
          }}
          onSelectCategory={openCellDrillDown}
        />
      )}

      {(flowFilter === "income" || flowFilter === "all") && (
        <ComparisonChartSection
          flowFilter="income"
          focusYear={focusYear}
          immediatePrior={immediatePrior}
          topCategoriesForChart={topIncomeCategoriesForChart}
          maxChartBar={maxIncomeChartBar}
          currency={currency}
          amountMode={amountMode}
          threshold={incomeChartThreshold}
          thresholdInput={incomeChartThresholdInput}
          onThresholdInputChange={(val) =>
            handleChartThresholdChange(
              val,
              setIncomeChartThresholdInput,
              setIncomeChartThreshold,
              INCOME_CHART_THRESHOLD_STORAGE_KEY,
            )
          }
          onThresholdBlur={() =>
            handleChartThresholdBlur(
              incomeChartThresholdInput,
              incomeChartThreshold,
              setIncomeChartThresholdInput,
              setIncomeChartThreshold,
              INCOME_CHART_THRESHOLD_STORAGE_KEY,
            )
          }
          pctThreshold={incomeChartPctThreshold}
          pctThresholdInput={incomeChartPctThresholdInput}
          onPctThresholdInputChange={(val) =>
            handleChartThresholdChange(
              val,
              setIncomeChartPctThresholdInput,
              setIncomeChartPctThreshold,
              INCOME_CHART_PCT_THRESHOLD_STORAGE_KEY,
            )
          }
          onPctThresholdBlur={() =>
            handleChartThresholdBlur(
              incomeChartPctThresholdInput,
              incomeChartPctThreshold,
              setIncomeChartPctThresholdInput,
              setIncomeChartPctThreshold,
              INCOME_CHART_PCT_THRESHOLD_STORAGE_KEY,
            )
          }
          onShowAll={() => {
            handleChartThresholdChange(
              "0",
              setIncomeChartThresholdInput,
              setIncomeChartThreshold,
              INCOME_CHART_THRESHOLD_STORAGE_KEY,
            );
            handleChartThresholdChange(
              "0",
              setIncomeChartPctThresholdInput,
              setIncomeChartPctThreshold,
              INCOME_CHART_PCT_THRESHOLD_STORAGE_KEY,
            );
          }}
          onSelectCategory={openCellDrillDown}
        />
      )}

      {/* Main Multi-Year Comparison Table */}
      <ComparisonTableCard
        isAnnual={isAnnual}
        immediatePrior={immediatePrior}
        currencySymbol={currencySymbol}
        unitSuffix={unitSuffix}
        focusYear={focusYear}
        validPriorsList={validPriorsList}
        showPriorMultiYearAvg={showPriorMultiYearAvg}
        totalTableColumns={totalTableColumns}
        flowFilter={flowFilter}
        displayedExpenseRows={displayedExpenseRows}
        displayedIncomeRows={displayedIncomeRows}
        maxAbsTableDiff={maxAbsTableDiff}
        currency={currency}
        amountMode={amountMode}
        collapsedParents={collapsedParents}
        summary={summary}
        tableDiffThresholdInput={tableDiffThresholdInput}
        tablePctThresholdInput={tablePctThresholdInput}
        tableMinDiff={tableMinDiff}
        tableMinPct={tableMinPct}
        showInactive={showInactive}
        totalInactiveCount={totalInactiveCount}
        fmt={fmt}
        onSetTableDiffThresholdInput={setTableDiffThresholdInput}
        onSetTablePctThresholdInput={setTablePctThresholdInput}
        onToggleParentCollapse={toggleParentCollapse}
        onOpenCellDrillDown={openCellDrillDown}
        onShowInactive={() => setShowInactive(true)}
      />
    </div>
  );
}
function ComparisonTableThresholdControls({
  isAnnual,
  immediatePrior,
  currencySymbol,
  unitSuffix,
  focusYear,
  tableDiffThresholdInput,
  tablePctThresholdInput,
  tableMinDiff,
  tableMinPct,
  onSetTableDiffThresholdInput,
  onSetTablePctThresholdInput,
}: {
  isAnnual: boolean;
  immediatePrior: number | null;
  currencySymbol: string;
  unitSuffix: string;
  focusYear: number;
  tableDiffThresholdInput: string;
  tablePctThresholdInput: string;
  tableMinDiff: number;
  tableMinPct: number;
  onSetTableDiffThresholdInput: (val: string) => void;
  onSetTablePctThresholdInput: (val: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {immediatePrior !== null && (
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="whitespace-nowrap">Min Diff:</span>
            <span className="relative inline-flex items-center">
              <span className="absolute left-2 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
                {currencySymbol}
              </span>
              <NumericInput
                min={0}
                step={25}
                allowEmpty
                placeholder="0"
                ariaLabel={`Minimum ${isAnnual ? "annual" : "monthly"} difference threshold`}
                value={
                  tableDiffThresholdInput.trim() === ""
                    ? null
                    : Number(tableDiffThresholdInput)
                }
                onChange={(val) => onSetTableDiffThresholdInput(String(val))}
                onEmpty={() => onSetTableDiffThresholdInput("")}
                className="w-20"
                inputClassName="min-h-[28px] pl-5 pr-2 py-0.5 bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 placeholder-slate-400"
              />
            </span>
            <span className="font-mono text-[11px]">{unitSuffix}</span>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="whitespace-nowrap">Min % Change:</span>
            <span className="relative inline-flex items-center">
              <NumericInput
                min={0}
                step={5}
                allowEmpty
                noPrivacy
                placeholder="0"
                ariaLabel="Minimum percent change threshold"
                value={
                  tablePctThresholdInput.trim() === ""
                    ? null
                    : Number(tablePctThresholdInput)
                }
                onChange={(val) => onSetTablePctThresholdInput(String(val))}
                onEmpty={() => onSetTablePctThresholdInput("")}
                className="w-16"
                inputClassName="min-h-[28px] pl-2 pr-5 py-0.5 bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 placeholder-slate-400"
              />
              <span className="absolute right-2 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
                %
              </span>
            </span>
          </div>

          {(tableMinDiff > 0 || tableMinPct > 0) && (
            <button
              type="button"
              onClick={() => {
                onSetTableDiffThresholdInput("");
                onSetTablePctThresholdInput("");
              }}
              className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      )}

      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono hidden sm:block">
        Focus:{" "}
        <span className="font-semibold text-blue-600 dark:text-blue-400">
          {focusYear}
        </span>
        {immediatePrior !== null && (
          <>
            {" "}
            · Compared with{" "}
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {immediatePrior}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function ComparisonTableFlowSection({
  variant,
  headerLabel,
  emptyLabel,
  totalsLabel,
  rows,
  totalTableColumns,
  focusYear,
  priorYears,
  showPriorMultiYearAvg,
  immediatePrior,
  maxAbsDiff,
  currency,
  amountMode,
  collapsedParents,
  totalsFocusValue,
  totalsMonthlyAvgByYear,
  totalsDiff,
  totalsPercent,
  onToggleCollapse,
  onDrillDown,
}: {
  variant: "expense" | "income";
  headerLabel: string;
  emptyLabel: string;
  totalsLabel: string;
  rows: CategoryComparisonRow[];
  totalTableColumns: number;
  focusYear: number;
  priorYears: number[];
  showPriorMultiYearAvg: boolean;
  immediatePrior: number | null;
  maxAbsDiff: number;
  currency: string;
  amountMode: ComparisonAmountMode;
  collapsedParents: Set<string>;
  totalsFocusValue: number;
  totalsMonthlyAvgByYear: Map<number, number>;
  totalsDiff: number | null;
  totalsPercent: number | null;
  onToggleCollapse: (id: string) => void;
  onDrillDown: (row: CategoryComparisonRow, year: number) => void;
}) {
  return (
    <>
      <tr className="bg-slate-100/60 dark:bg-slate-800/40 font-sans text-xs font-semibold text-slate-700 dark:text-slate-300">
        <td colSpan={totalTableColumns} className="py-2 px-3">
          {headerLabel} ({rows.length} categories)
        </td>
      </tr>

      {rows.length === 0 ? (
        <tr>
          <td
            colSpan={totalTableColumns}
            className="py-4 text-center text-xs text-slate-400 font-sans"
          >
            {emptyLabel}
          </td>
        </tr>
      ) : (
        rows.map((row) => (
          <ComparisonTableRow
            key={row.id}
            row={row}
            focusYear={focusYear}
            priorYears={priorYears}
            showPriorMultiYearAvg={showPriorMultiYearAvg}
            immediatePrior={immediatePrior}
            maxAbsDiff={maxAbsDiff}
            currency={currency}
            amountMode={amountMode}
            isCollapsed={collapsedParents.has(row.id)}
            onToggleCollapse={onToggleCollapse}
            onDrillDown={onDrillDown}
          />
        ))
      )}

      <ComparisonTotalsRow
        variant={variant}
        label={totalsLabel}
        focusValue={totalsFocusValue}
        priorYears={priorYears}
        monthlyAvgByYear={totalsMonthlyAvgByYear}
        showPriorMultiYearAvg={showPriorMultiYearAvg}
        immediatePrior={immediatePrior}
        diff={totalsDiff}
        percent={totalsPercent}
        currency={currency}
      />
    </>
  );
}
function ComparisonTableCard({
  isAnnual,
  immediatePrior,
  currencySymbol,
  unitSuffix,
  focusYear,
  validPriorsList,
  showPriorMultiYearAvg,
  totalTableColumns,
  flowFilter,
  displayedExpenseRows,
  displayedIncomeRows,
  maxAbsTableDiff,
  currency,
  amountMode,
  collapsedParents,
  summary,
  tableDiffThresholdInput,
  tablePctThresholdInput,
  tableMinDiff,
  tableMinPct,
  showInactive,
  totalInactiveCount,
  fmt,
  onSetTableDiffThresholdInput,
  onSetTablePctThresholdInput,
  onToggleParentCollapse,
  onOpenCellDrillDown,
  onShowInactive,
}: {
  isAnnual: boolean;
  immediatePrior: number | null;
  currencySymbol: string;
  unitSuffix: string;
  focusYear: number;
  validPriorsList: number[];
  showPriorMultiYearAvg: boolean;
  totalTableColumns: number;
  flowFilter: ComparisonFlowFilter;
  displayedExpenseRows: CategoryComparisonRow[];
  displayedIncomeRows: CategoryComparisonRow[];
  maxAbsTableDiff: number;
  currency: string;
  amountMode: ComparisonAmountMode;
  collapsedParents: Set<string>;
  summary: ReturnType<typeof computeCategoryMultiYearComparison>;
  tableDiffThresholdInput: string;
  tablePctThresholdInput: string;
  tableMinDiff: number;
  tableMinPct: number;
  showInactive: boolean;
  totalInactiveCount: number;
  fmt: (val: number, showPlus?: boolean) => string;
  onSetTableDiffThresholdInput: (val: string) => void;
  onSetTablePctThresholdInput: (val: string) => void;
  onToggleParentCollapse: (id: string) => void;
  onOpenCellDrillDown: (row: CategoryComparisonRow, year: number) => void;
  onShowInactive: () => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {isAnnual
              ? "Total Annual Amounts by Category"
              : "Average Monthly Amounts by Category"}
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Rounded to nearest dollar · Click any cell to view transactions
          </span>
        </div>

        <ComparisonTableThresholdControls
          isAnnual={isAnnual}
          immediatePrior={immediatePrior}
          currencySymbol={currencySymbol}
          unitSuffix={unitSuffix}
          focusYear={focusYear}
          tableDiffThresholdInput={tableDiffThresholdInput}
          tablePctThresholdInput={tablePctThresholdInput}
          tableMinDiff={tableMinDiff}
          tableMinPct={tableMinPct}
          onSetTableDiffThresholdInput={onSetTableDiffThresholdInput}
          onSetTablePctThresholdInput={onSetTablePctThresholdInput}
        />
      </div>

      <div className="overflow-x-auto thin-scrollbar">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <th
                scope="col"
                className="py-2.5 px-3 min-w-[180px] sm:min-w-[220px]"
              >
                Category
              </th>
              {validPriorsList.map((yr) => (
                <th
                  key={yr}
                  scope="col"
                  className="py-2.5 px-3 text-right min-w-[90px] font-mono"
                >
                  {yr} {isAnnual ? "Total" : "Avg/mo"}
                </th>
              ))}
              {showPriorMultiYearAvg && (
                <th
                  scope="col"
                  className="py-2.5 px-3 text-right min-w-[95px] font-mono text-slate-500"
                >
                  Prior Yrs Avg
                </th>
              )}
              <th
                scope="col"
                className="py-2.5 px-3 text-right min-w-[95px] bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 font-mono"
              >
                {focusYear} {isAnnual ? "Total" : "Avg/mo"}
              </th>
              {immediatePrior !== null && (
                <>
                  <th
                    scope="col"
                    className="py-2.5 px-3 text-right min-w-[130px] font-mono"
                  >
                    {isAnnual ? "Annual Diff (%)" : "Monthly Diff (%)"}
                  </th>
                  <th
                    scope="col"
                    className="py-2.5 px-3 text-right w-24 sm:w-32 font-mono"
                  >
                    Magnitude
                  </th>
                </>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono">
            {(flowFilter === "expense" || flowFilter === "all") && (
              <ComparisonTableFlowSection
                variant="expense"
                headerLabel="EXPENSES"
                emptyLabel="No expense categories match current filters."
                totalsLabel={
                  isAnnual ? "Total Annual Expenses" : "Total Monthly Expenses"
                }
                rows={displayedExpenseRows}
                totalTableColumns={totalTableColumns}
                focusYear={focusYear}
                priorYears={validPriorsList}
                showPriorMultiYearAvg={showPriorMultiYearAvg}
                immediatePrior={immediatePrior}
                maxAbsDiff={maxAbsTableDiff}
                currency={currency}
                amountMode={amountMode}
                collapsedParents={collapsedParents}
                totalsFocusValue={summary.focusExpenseMonthlyAvg}
                totalsMonthlyAvgByYear={
                  isAnnual
                    ? summary.totalExpensesByYear
                    : summary.monthlyAvgExpensesByYear
                }
                totalsDiff={summary.expenseMonthlyDiff}
                totalsPercent={summary.expenseMonthlyPercent}
                onToggleCollapse={onToggleParentCollapse}
                onDrillDown={onOpenCellDrillDown}
              />
            )}

            {(flowFilter === "income" || flowFilter === "all") && (
              <ComparisonTableFlowSection
                variant="income"
                headerLabel="INCOME"
                emptyLabel="No income categories match current filters."
                totalsLabel={
                  isAnnual ? "Total Annual Income" : "Total Monthly Income"
                }
                rows={displayedIncomeRows}
                totalTableColumns={totalTableColumns}
                focusYear={focusYear}
                priorYears={validPriorsList}
                showPriorMultiYearAvg={showPriorMultiYearAvg}
                immediatePrior={immediatePrior}
                maxAbsDiff={maxAbsTableDiff}
                currency={currency}
                amountMode={amountMode}
                collapsedParents={collapsedParents}
                totalsFocusValue={summary.focusIncomeMonthlyAvg}
                totalsMonthlyAvgByYear={
                  isAnnual
                    ? summary.totalIncomeByYear
                    : summary.monthlyAvgIncomeByYear
                }
                totalsDiff={summary.incomeMonthlyDiff}
                totalsPercent={summary.incomeMonthlyPercent}
                onToggleCollapse={onToggleParentCollapse}
                onDrillDown={onOpenCellDrillDown}
              />
            )}

            {flowFilter === "all" && (
              <ComparisonNetSummaryRow
                isAnnual={isAnnual}
                validPriorsList={validPriorsList}
                showPriorMultiYearAvg={showPriorMultiYearAvg}
                immediatePrior={immediatePrior}
                summary={summary}
                fmt={fmt}
              />
            )}
          </tbody>
        </table>
      </div>

      {!showInactive && totalInactiveCount > 0 && (
        <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Hiding {totalInactiveCount} inactive categories with $0 activity
            across compared years.
          </span>
          <button
            type="button"
            onClick={onShowInactive}
            className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
          >
            Show all categories
          </button>
        </div>
      )}
    </div>
  );
}
