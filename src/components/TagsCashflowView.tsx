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
  Tag,
  Transaction,
} from "../types/finance";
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
import { exportCashflowByTagPdf } from "../utils/reportPdfExport";
import {
  downloadCsvRows,
  serializeDelimitedRows,
} from "../utils/tabularExport";
import {
  computeAnnualTagCashflow,
  type TagMatrixRow,
} from "../utils/tagMatrix";
import { compareTagsByName, getTagColor } from "../utils/tags";
import { filterButtonClass } from "./CategoryFilterTree";
import { CategoryMonthlyStackedBarChart } from "./CategoryMonthlyStackedBarChart";
import { ReportActionsBar } from "./ReportActionsBar";
import { ReportEmptyState } from "./ReportEmptyState";
import { ReportPeriodSelector } from "./ReportPeriodSelector";

interface TagsCashflowViewProps {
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
  tags: Tag[];
  categories: Category[];
  currency: string;
  onDrillDown: (context: DrillDownContext) => void;
  onOpenImport: () => void;
  onGoToUncategorized: () => void;
  onGoToTagsSettings?: () => void;
  hideTitle?: boolean;
}

const UNTAGGED_FILTER_KEY = "__UNTAGGED__";

interface TagMatrixFlowSectionProps {
  variant: "income" | "expense";
  title: string;
  emptyLabel: string;
  totalLabel: string;
  monthKeys: string[];
  rows: TagMatrixRow[];
  monthTotals: number[];
  grandTotal: number;
  activeMonthCount: number;
  expandedParents: Set<string>;
  onToggleParent: (id: string) => void;
  onOpenCellDrillDown: (row: TagMatrixRow, monthIdx: number | null) => void;
  onOpenTotalDrillDown: (monthIdx: number | null) => void;
  fmt: (amount: number, showPlus?: boolean) => string;
}

function reconcileTagFilterSelection(
  prev: Set<string>,
  sortedTags: Tag[],
  allFilterTagKeys: Set<string>,
): Set<string> {
  if (prev.size >= allFilterTagKeys.size - 1) {
    const isSame =
      prev.size === allFilterTagKeys.size &&
      Array.from(allFilterTagKeys).every((k) => prev.has(k));
    return isSame ? prev : new Set(allFilterTagKeys);
  }
  const next = new Set(prev);
  let changed = !next.has(UNTAGGED_FILTER_KEY);
  next.add(UNTAGGED_FILTER_KEY);
  if (prev.size === 0) {
    for (const t of sortedTags) {
      if (!next.has(t.id)) {
        next.add(t.id);
        changed = true;
      }
    }
  }
  return changed ? next : prev;
}

function resolveTagDrillDownTitle(row: TagMatrixRow, tags: Tag[]): string {
  if (!row.isChild) return row.name;
  const parentTagLabel =
    row.tagId === "untagged"
      ? row.flow === "income"
        ? "Untagged Income"
        : "Untagged Expenses"
      : (tags.find((t) => t.id === row.tagId)?.name ?? row.name);
  return `${parentTagLabel} · ${row.name}`;
}

function TagRowPrefix({
  row,
  isExpanded,
  onToggleParent,
}: {
  row: TagMatrixRow;
  isExpanded: boolean;
  onToggleParent: (id: string) => void;
}) {
  if (row.isParent) {
    return (
      <button
        type="button"
        onClick={() => onToggleParent(row.id)}
        aria-label={`Toggle ${row.name} category breakdown`}
        className="-ml-1.5 mr-0.5 p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 shrink-0 cursor-pointer"
      >
        {isExpanded ? (
          <ChevronDown className="w-3.5 h-3.5" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5" />
        )}
      </button>
    );
  }
  if (row.isChild) {
    return <span className="pl-7 pr-1 text-slate-400 shrink-0">↳</span>;
  }
  return <span className="w-4 shrink-0" />;
}

function getTagRowLabelClass(row: TagMatrixRow): string {
  if (row.isChild) return "text-slate-600 dark:text-slate-300";
  if (row.isUncategorized) {
    return "text-amber-700 dark:text-amber-400 font-medium";
  }
  return "font-medium text-slate-900 dark:text-slate-100";
}

