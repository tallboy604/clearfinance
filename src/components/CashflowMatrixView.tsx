import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import type {
  Category,
  DrillDownContext,
  FlowType,
  Transaction,
} from "../types/finance";
import { computeAnnualCashflow, type MatrixRow } from "../utils/cashflowMatrix";
import {
  formatPeriodFileSlug,
  formatPeriodLabel,
  getMonthSlots,
  type MonthSlot,
  type ReportPeriod,
} from "../utils/dateRange";
import {
  FULL_MONTH_NAMES,
  formatCurrency,
  MONTH_NAMES,
} from "../utils/defaults";
import { exportCashflowByCategoryPdf } from "../utils/reportPdfExport";
import {
  downloadCsvRows,
  serializeDelimitedRows,
} from "../utils/tabularExport";
import {
  CategoryFilterTree,
  getFilterCategoryIds,
  UNCATEGORIZED_FILTER_ID,
} from "./CategoryFilterTree";
import { CategoryMonthlyStackedBarChart } from "./CategoryMonthlyStackedBarChart";
import { ReportActionsBar } from "./ReportActionsBar";
import { ReportEmptyState } from "./ReportEmptyState";
import { ReportPeriodSelector } from "./ReportPeriodSelector";

interface CashflowMatrixViewProps {
  yearTransactions: Transaction[];
  hasTransactions: boolean;
  availableYears: number[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
  period?: ReportPeriod;
  onChangePeriod?: (period: ReportPeriod) => void;
  monthSlots?: MonthSlot[];
  periodLabel?: string;
  periodSlug?: string;
  categories: Category[];
  currency: string;
  onDrillDown: (context: DrillDownContext) => void;
  onOpenImport: () => void;
  onGoToUncategorized: () => void;
  hideTitle?: boolean;
}

interface MatrixFlowSectionProps {
  variant: "income" | "expense";
  title: string;
  emptyLabel: string;
  totalLabel: string;
  monthKeys: string[];
  rows: MatrixRow[];
  monthTotals: number[];
  grandTotal: number;
  activeMonthCount: number;
  expandedParents: Set<string>;
  onToggleParent: (id: string) => void;
  onOpenCellDrillDown: (row: MatrixRow, monthIdx: number | null) => void;
  onOpenTotalDrillDown: (monthIdx: number | null) => void;
  fmt: (amount: number, showPlus?: boolean) => string;
}

interface MatrixCategoryRowProps {
  row: MatrixRow;
  monthKeys: string[];
  activeMonthCount: number;
  isExpanded: boolean;
  monthValueClass: string;
  avgCellClass: string;
  rowTotalBtnClass: string;
  onToggleParent: (id: string) => void;
  onOpenCellDrillDown: (row: MatrixRow, monthIdx: number | null) => void;
  fmt: (amount: number, showPlus?: boolean) => string;
}

function MatrixCategoryRow({
  row,
  monthKeys,
  activeMonthCount,
  isExpanded,
  monthValueClass,
  avgCellClass,
  rowTotalBtnClass,
  onToggleParent,
  onOpenCellDrillDown,
  fmt,
}: MatrixCategoryRowProps) {
  const rowNameClass = row.isChild
    ? "text-slate-600 dark:text-slate-300"
    : row.isUncategorized
      ? "text-amber-700 dark:text-amber-400 font-medium"
      : "font-medium text-slate-900 dark:text-slate-100";

  return (
    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors">
      <td className="sticky left-0 z-10 bg-white dark:bg-[#161D22] py-1.5 pl-3.5 pr-2 border-r border-slate-200/70 dark:border-slate-800">
        <div className="flex items-center">
          {row.isParent ? (
            <button
              type="button"
              onClick={() => onToggleParent(row.id)}
              aria-label={`Toggle ${row.name} sub-categories`}
              className="-ml-1.5 mr-0.5 p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 shrink-0"
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          ) : row.isChild ? (
            <span className="pl-7 pr-1 text-slate-400 shrink-0">↳</span>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <button
            type="button"
            onClick={() => onOpenCellDrillDown(row, null)}
            className={`text-left truncate hover:text-blue-600 dark:hover:text-blue-400 ${rowNameClass}`}
          >
            {row.name}
          </button>
        </div>
      </td>

      {monthKeys.map((ym, mIdx) => {
        const val = row.months[mIdx];
        return (
          <td
            key={ym}
            className="py-1.5 px-1.5 text-right font-mono tabular-nums"
          >
            {Math.abs(val) > 0.004 ? (
              <button
                type="button"
                onClick={() => onOpenCellDrillDown(row, mIdx)}
                className={monthValueClass}
              >
                {fmt(val)}
              </button>
            ) : (
              <span className="text-slate-300 dark:text-slate-700">—</span>
            )}
          </td>
        );
      })}

      <td
        className={`py-1.5 px-2.5 text-right font-mono tabular-nums font-medium ${avgCellClass} bg-slate-50/80 dark:bg-slate-900/35 border-l-2 border-slate-300 dark:border-slate-700 whitespace-nowrap`}
      >
        {Math.abs(row.yearTotal) > 0.004 ? (
          fmt(row.yearTotal / activeMonthCount)
        ) : (
          <span className="text-slate-300 dark:text-slate-700">—</span>
        )}
      </td>

      <td className="py-1.5 pl-2.5 pr-3.5 text-right font-mono tabular-nums font-bold bg-blue-50/40 dark:bg-blue-950/20 border-l border-slate-200 dark:border-slate-700">
        {Math.abs(row.yearTotal) > 0.004 ? (
          <button
            type="button"
            onClick={() => onOpenCellDrillDown(row, null)}
            className={rowTotalBtnClass}
          >
            {fmt(row.yearTotal)}
          </button>
        ) : (
          <span className="text-slate-300 dark:text-slate-700">—</span>
        )}
      </td>
    </tr>
  );
}

function MatrixFlowSection({
  variant,
  title,
  emptyLabel,
  totalLabel,
  monthKeys,
  rows,
  monthTotals,
  grandTotal,
  activeMonthCount,
  expandedParents,
  onToggleParent,
  onOpenCellDrillDown,
  onOpenTotalDrillDown,
  fmt,
}: MatrixFlowSectionProps) {
  const isIncome = variant === "income";
  const sectionHeaderRowClass = isIncome
    ? "bg-emerald-50/50 dark:bg-emerald-950/20"
    : "bg-slate-100/70 dark:bg-slate-800/40";
  const sectionHeaderCellClass = isIncome
    ? "text-emerald-800 dark:text-emerald-400"
    : "text-slate-700 dark:text-slate-300";
  const monthValueClass = isIncome
    ? "text-emerald-700 dark:text-emerald-400 hover:underline"
    : "text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:underline";
  const avgCellClass = isIncome
    ? "text-emerald-700/90 dark:text-emerald-400/90"
    : "text-slate-700 dark:text-slate-300";
  const rowTotalBtnClass = isIncome
    ? "text-emerald-700 dark:text-emerald-400 hover:underline"
    : "text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 hover:underline";
  const totalMonthClass = isIncome
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-slate-900 dark:text-slate-100";
  const totalAvgClass = isIncome
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-slate-800 dark:text-slate-200";
  const totalGrandClass = isIncome
    ? "text-emerald-700 dark:text-emerald-300"
    : "text-slate-950 dark:text-white";

  const visibleRows = rows.filter(
    (row) =>
      !(row.isChild && row.parentId && !expandedParents.has(row.parentId)),
  );

  return (
    <>
      <tr className={sectionHeaderRowClass}>
        <td
          colSpan={monthKeys.length + 3}
          className={`py-1.5 px-3.5 text-[11px] font-semibold uppercase tracking-wider ${sectionHeaderCellClass}`}
        >
          {title}
        </td>
      </tr>

      {rows.length === 0 ? (
        <tr>
          <td
            colSpan={monthKeys.length + 3}
            className="py-3 px-3.5 text-xs text-slate-400 dark:text-slate-500"
          >
            {emptyLabel}
          </td>
        </tr>
      ) : (
        visibleRows.map((row) => (
          <MatrixCategoryRow
            key={row.id}
            row={row}
            monthKeys={monthKeys}
            activeMonthCount={activeMonthCount}
            isExpanded={expandedParents.has(row.id)}
            monthValueClass={monthValueClass}
            avgCellClass={avgCellClass}
            rowTotalBtnClass={rowTotalBtnClass}
            onToggleParent={onToggleParent}
            onOpenCellDrillDown={onOpenCellDrillDown}
            fmt={fmt}
          />
        ))
      )}

      <tr className="bg-slate-50/90 dark:bg-slate-900/50 font-semibold border-t border-slate-200 dark:border-slate-700">
        <td className="sticky left-0 z-10 bg-slate-50 dark:bg-[#13191D] py-2 pl-3.5 pr-2 text-slate-900 dark:text-slate-100 border-r border-slate-200/70 dark:border-slate-800">
          {totalLabel}
        </td>
        {monthKeys.map((ym, mIdx) => {
          const val = monthTotals[mIdx];
          return (
            <td
              key={ym}
              className={`py-2 px-1.5 text-right font-mono tabular-nums ${totalMonthClass}`}
            >
              {val > 0.004 ? (
                <button
                  type="button"
                  onClick={() => onOpenTotalDrillDown(mIdx)}
                  className="hover:underline cursor-pointer"
                >
                  {fmt(val)}
                </button>
              ) : (
                "—"
              )}
            </td>
          );
        })}
        <td
          className={`py-2 px-2.5 text-right font-mono tabular-nums font-semibold ${totalAvgClass} bg-slate-100 dark:bg-slate-800/70 border-l-2 border-slate-300 dark:border-slate-700 whitespace-nowrap`}
        >
          {fmt(grandTotal / activeMonthCount)}
        </td>
        <td
          className={`py-2 pl-2.5 pr-3.5 text-right font-mono tabular-nums font-bold ${totalGrandClass} bg-blue-50/80 dark:bg-blue-950/35 border-l border-slate-200 dark:border-slate-700`}
        >
          {grandTotal > 0.004 ? (
            <button
              type="button"
              onClick={() => onOpenTotalDrillDown(null)}
              className="hover:underline cursor-pointer"
            >
              {fmt(grandTotal)}
            </button>
          ) : (
            fmt(grandTotal)
          )}
        </td>
      </tr>
    </>
  );
}

function filterActiveMatrixRows(
  rows: MatrixRow[],
  hideInactiveCategories: boolean,
): MatrixRow[] {
  if (!hideInactiveCategories) return rows;
  const activeChildParents = new Set<string>();
  for (const r of rows) {
    if (r.isChild && r.parentId && r.txCount > 0) {
      activeChildParents.add(r.parentId);
    }
  }
  const next: MatrixRow[] = [];
  for (const r of rows) {
    if (r.txCount <= 0) continue;
    const isParentWithChildren = !r.isChild && r.isParent;
    next.push(
      isParentWithChildren
        ? { ...r, isParent: activeChildParents.has(r.id) }
        : r,
    );
  }
  return next;
}

interface CashflowFilterBarProps {
  isExpanded: boolean;
  effectiveLabel: string;
  hideInactiveCategories: boolean;
  isAllCategoriesSelected: boolean;
  selectedFilterCategoryCount: number;
  totalFilterCategoryCount: number;
  yearTxCount: number;
  filteredTxCount: number;
  period?: ReportPeriod;
  onChangePeriod?: (period: ReportPeriod) => void;
  availableYears: number[];
  activeYear: number;
  onSelectYear: (year: number) => void;
  categories: Category[];
  selectedCategoryIds: Set<string>;
  onChangeCategoryIds: (next: Set<string>) => void;
  onToggleExpanded: () => void;
  onResetCategories: () => void;
}

function CashflowFilterBar({
  isExpanded,
  effectiveLabel,
  hideInactiveCategories,
  isAllCategoriesSelected,
  selectedFilterCategoryCount,
  totalFilterCategoryCount,
  yearTxCount,
  filteredTxCount,
  period,
  onChangePeriod,
  availableYears,
  activeYear,
  onSelectYear,
  categories,
  selectedCategoryIds,
  onChangeCategoryIds,
  onToggleExpanded,
  onResetCategories,
}: CashflowFilterBarProps) {
  const txSummary = isAllCategoriesSelected
    ? `${yearTxCount.toLocaleString()} transaction${yearTxCount === 1 ? "" : "s"}`
    : `${filteredTxCount.toLocaleString()} of ${yearTxCount.toLocaleString()}`;

  return (
    <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-2 text-left group cursor-pointer"
        >
          <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Filters
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {effectiveLabel}
            {hideInactiveCategories ? " · Active only" : " · All rows"}
            {!isAllCategoriesSelected
              ? ` · ${selectedFilterCategoryCount}/${totalFilterCategoryCount} categories`
              : ""}
          </span>
          <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className="flex items-center gap-2">
          {!isAllCategoriesSelected && (
            <button
              type="button"
              onClick={onResetCategories}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
            {txSummary}
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-3 bg-white dark:bg-[#161D22]">
          {period && onChangePeriod ? (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Date Range
              </span>
              <ReportPeriodSelector
                period={period}
                availableYears={availableYears}
                onChangePeriod={onChangePeriod}
                ariaLabel="Select matrix date range"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Year
              </span>
              <select
                aria-label="Select matrix year"
                value={activeYear}
                onChange={(e) => onSelectYear(Number(e.target.value))}
                className="min-h-[34px] bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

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
      )}
    </div>
  );
}

interface MatrixNetCashflowRowProps {
  slots: MonthSlot[];
  netMonthTotals: number[];
  incomeMonthTotals: number[];
  expenseMonthTotals: number[];
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  activeMonthCount: number;
  fmt: (amount: number, showPlus?: boolean) => string;
  onOpenDrillDown: (monthIdx: number | null) => void;
}

function MatrixNetCashflowRow({
  slots,
  netMonthTotals,
  incomeMonthTotals,
  expenseMonthTotals,
  totalIncome,
  totalExpenses,
  netCashflow,
  activeMonthCount,
  fmt,
  onOpenDrillDown,
}: MatrixNetCashflowRowProps) {
  const netAvgToneClass =
    netCashflow >= 0
      ? "text-blue-700 dark:text-blue-300"
      : "text-red-700 dark:text-red-400";
  const netTotalToneClass =
    netCashflow >= 0
      ? "text-blue-800 dark:text-blue-200"
      : "text-red-700 dark:text-red-300";

  return (
    <tr className="bg-blue-50/70 dark:bg-blue-950/30 font-bold border-t-2 border-slate-200 dark:border-slate-700">
      <td className="sticky left-0 z-10 bg-blue-50 dark:bg-[#131F33] py-2.5 pl-3.5 pr-2 text-slate-900 dark:text-slate-50 border-r border-slate-200/70 dark:border-slate-800">
        Net Cashflow
      </td>
      {slots.map((slot, mIdx) => {
        const val = netMonthTotals[mIdx];
        const hasActivity =
          Math.abs(incomeMonthTotals[mIdx]) >= 0.004 ||
          Math.abs(expenseMonthTotals[mIdx]) >= 0.004;
        const cellTone = !hasActivity
          ? "text-slate-300 dark:text-slate-700 font-normal"
          : val >= 0
            ? "text-blue-700 dark:text-blue-300"
            : "text-red-700 dark:text-red-400";
        return (
          <td
            key={slot.ym}
            className={`py-2.5 px-1.5 text-right font-mono tabular-nums ${cellTone}`}
          >
            {!hasActivity ? (
              "—"
            ) : (
              <button
                type="button"
                onClick={() => onOpenDrillDown(mIdx)}
                className="hover:underline cursor-pointer"
              >
                {fmt(val, true)}
              </button>
            )}
          </td>
        );
      })}
      <td
        className={`py-2.5 px-2.5 text-right font-mono tabular-nums bg-blue-100/60 dark:bg-blue-950/50 border-l-2 border-slate-300 dark:border-slate-700 whitespace-nowrap ${netAvgToneClass}`}
      >
        {fmt(netCashflow / activeMonthCount, true)}
      </td>
      <td
        className={`py-2.5 pl-2.5 pr-3.5 text-right font-mono tabular-nums bg-blue-100 dark:bg-blue-950/70 border-l border-slate-200 dark:border-slate-700 ${netTotalToneClass}`}
      >
        {totalIncome > 0.004 || totalExpenses > 0.004 ? (
          <button
            type="button"
            onClick={() => onOpenDrillDown(null)}
            className="hover:underline cursor-pointer"
          >
            {fmt(netCashflow, true)}
          </button>
        ) : (
          fmt(netCashflow, true)
        )}
      </td>
    </tr>
  );
}

export function CashflowMatrixView({
  yearTransactions,
  hasTransactions,
  availableYears,
  selectedYear,
  onSelectYear,
  period,
  onChangePeriod,
  monthSlots,
  periodLabel,
  periodSlug,
  categories,
  currency,
  onDrillDown,
  onOpenImport,
  onGoToUncategorized,
  hideTitle = false,
}: CashflowMatrixViewProps) {
  const activeYear = selectedYear;

  const slots = useMemo<MonthSlot[]>(() => {
    if (monthSlots && monthSlots.length > 0) return monthSlots;
    if (period) return getMonthSlots(period);
    return MONTH_NAMES.map((name, idx) => ({
      ym: `${activeYear}-${String(idx + 1).padStart(2, "0")}`,
      year: activeYear,
      monthIdx: idx,
      shortLabel: name,
      compactLabel: name[0],
      fullLabel: `${FULL_MONTH_NAMES[idx]} ${activeYear}`,
    }));
  }, [monthSlots, period, activeYear]);

  const effectiveLabel =
    periodLabel ?? (period ? formatPeriodLabel(period) : String(activeYear));
  const effectiveSlug =
    periodSlug ?? (period ? formatPeriodFileSlug(period) : String(activeYear));

  const [expandedParents, setExpandedParents] = useState<Set<string>>(() => {
    return new Set(categories.filter((c) => !c.parentId).map((c) => c.id));
  });
  const { copied: copiedTsv, copyText } = useCopyToClipboard();
  const [hideInactiveCategories, setHideInactiveCategories] = useState(true);
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);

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

  const filteredTransactions = useMemo(() => {
    if (isAllCategoriesSelected) return yearTransactions;
    return yearTransactions.filter((tx) => {
      if (!tx.categoryId)
        return selectedCategoryIds.has(UNCATEGORIZED_FILTER_ID);
      return selectedCategoryIds.has(tx.categoryId);
    });
  }, [yearTransactions, isAllCategoriesSelected, selectedCategoryIds]);

  const drillDownCategoryIds = useMemo<
    Array<string | "uncategorized"> | undefined
  >(() => {
    if (isAllCategoriesSelected) return undefined;
    const ids: Array<string | "uncategorized"> = [];
    for (const id of allFilterCategoryIds) {
      if (!selectedCategoryIds.has(id)) continue;
      ids.push(id === UNCATEGORIZED_FILTER_ID ? "uncategorized" : id);
    }
    return ids;
  }, [isAllCategoriesSelected, allFilterCategoryIds, selectedCategoryIds]);

  const {
    incomeRows,
    expenseRows,
    incomeMonthTotals,
    expenseMonthTotals,
    netMonthTotals,
    totalIncome,
    totalExpenses,
    netCashflow,
    activeMonthCount,
    uncategorizedInYear,
  } = useMemo(
    () => computeAnnualCashflow(filteredTransactions, categories, slots),
    [filteredTransactions, categories, slots],
  );

  const { displayedIncomeRows, displayedExpenseRows } = useMemo(
    () => ({
      displayedIncomeRows: filterActiveMatrixRows(
        incomeRows,
        hideInactiveCategories,
      ),
      displayedExpenseRows: filterActiveMatrixRows(
        expenseRows,
        hideInactiveCategories,
      ),
    }),
    [incomeRows, expenseRows, hideInactiveCategories],
  );

  const toggleParent = (id: string) => {
    setExpandedParents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allParentIds = useMemo(
    () => categories.filter((c) => !c.parentId).map((c) => c.id),
    [categories],
  );

  const hasExpandedParents = expandedParents.size > 0;

  const toggleAllParents = () => {
    setExpandedParents(hasExpandedParents ? new Set() : new Set(allParentIds));
  };

  const buildExportRows = (): Array<Array<string | number>> => {
    const rows: Array<Array<string | number>> = [
      [
        "Section",
        "Category",
        ...slots.map((s) => s.shortLabel),
        "Monthly Avg",
        "Period Total",
      ],
    ];

    const pushRow = (
      section: string,
      name: string,
      months: number[],
      total: number,
    ) => {
      rows.push([
        section,
        name,
        ...months.map((v) => v.toFixed(2)),
        (total / activeMonthCount).toFixed(2),
        total.toFixed(2),
      ]);
    };

    for (const r of displayedIncomeRows) {
      pushRow(
        "Income",
        r.isChild ? `  ${r.name}` : r.name,
        r.months,
        r.yearTotal,
      );
    }
    pushRow("Income", "Total Income", incomeMonthTotals, totalIncome);

    for (const r of displayedExpenseRows) {
      pushRow(
        "Expense",
        r.isChild ? `  ${r.name}` : r.name,
        r.months,
        r.yearTotal,
      );
    }
    pushRow("Expense", "Total Expenses", expenseMonthTotals, totalExpenses);
    pushRow("Summary", "Net Cashflow", netMonthTotals, netCashflow);

    return rows;
  };

  const handleCopyTsv = () => {
    void copyText(serializeDelimitedRows(buildExportRows(), "\t"));
  };

  const handleDownloadCsv = () => {
    downloadCsvRows(buildExportRows(), `cashflow-${effectiveSlug}.csv`);
  };

  const handleExportPdf = () => {
    const visibleInc = displayedIncomeRows.filter(
      (r) => !(r.isChild && r.parentId && !expandedParents.has(r.parentId)),
    );
    const visibleExp = displayedExpenseRows.filter(
      (r) => !(r.isChild && r.parentId && !expandedParents.has(r.parentId)),
    );
    const collapsedSubcategoryCount =
      displayedIncomeRows.length -
      visibleInc.length +
      (displayedExpenseRows.length - visibleExp.length);

    exportCashflowByCategoryPdf({
      year: activeYear,
      periodLabel: effectiveLabel,
      monthSlots: slots,
      currency,
      displayedIncomeRows: visibleInc,
      displayedExpenseRows: visibleExp,
      incomeMonthTotals,
      expenseMonthTotals,
      netMonthTotals,
      totalIncome,
      totalExpenses,
      netCashflow,
      activeMonthCount,
      hideInactive: hideInactiveCategories,
      collapsedSubcategoryCount,
    });
  };

  const fmt = (amount: number, showPlus = false) =>
    formatCurrency(amount, currency, {
      wholeDollars: true,
      showPlus,
      omitSymbol: true,
    });

  const openCellDrillDown = (row: MatrixRow, monthIdx: number | null) => {
    const slot = monthIdx !== null ? slots[monthIdx] : null;
    const drillLabel = slot ? slot.fullLabel : effectiveLabel;
    onDrillDown({
      title: row.name,
      subtitle: drillLabel,
      year: slot ? slot.year : "all",
      month: slot ? slot.monthIdx : null,
      startYm: slot ? undefined : slots[0]?.ym,
      endYm: slot ? undefined : slots[slots.length - 1]?.ym,
      categoryId: row.isUncategorized ? "uncategorized" : row.id,
      includeChildren: row.isParent,
      flowType: row.isUncategorized ? row.flow : "all",
    });
  };

  const openMonthFlowDrillDown = (
    flow: FlowType | "all",
    monthIdx: number | null,
    label: string,
  ) => {
    const slot = monthIdx !== null ? slots[monthIdx] : null;
    const drillLabel = slot ? slot.fullLabel : effectiveLabel;
    onDrillDown({
      title: label,
      subtitle: drillLabel,
      year: slot ? slot.year : "all",
      month: slot ? slot.monthIdx : null,
      startYm: slot ? undefined : slots[0]?.ym,
      endYm: slot ? undefined : slots[slots.length - 1]?.ym,
      categoryId: null,
      categoryIds: drillDownCategoryIds,
      flowType: flow,
    });
  };

  if (!hasTransactions) {
    return (
      <ReportEmptyState
        heading="Category Cashflow"
        subheading="Category × month cashflow breakdown and spreadsheet export"
        promptTitle="Import your statements to build your cashflow matrix"
        promptDescription="Once you import CSV, Excel (.xlsx), OFX, QFX, or HomeBank (.xhb) files, your monthly category totals, averages, and drill-down cells appear here automatically."
        ctaLabel="Import Statement"
        onOpenImport={onOpenImport}
      />
    );
  }

  return (
    <div className="space-y-3.5">
      {!hideTitle && (
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Category Cashflow
        </h1>
      )}
      <ReportActionsBar
        year={activeYear}
        availableYears={availableYears}
        hideScopeSelector
        yearAriaLabel="Select matrix date range"
        transactionCount={filteredTransactions.length}
        uncategorizedCount={uncategorizedInYear}
        onGoToUncategorized={onGoToUncategorized}
        summary={<span>{effectiveLabel}</span>}
        copiedTsv={copiedTsv}
        onCopyTsv={handleCopyTsv}
        onExportCsv={handleDownloadCsv}
        onExportPdf={handleExportPdf}
      />

      <CashflowFilterBar
        isExpanded={isFilterExpanded}
        effectiveLabel={effectiveLabel}
        hideInactiveCategories={hideInactiveCategories}
        isAllCategoriesSelected={isAllCategoriesSelected}
        selectedFilterCategoryCount={selectedFilterCategoryCount}
        totalFilterCategoryCount={totalFilterCategoryCount}
        yearTxCount={yearTransactions.length}
        filteredTxCount={filteredTransactions.length}
        period={period}
        onChangePeriod={onChangePeriod}
        availableYears={availableYears}
        activeYear={activeYear}
        onSelectYear={onSelectYear}
        categories={categories}
        selectedCategoryIds={selectedCategoryIds}
        onChangeCategoryIds={setSelectedCategoryIds}
        onToggleExpanded={() => setIsFilterExpanded((prev) => !prev)}
        onResetCategories={() =>
          setSelectedCategoryIds(new Set(allFilterCategoryIds))
        }
      />

      {/* Per-Category Monthly Stacked Bar Charts */}
      <CategoryMonthlyStackedBarChart
        year={activeYear}
        periodLabel={effectiveLabel}
        monthSlots={slots}
        incomeRows={displayedIncomeRows}
        expenseRows={displayedExpenseRows}
        currency={currency}
        onSelectCategory={(row, mIdx) => openCellDrillDown(row, mIdx)}
      />

      {/* Category-by-Month Matrix */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              {effectiveLabel} Category Cashflow
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Tap any amount to drill down · Excluded transfers omitted
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={hideInactiveCategories}
                onChange={(e) => setHideInactiveCategories(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer"
              />
              <span>Active in {effectiveLabel} only</span>
            </label>
            <button
              type="button"
              onClick={toggleAllParents}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {hasExpandedParents
                ? "Collapse sub-categories"
                : "Expand sub-categories"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 font-medium">
                <th className="sticky left-0 z-10 bg-slate-50 dark:bg-[#13191D] py-2 pl-3.5 pr-2 text-left min-w-[165px] border-r border-slate-200/70 dark:border-slate-800">
                  Category
                </th>
                {slots.map((slot, idx) => (
                  <th
                    key={slot.ym}
                    className="py-2 px-1.5 text-right min-w-[64px] whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        openMonthFlowDrillDown("all", idx, slot.fullLabel)
                      }
                      className="hover:text-blue-600 dark:hover:text-blue-400 font-medium cursor-pointer"
                    >
                      {slot.shortLabel}
                    </button>
                  </th>
                ))}
                <th className="py-2 px-2.5 text-right min-w-[80px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800/60 border-l-2 border-slate-300 dark:border-slate-700 whitespace-nowrap">
                  Mo Avg
                </th>
                <th className="py-2 pl-2.5 pr-3.5 text-right min-w-[88px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/35 border-l border-slate-200 dark:border-slate-700">
                  Total
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              <MatrixFlowSection
                variant="income"
                title="Income"
                emptyLabel={`No active income categories in ${effectiveLabel}.`}
                totalLabel="Total Income"
                monthKeys={slots.map((s) => s.ym)}
                rows={displayedIncomeRows}
                monthTotals={incomeMonthTotals}
                grandTotal={totalIncome}
                activeMonthCount={activeMonthCount}
                expandedParents={expandedParents}
                onToggleParent={toggleParent}
                onOpenCellDrillDown={openCellDrillDown}
                onOpenTotalDrillDown={(mIdx) =>
                  openMonthFlowDrillDown("income", mIdx, "Total Income")
                }
                fmt={fmt}
              />

              <MatrixFlowSection
                variant="expense"
                title="Expenses"
                emptyLabel={`No active expense categories in ${effectiveLabel}.`}
                totalLabel="Total Expenses"
                monthKeys={slots.map((s) => s.ym)}
                rows={displayedExpenseRows}
                monthTotals={expenseMonthTotals}
                grandTotal={totalExpenses}
                activeMonthCount={activeMonthCount}
                expandedParents={expandedParents}
                onToggleParent={toggleParent}
                onOpenCellDrillDown={openCellDrillDown}
                onOpenTotalDrillDown={(mIdx) =>
                  openMonthFlowDrillDown("expense", mIdx, "Total Expenses")
                }
                fmt={fmt}
              />

              <MatrixNetCashflowRow
                slots={slots}
                netMonthTotals={netMonthTotals}
                incomeMonthTotals={incomeMonthTotals}
                expenseMonthTotals={expenseMonthTotals}
                totalIncome={totalIncome}
                totalExpenses={totalExpenses}
                netCashflow={netCashflow}
                activeMonthCount={activeMonthCount}
                fmt={fmt}
                onOpenDrillDown={(mIdx) =>
                  openMonthFlowDrillDown("all", mIdx, "Net Cashflow")
                }
              />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