function TagMatrixRowItem({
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
}: {
  row: TagMatrixRow;
  monthKeys: string[];
  activeMonthCount: number;
  isExpanded: boolean;
  monthValueClass: string;
  avgCellClass: string;
  rowTotalBtnClass: string;
  onToggleParent: (id: string) => void;
  onOpenCellDrillDown: (row: TagMatrixRow, monthIdx: number | null) => void;
  fmt: (amount: number, showPlus?: boolean) => string;
}) {
  const hasYearTotal = Math.abs(row.yearTotal) > 0.004;
  return (
    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors">
      <td className="sticky left-0 z-10 bg-white dark:bg-[#161D22] py-1.5 pl-3.5 pr-2 border-r border-slate-200/70 dark:border-slate-800">
        <div className="flex items-center">
          <TagRowPrefix
            row={row}
            isExpanded={isExpanded}
            onToggleParent={onToggleParent}
          />
          <button
            type="button"
            onClick={() => onOpenCellDrillDown(row, null)}
            className={`inline-flex items-center gap-1.5 min-w-0 text-left truncate hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer ${getTagRowLabelClass(row)}`}
          >
            {!row.isChild && !row.isUncategorized && row.tagColor && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: row.tagColor }}
              />
            )}
            <span className="truncate">{row.name}</span>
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
        {hasYearTotal ? (
          fmt(row.yearTotal / activeMonthCount)
        ) : (
          <span className="text-slate-300 dark:text-slate-700">—</span>
        )}
      </td>

      <td className="py-1.5 pl-2.5 pr-3.5 text-right font-mono tabular-nums font-bold bg-blue-50/40 dark:bg-blue-950/20 border-l border-slate-200 dark:border-slate-700">
        {hasYearTotal ? (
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

function TagMatrixFlowSection({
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
}: TagMatrixFlowSectionProps) {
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
          <TagMatrixRowItem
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

export function TagsCashflowView({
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
  tags,
  categories,
  currency,
  onDrillDown,
  onOpenImport,
  onGoToUncategorized,
  onGoToTagsSettings,
  hideTitle = false,
}: TagsCashflowViewProps) {
  const activeYear = selectedYear;
  const { copied: copiedTsv, copyText } = useCopyToClipboard();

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

  const sortedTags = useMemo(() => [...tags].sort(compareTagsByName), [tags]);

  const allFilterTagKeys = useMemo(() => {
    const set = new Set<string>(sortedTags.map((t) => t.id));
    set.add(UNTAGGED_FILTER_KEY);
    return set;
  }, [sortedTags]);

  const [selectedTagKeys, setSelectedTagKeys] = useState<Set<string>>(
    () => new Set(allFilterTagKeys),
  );
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [hideInactiveTags, setHideInactiveTags] = useState(true);
  const [expandedParents, setExpandedParents] = useState<Set<string>>(
    new Set(),
  );

  useEffect(() => {
    setSelectedTagKeys((prev) =>
      reconcileTagFilterSelection(prev, sortedTags, allFilterTagKeys),
    );
  }, [sortedTags, allFilterTagKeys]);

  const isAllTagsSelected = useMemo(() => {
    for (const key of allFilterTagKeys) {
      if (!selectedTagKeys.has(key)) return false;
    }
    return true;
  }, [allFilterTagKeys, selectedTagKeys]);

  const filteredYearTransactions = useMemo(() => {
    if (isAllTagsSelected) return yearTransactions;
    if (selectedTagKeys.size === 0) return [];
    const includeUntagged = selectedTagKeys.has(UNTAGGED_FILTER_KEY);
    return yearTransactions.filter((tx) => {
      const txTagIds = tx.tagIds ?? [];
      if (txTagIds.length === 0) return includeUntagged;
      return txTagIds.some((id) => selectedTagKeys.has(id));
    });
  }, [yearTransactions, isAllTagsSelected, selectedTagKeys]);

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
    hasMultiTaggedTransactions,
  } = useMemo(
    () =>
      computeAnnualTagCashflow(
        filteredYearTransactions,
        tags,
        categories,
        slots,
      ),
    [filteredYearTransactions, tags, categories, slots],
  );

  const { displayedIncomeRows, displayedExpenseRows } = useMemo(() => {
    const filterRows = (rows: TagMatrixRow[]): TagMatrixRow[] => {
      return rows.filter((r) => {
        const key = r.tagId === "untagged" ? UNTAGGED_FILTER_KEY : r.tagId;
        if (!selectedTagKeys.has(key)) return false;
        if (hideInactiveTags && r.txCount <= 0) return false;
        return true;
      });
    };
    return {
      displayedIncomeRows: filterRows(incomeRows),
      displayedExpenseRows: filterRows(expenseRows),
    };
  }, [incomeRows, expenseRows, selectedTagKeys, hideInactiveTags]);

  const allParentRowIds = useMemo(() => {
    const ids: string[] = [];
    for (const r of displayedIncomeRows) {
      if (r.isParent) ids.push(r.id);
    }
    for (const r of displayedExpenseRows) {
      if (r.isParent) ids.push(r.id);
    }
    return ids;
  }, [displayedIncomeRows, displayedExpenseRows]);

  const hasExpandedParents = expandedParents.size > 0;

  const toggleParent = (id: string) => {
    setExpandedParents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllParents = () => {
    setExpandedParents(
      hasExpandedParents ? new Set() : new Set(allParentRowIds),
    );
  };

  const toggleTagKey = (key: string) => {
    setSelectedTagKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const buildExportRows = (): Array<Array<string | number>> => {
    const rows: Array<Array<string | number>> = [
      [
        "Section",
        "Tag",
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
    downloadCsvRows(buildExportRows(), `tags-cashflow-${effectiveSlug}.csv`);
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

    exportCashflowByTagPdf({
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
      hideInactive: hideInactiveTags,
      collapsedSubcategoryCount,
    });
  };

  const fmt = (amount: number, showPlus = false) =>
    formatCurrency(amount, currency, {
      wholeDollars: true,
      showPlus,
      omitSymbol: true,
    });

  const openCellDrillDown = (row: TagMatrixRow, monthIdx: number | null) => {
    const slot = monthIdx !== null ? slots[monthIdx] : null;
    onDrillDown({
      title: resolveTagDrillDownTitle(row, tags),
      subtitle: slot ? slot.fullLabel : effectiveLabel,
      year: slot ? slot.year : "all",
      month: slot ? slot.monthIdx : null,
      startYm: slot ? undefined : slots[0]?.ym,
      endYm: slot ? undefined : slots[slots.length - 1]?.ym,
      tagId: row.tagId,
      categoryId: row.isChild ? (row.breakdownCategoryId ?? null) : null,
      includeChildren: false,
      flowType: row.flow,
    });
  };

  const openMonthFlowDrillDown = (
    flow: FlowType | "all",
    monthIdx: number | null,
    label: string,
  ) => {
    const slot = monthIdx !== null ? slots[monthIdx] : null;
    const drillLabel = slot ? slot.fullLabel : effectiveLabel;

    const activeTagIds = isAllTagsSelected
      ? undefined
      : Array.from(selectedTagKeys).map((k) =>
          k === UNTAGGED_FILTER_KEY ? "untagged" : k,
        );

    onDrillDown({
      title: label,
      subtitle: drillLabel,
      year: slot ? slot.year : "all",
      month: slot ? slot.monthIdx : null,
      startYm: slot ? undefined : slots[0]?.ym,
      endYm: slot ? undefined : slots[slots.length - 1]?.ym,
      tagIds: activeTagIds,
      flowType: flow,
    });
  };

  if (!hasTransactions) {
    return (
      <ReportEmptyState
        heading="Tags Cashflow"
        subheading="Tag × month cashflow breakdown and spreadsheet export"
        promptTitle="Import your statements to build your tags report"
        promptDescription={
          <>
            Once you import transactions and{" "}
            {onGoToTagsSettings ? (
              <button
                type="button"
                onClick={onGoToTagsSettings}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                add tags
              </button>
            ) : (
              "add tags"
            )}
            , your monthly tag totals, charts, and drill-down cells appear here
            automatically.
          </>
        }
        ctaLabel="Import Statement"
        onOpenImport={onOpenImport}
      />
    );
  }

  const selectedTagCount = Array.from(allFilterTagKeys).filter((k) =>
    selectedTagKeys.has(k),
  ).length;

  return (
    <div className="space-y-3.5">
      {!hideTitle && (
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Tags Cashflow
        </h1>
      )}

      <ReportActionsBar
        year={activeYear}
        availableYears={availableYears}
        hideScopeSelector
        yearAriaLabel="Select tags matrix date range"
        transactionCount={filteredYearTransactions.length}
        uncategorizedCount={uncategorizedInYear}
        onGoToUncategorized={onGoToUncategorized}
        summary={<span>{effectiveLabel}</span>}
        copiedTsv={copiedTsv}
        onCopyTsv={handleCopyTsv}
        onExportCsv={handleDownloadCsv}
        onExportPdf={handleExportPdf}
      />

      <TagFilterBar
        isFilterExpanded={isFilterExpanded}
        onToggleExpand={() => setIsFilterExpanded((prev) => !prev)}
        effectiveLabel={effectiveLabel}
        isAllTagsSelected={isAllTagsSelected}
        selectedTagCount={selectedTagCount}
        allFilterTagKeys={allFilterTagKeys}
        onResetAll={() => setSelectedTagKeys(new Set(allFilterTagKeys))}
        onClearAll={() => setSelectedTagKeys(new Set())}
        filteredTransactionCount={filteredYearTransactions.length}
        period={period}
        availableYears={availableYears}
        activeYear={activeYear}
        onChangePeriod={onChangePeriod}
        onSelectYear={onSelectYear}
        sortedTags={sortedTags}
        selectedTagKeys={selectedTagKeys}
        onToggleTagKey={toggleTagKey}
      />

      {/* Per-Tag Monthly Stacked Bar Charts (stacked by category inside each tag) */}
      <CategoryMonthlyStackedBarChart
        year={activeYear}
        periodLabel={effectiveLabel}
        monthSlots={slots}
        incomeRows={displayedIncomeRows}
        expenseRows={displayedExpenseRows}
        currency={currency}
        incomeHeading={`Income Tags by Month (${effectiveLabel})`}
        expenseHeading={`Expense Tags by Month (${effectiveLabel})`}
        emptyText={`No tag activity in ${effectiveLabel} matching your current filters.`}
        onSelectCategory={(row, mIdx) =>
          openCellDrillDown(row as TagMatrixRow, mIdx)
        }
        legendLimit={5}
      />

      {/* Tag-by-Month Matrix */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              {effectiveLabel} Tags Cashflow
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Tap any amount to drill down · Excluded transfers omitted
              {hasMultiTaggedTransactions
                ? " · Multi-tagged transactions appear under each tag"
                : ""}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={hideInactiveTags}
                onChange={(e) => setHideInactiveTags(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer"
              />
              <span>Active in {effectiveLabel} only</span>
            </label>
            <button
              type="button"
              onClick={toggleAllParents}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              {hasExpandedParents ? "Collapse categories" : "Expand categories"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 font-medium">
                <th className="sticky left-0 z-10 bg-slate-50 dark:bg-[#13191D] py-2 pl-3.5 pr-2 text-left min-w-[165px] border-r border-slate-200/70 dark:border-slate-800">
                  Tag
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
              <TagMatrixFlowSection
                variant="income"
                title="Income"
                emptyLabel={`No active income tags in ${effectiveLabel}.`}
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

              <TagMatrixFlowSection
                variant="expense"
                title="Expenses"
                emptyLabel={`No active expense tags in ${effectiveLabel}.`}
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

              <TagNetCashflowRow
                slots={slots}
                netMonthTotals={netMonthTotals}
                incomeMonthTotals={incomeMonthTotals}
                expenseMonthTotals={expenseMonthTotals}
                netCashflow={netCashflow}
                totalIncome={totalIncome}
                totalExpenses={totalExpenses}
                activeMonthCount={activeMonthCount}
                onOpenMonthFlowDrillDown={openMonthFlowDrillDown}
                fmt={fmt}
              />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TagFilterBar({
  isFilterExpanded,
  onToggleExpand,
  effectiveLabel,
  isAllTagsSelected,
  selectedTagCount,
  allFilterTagKeys,
  onResetAll,
  onClearAll,
  filteredTransactionCount,
  period,
  availableYears,
  activeYear,
  onChangePeriod,
  onSelectYear,
  sortedTags,
  selectedTagKeys,
  onToggleTagKey,
}: {
  isFilterExpanded: boolean;
  onToggleExpand: () => void;
  effectiveLabel: string;
  isAllTagsSelected: boolean;
  selectedTagCount: number;
  allFilterTagKeys: Set<string>;
  onResetAll: () => void;
  onClearAll: () => void;
  filteredTransactionCount: number;
  period?: ReportPeriod;
  availableYears: number[];
  activeYear: number;
  onChangePeriod?: (period: ReportPeriod) => void;
  onSelectYear: (year: number) => void;
  sortedTags: Tag[];
  selectedTagKeys: Set<string>;
  onToggleTagKey: (key: string) => void;
}) {
  return (
    <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isFilterExpanded}
          className="inline-flex items-center gap-2 text-left group cursor-pointer"
        >
          <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Filters
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {effectiveLabel} ·{" "}
            {isAllTagsSelected
              ? "All tags & untagged"
              : `${selectedTagCount}/${allFilterTagKeys.size} tags`}
          </span>
          <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
            {isFilterExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {!isAllTagsSelected && (
            <button
              type="button"
              onClick={onResetAll}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
            {filteredTransactionCount.toLocaleString()} transaction
            {filteredTransactionCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {isFilterExpanded && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5 bg-white dark:bg-[#161D22]">
          {period && onChangePeriod ? (
            <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800/80 space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Date Range
              </span>
              <ReportPeriodSelector
                period={period}
                availableYears={availableYears}
                onChangePeriod={onChangePeriod}
                ariaLabel="Select tags matrix date range"
              />
            </div>
          ) : (
            <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800/80 space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Year
              </span>
              <select
                aria-label="Select tags matrix year"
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tags
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                ({selectedTagCount}/{allFilterTagKeys.size} selected)
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={onResetAll}
                className="px-1.5 py-0.5 rounded font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                All
              </button>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={onClearAll}
                className="px-1.5 py-0.5 rounded font-medium text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {sortedTags.map((tag, idx) => {
              const isSelected = selectedTagKeys.has(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => onToggleTagKey(tag.id)}
                  className={`${filterButtonClass(isSelected ? "selected" : "unselected", true)} inline-flex items-center gap-1.5`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? "" : "opacity-45"}`}
                    style={{ backgroundColor: getTagColor(tag, idx) }}
                  />
                  <span className="truncate max-w-[160px]">{tag.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onToggleTagKey(UNTAGGED_FILTER_KEY)}
              className={`${filterButtonClass(
                selectedTagKeys.has(UNTAGGED_FILTER_KEY)
                  ? "selected"
                  : "unselected",
                true,
              )} inline-flex items-center gap-1.5`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 bg-slate-500 ${
                  selectedTagKeys.has(UNTAGGED_FILTER_KEY) ? "" : "opacity-45"
                }`}
              />
              <span>Untagged</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TagNetCashflowRow({
  slots,
  netMonthTotals,
  incomeMonthTotals,
  expenseMonthTotals,
  netCashflow,
  totalIncome,
  totalExpenses,
  activeMonthCount,
  onOpenMonthFlowDrillDown,
  fmt,
}: {
  slots: MonthSlot[];
  netMonthTotals: number[];
  incomeMonthTotals: number[];
  expenseMonthTotals: number[];
  netCashflow: number;
  totalIncome: number;
  totalExpenses: number;
  activeMonthCount: number;
  onOpenMonthFlowDrillDown: (
    flow: FlowType | "all",
    monthIdx: number | null,
    label: string,
  ) => void;
  fmt: (amount: number, showPlus?: boolean) => string;
}) {
  const netTone =
    netCashflow >= 0
      ? "text-blue-700 dark:text-blue-300"
      : "text-red-700 dark:text-red-400";
  const netGrandTone =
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
                onClick={() =>
                  onOpenMonthFlowDrillDown("all", mIdx, "Net Cashflow")
                }
                className="hover:underline cursor-pointer"
              >
                {fmt(val, true)}
              </button>
            )}
          </td>
        );
      })}
      <td
        className={`py-2.5 px-2.5 text-right font-mono tabular-nums bg-blue-100/60 dark:bg-blue-950/50 border-l-2 border-slate-300 dark:border-slate-700 whitespace-nowrap ${netTone}`}
      >
        {fmt(netCashflow / activeMonthCount, true)}
      </td>
      <td
        className={`py-2.5 pl-2.5 pr-3.5 text-right font-mono tabular-nums bg-blue-100 dark:bg-blue-950/70 border-l border-slate-200 dark:border-slate-700 ${netGrandTone}`}
      >
        {totalIncome > 0.004 || totalExpenses > 0.004 ? (
          <button
            type="button"
            onClick={() =>
              onOpenMonthFlowDrillDown("all", null, "Net Cashflow")
            }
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
