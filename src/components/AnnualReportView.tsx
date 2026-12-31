import {
  BarChart3,
  Check,
  GitCompare,
  Landmark,
  Table2,
  Tags,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import type {
  AccountType,
  CategorizationRule,
  Category,
  DrillDownContext,
  FlowType,
  Tag,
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
import { buildCategoryDisplayNameMap, formatCurrency } from "../utils/defaults";
import { exportOverviewPdf } from "../utils/reportPdfExport";
import { compareIsoDateDesc } from "../utils/sortHelpers";
import {
  downloadCsvRows,
  serializeDelimitedRows,
} from "../utils/tabularExport";
import { getTransactionTagIds } from "../utils/tags";
import { AccountSummaryView } from "./AccountSummaryView";
import {
  AnnualOverviewFilterButtons,
  UNCATEGORIZED_FILTER_ID,
  UNTAGGED_TAG_FILTER_ID,
} from "./AnnualOverviewFilterButtons";
import { CashflowMatrixView } from "./CashflowMatrixView";
import { CategoryAveragesComparisonView } from "./CategoryAveragesComparisonView";
import { CategoryPieChart } from "./CategoryPieChart";
import { KeepAliveTabs } from "./KeepAliveTabs";
import { OverviewLargestTransactions } from "./OverviewLargestTransactions";
import { OverviewMonthlyStackedBarChart } from "./OverviewMonthlyStackedBarChart";
import { ReportActionsBar } from "./ReportActionsBar";
import { ReportEmptyState } from "./ReportEmptyState";
import { SubpageTabs } from "./SubpageTabs";
import { TagsCashflowView } from "./TagsCashflowView";
import { TodoBadge } from "./TodoMarker";

export type ReportSubTab =
  "overview" | "category-month" | "tag-month" | "account-month" | "comparison";

const REPORT_TABS = [
  {
    id: "overview" as const,
    label: "Overview",
    shortLabel: "Overview",
    icon: BarChart3,
    getDescription: (label: string) =>
      `Overview, KPIs & largest transactions (${label})`,
  },
  {
    id: "category-month" as const,
    label: "Category Cashflow",
    shortLabel: "Categories",
    icon: Table2,
    getDescription: (label: string) =>
      `Category cashflow across months (${label})`,
  },
  {
    id: "tag-month" as const,
    label: "Tags Cashflow",
    shortLabel: "Tags",
    icon: Tags,
    getDescription: (label: string) => `Tag cashflow across months (${label})`,
  },
  {
    id: "account-month" as const,
    label: "Account Cashflow",
    shortLabel: "Accounts",
    icon: Landmark,
    getDescription: (label: string) =>
      `Account cashflow across months (${label})`,
  },
  {
    id: "comparison" as const,
    label: "YoY Comparison",
    shortLabel: "YoY",
    icon: GitCompare,
    getDescription: (yearLabel: string) =>
      `Year-over-year category comparison for ${yearLabel}`,
  },
] as const;

interface AnnualReportViewProps {
  yearTransactions: Transaction[];
  periodTransactions?: Transaction[];
  transactionsByYear: Map<number, Transaction[]>;
  allAccounts: string[];
  closedAccounts?: string[];
  accountTypes?: Record<string, AccountType>;
  hasTransactions: boolean;
  availableYears: number[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
  reportPeriod?: ReportPeriod;
  onChangeReportPeriod?: (period: ReportPeriod) => void;
  categories: Category[];
  tags?: Tag[];
  rules?: CategorizationRule[];
  currency: string;
  onDrillDown: (context: DrillDownContext) => void;
  onOpenImport: () => void;
  onGoToUncategorized: () => void;
  onGoToTagsSettings?: () => void;
  onEditTransaction?: (tx: Transaction) => void;
  onQuickCategorize?: (txId: string, categoryId: string | null) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
  reportSubTab?: ReportSubTab;
  onSelectReportSubTab?: (tab: ReportSubTab) => void;
  comparisonPriorYear?: number;
  comparisonAmountMode?: "monthly" | "annual";
  onComparisonSettingsChange?: (settings: {
    priorYear?: number;
    amountMode?: "monthly" | "annual";
  }) => void;
  showInspectTodo?: boolean;
  onMarkInspected?: () => void;
}

function setsHaveSameMembers(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

function reconcileSelectedTagIds(
  prev: Set<string>,
  allTagKeys: Set<string>,
): Set<string> {
  if (prev.size === 0 && allTagKeys.size > 0) {
    return new Set(allTagKeys);
  }
  if (prev.size >= allTagKeys.size - 1) {
    return setsHaveSameMembers(prev, allTagKeys) ? prev : new Set(allTagKeys);
  }
  let changed = false;
  const next = new Set<string>();
  for (const k of prev) {
    if (allTagKeys.has(k)) {
      next.add(k);
    } else {
      changed = true;
    }
  }
  return changed ? next : prev;
}

function collectLargeFlowTransactions(
  overviewTransactions: Transaction[],
  categoryMap: Map<string, Category>,
  includeExcludedLarge: boolean,
  minLargeThreshold: number,
) {
  const inc: Transaction[] = [];
  const exp: Transaction[] = [];

  for (let i = 0; i < overviewTransactions.length; i += 1) {
    const tx = overviewTransactions[i];
    const absAmt = Math.abs(tx.amount);
    const passesThreshold =
      minLargeThreshold > 0 ? absAmt > minLargeThreshold : absAmt > 0;
    if (!passesThreshold) continue;

    const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
    if (!includeExcludedLarge && cat?.type === "excluded") continue;

    if (
      tx.amount > 0 &&
      (!cat || cat.type === "income" || cat.type === "excluded")
    ) {
      inc.push(tx);
    } else if (
      tx.amount < 0 &&
      (!cat || cat.type === "expense" || cat.type === "excluded")
    ) {
      exp.push(tx);
    }
  }

  const byLargest = (a: Transaction, b: Transaction) =>
    Math.abs(b.amount) - Math.abs(a.amount) ||
    compareIsoDateDesc(a.date, b.date);

  inc.sort(byLargest);
  exp.sort(byLargest);

  return {
    topIncomeTransactions: inc,
    topExpenseTransactions: exp,
  };
}

interface AnnualReportKpiStripProps {
  activePeriodLabel: string;
  monthSlots: MonthSlot[];
  selectedMonthsArray: number[];
  effectiveActiveMonthCount: number;
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  savingsRate: string;
  incomeTxCount: number;
  expenseTxCount: number;
  netTxCount: number;
  fmt: (amount: number, showPlus?: boolean) => string;
  onDrillDownFlow: (
    flow: FlowType | "all",
    monthIdx: number | null,
    label: string,
  ) => void;
}

function AnnualReportKpiStrip({
  activePeriodLabel,
  monthSlots,
  selectedMonthsArray,
  effectiveActiveMonthCount,
  totalIncome,
  totalExpenses,
  netCashflow,
  savingsRate,
  incomeTxCount,
  expenseTxCount,
  netTxCount,
  fmt,
  onDrillDownFlow,
}: AnnualReportKpiStripProps) {
  const singleMonthLabel =
    selectedMonthsArray.length === 1
      ? (monthSlots[selectedMonthsArray[0]]?.fullLabel ?? "")
      : null;

  return (
    <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
      <button
        type="button"
        onClick={() =>
          onDrillDownFlow("income", null, `${activePeriodLabel} Income`)
        }
        className="min-w-0 text-left bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 hover:border-blue-500/50 transition-colors"
      >
        <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          Total Income
        </p>
        <p className="mt-0.5 font-mono tabular-nums text-[13px] sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 truncate">
          {fmt(totalIncome)}
        </p>
        <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 font-mono tabular-nums truncate">
          {singleMonthLabel ??
            `${fmt(totalIncome / effectiveActiveMonthCount)} / mo avg`}
        </p>
        <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 font-mono tabular-nums truncate">
          {incomeTxCount.toLocaleString()} <span className="sm:hidden">tx</span>
          <span className="hidden sm:inline">
            transaction{incomeTxCount === 1 ? "" : "s"}
          </span>
        </p>
      </button>

      <button
        type="button"
        onClick={() =>
          onDrillDownFlow("expense", null, `${activePeriodLabel} Expenses`)
        }
        className="min-w-0 text-left bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 hover:border-blue-500/50 transition-colors"
      >
        <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          Total Expenses
        </p>
        <p className="mt-0.5 font-mono tabular-nums text-[13px] sm:text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
          {fmt(totalExpenses)}
        </p>
        <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 font-mono tabular-nums truncate">
          {singleMonthLabel ??
            `${fmt(totalExpenses / effectiveActiveMonthCount)} / mo avg`}
        </p>
        <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 font-mono tabular-nums truncate">
          {expenseTxCount.toLocaleString()}{" "}
          <span className="sm:hidden">tx</span>
          <span className="hidden sm:inline">
            transaction{expenseTxCount === 1 ? "" : "s"}
          </span>
        </p>
      </button>

      <div className="min-w-0 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5">
        <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          Net Cashflow
        </p>
        <p
          className={`mt-0.5 font-mono tabular-nums text-[13px] sm:text-xl font-bold truncate ${
            netCashflow >= 0
              ? "text-blue-600 dark:text-blue-400"
              : "text-red-600 dark:text-red-400"
          }`}
        >
          {fmt(netCashflow, true)}
        </p>
        <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 font-mono tabular-nums truncate">
          {savingsRate}% net savings rate
        </p>
        <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 font-mono tabular-nums truncate">
          {netTxCount.toLocaleString()} <span className="sm:hidden">tx</span>
          <span className="hidden sm:inline">
            transaction{netTxCount === 1 ? "" : "s"}
          </span>
        </p>
      </div>
    </div>
  );
}

export function AnnualReportView({
  yearTransactions,
  periodTransactions,
  transactionsByYear,
  allAccounts,
  closedAccounts = [],
  accountTypes = {},
  hasTransactions,
  availableYears,
  selectedYear,
  onSelectYear,
  reportPeriod,
  onChangeReportPeriod,
  categories,
  tags = [],
  rules,
  currency,
  onDrillDown,
  onOpenImport,
  onGoToUncategorized,
  onGoToTagsSettings,
  onEditTransaction,
  onQuickCategorize,
  onApplyRuleForTransaction,
  onOpenRuleModal,
  reportSubTab,
  onSelectReportSubTab,
  comparisonPriorYear,
  comparisonAmountMode,
  onComparisonSettingsChange,
  showInspectTodo = false,
  onMarkInspected,
}: AnnualReportViewProps) {
  const [internalSubTab, setInternalSubTab] =
    useState<ReportSubTab>("overview");
  const currentSubTab = reportSubTab ?? internalSubTab;
  const setSubTab = onSelectReportSubTab ?? setInternalSubTab;

  const activeYear = selectedYear;
  const effectivePeriod = useMemo<ReportPeriod>(
    () => reportPeriod ?? { startYm: `${activeYear}-01`, monthCount: 12 },
    [reportPeriod, activeYear],
  );
  const monthSlots = useMemo<MonthSlot[]>(
    () => getMonthSlots(effectivePeriod),
    [effectivePeriod],
  );
  const periodLabel = useMemo(
    () => formatPeriodLabel(effectivePeriod),
    [effectivePeriod],
  );
  const periodSlug = useMemo(
    () => formatPeriodFileSlug(effectivePeriod),
    [effectivePeriod],
  );
  const effectivePeriodTransactions = periodTransactions ?? yearTransactions;

  const ymToSlot = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < monthSlots.length; i += 1) {
      map.set(monthSlots[i].ym, i);
    }
    return map;
  }, [monthSlots]);

  const [selectedCategoryIds, setSelectedCategoryIds] = useState<Set<string>>(
    () => {
      const ids = new Set<string>(categories.map((c) => c.id));
      ids.add(UNCATEGORIZED_FILTER_ID);
      return ids;
    },
  );
  const allTagKeys = useMemo(() => {
    const ids = new Set<string>(tags.map((t) => t.id));
    ids.add(UNTAGGED_TAG_FILTER_ID);
    return ids;
  }, [tags]);
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(
    () => new Set(allTagKeys),
  );
  const [selectedMonths, setSelectedMonths] = useState<Set<number>>(
    () => new Set(monthSlots.map((_, idx) => idx)),
  );
  const [minAmountInput, setMinAmountInput] = useState<string>("500");
  const [includeExcludedLarge, setIncludeExcludedLarge] = useState(false);
  const { copied: copiedTsv, copyText } = useCopyToClipboard();

  // Reset selected month slots whenever the active period window changes
  useEffect(() => {
    void effectivePeriod.startYm;
    void effectivePeriod.monthCount;
    setSelectedMonths(
      new Set(Array.from({ length: monthSlots.length }, (_, idx) => idx)),
    );
  }, [effectivePeriod.startYm, effectivePeriod.monthCount, monthSlots.length]);

  useEffect(() => {
    setSelectedCategoryIds((prev) => {
      if (prev.size === 0 && categories.length > 0) {
        const next = new Set<string>(categories.map((c) => c.id));
        next.add(UNCATEGORIZED_FILTER_ID);
        return next;
      }
      return prev;
    });
  }, [categories]);

  useEffect(() => {
    setSelectedTagIds((prev) => reconcileSelectedTagIds(prev, allTagKeys));
  }, [allTagKeys]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const categoryDisplayNames = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories],
  );

  const hasExcludedInFilter = useMemo(() => {
    for (const id of selectedCategoryIds) {
      if (id === UNCATEGORIZED_FILTER_ID) continue;
      if (categoryMap.get(id)?.type === "excluded") return true;
    }
    return false;
  }, [selectedCategoryIds, categoryMap]);

  const isAllCategoriesSelected = useMemo(
    () => selectedCategoryIds.size >= categories.length + 1,
    [selectedCategoryIds, categories.length],
  );

  const isAllTagsSelected = useMemo(() => {
    for (const key of allTagKeys) {
      if (!selectedTagIds.has(key)) return false;
    }
    return true;
  }, [allTagKeys, selectedTagIds]);

  const selectedMonthsArray = useMemo(
    () =>
      Array.from(selectedMonths)
        .filter((i) => i >= 0 && i < monthSlots.length)
        .sort((a, b) => a - b),
    [selectedMonths, monthSlots.length],
  );

  const isAllMonthsSelected = selectedMonthsArray.length >= monthSlots.length;

  const categoryFilteredTransactions = useMemo(() => {
    if (isAllCategoriesSelected) return effectivePeriodTransactions;
    if (selectedCategoryIds.size === 0) return [];
    return effectivePeriodTransactions.filter((tx) => {
      if (!tx.categoryId) {
        return selectedCategoryIds.has(UNCATEGORIZED_FILTER_ID);
      }
      return selectedCategoryIds.has(tx.categoryId);
    });
  }, [
    effectivePeriodTransactions,
    isAllCategoriesSelected,
    selectedCategoryIds,
  ]);

  const tagFilteredTransactions = useMemo(() => {
    if (isAllTagsSelected || tags.length === 0)
      return categoryFilteredTransactions;
    if (selectedTagIds.size === 0) return [];
    const includeUntagged = selectedTagIds.has(UNTAGGED_TAG_FILTER_ID);
    return categoryFilteredTransactions.filter((tx) => {
      const txTagIds = getTransactionTagIds(tx);
      if (txTagIds.length === 0) return includeUntagged;
      return txTagIds.some((id) => selectedTagIds.has(id));
    });
  }, [
    categoryFilteredTransactions,
    isAllTagsSelected,
    tags.length,
    selectedTagIds,
  ]);

  const overviewTransactions = useMemo(() => {
    if (isAllMonthsSelected) return tagFilteredTransactions;
    if (selectedMonthsArray.length === 0) return [];
    return tagFilteredTransactions.filter((tx) => {
      const slotIdx = ymToSlot.get(tx.date.slice(0, 7));
      return slotIdx !== undefined && selectedMonths.has(slotIdx);
    });
  }, [
    tagFilteredTransactions,
    isAllMonthsSelected,
    selectedMonthsArray.length,
    ymToSlot,
    selectedMonths,
  ]);

  const annualCashflow = useMemo(
    () =>
      computeAnnualCashflow(tagFilteredTransactions, categories, monthSlots),
    [tagFilteredTransactions, categories, monthSlots],
  );
  const {
    incomeRows: yearCatIncomeRows,
    expenseRows: yearCatExpenseRows,
    incomeMonthTotals,
    expenseMonthTotals,
    netMonthTotals,
  } = annualCashflow;

  const overviewUncategorizedCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < overviewTransactions.length; i += 1) {
      if (!overviewTransactions[i].categoryId) count += 1;
    }
    return count;
  }, [overviewTransactions]);

  const {
    totalIncome,
    totalExpenses,
    netCashflow,
    activeMonthCount,
    topIncomeCategories,
    topExpenseCategories,
  } = useMemo(
    () =>
      overviewTransactions === tagFilteredTransactions
        ? annualCashflow
        : computeAnnualCashflow(overviewTransactions, categories, monthSlots),
    [
      annualCashflow,
      categories,
      monthSlots,
      overviewTransactions,
      tagFilteredTransactions,
    ],
  );

  const incomeTxCount = useMemo(
    () => topIncomeCategories.reduce((sum, r) => sum + r.txCount, 0),
    [topIncomeCategories],
  );

  const expenseTxCount = useMemo(
    () => topExpenseCategories.reduce((sum, r) => sum + r.txCount, 0),
    [topExpenseCategories],
  );

  const netTxCount = incomeTxCount + expenseTxCount;

  const effectiveActiveMonthCount =
    selectedMonthsArray.length > 0
      ? selectedMonthsArray.length
      : activeMonthCount;

  const minLargeThreshold = useMemo(() => {
    const trimmed = minAmountInput.trim();
    if (!trimmed) return 0;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [minAmountInput]);

  const { topIncomeTransactions, topExpenseTransactions } = useMemo(
    () =>
      collectLargeFlowTransactions(
        overviewTransactions,
        categoryMap,
        includeExcludedLarge,
        minLargeThreshold,
      ),
    [
      overviewTransactions,
      categoryMap,
      includeExcludedLarge,
      minLargeThreshold,
    ],
  );

  const savingsRate =
    totalIncome > 0 ? ((netCashflow / totalIncome) * 100).toFixed(1) : "0.0";

  const fmt = (amount: number, showPlus = false) =>
    formatCurrency(amount, currency, { wholeDollars: true, showPlus });

  const activePeriodLabel = useMemo(() => {
    if (
      selectedMonthsArray.length === 0 ||
      selectedMonthsArray.length >= monthSlots.length
    ) {
      return periodLabel;
    }
    if (selectedMonthsArray.length === 1) {
      return monthSlots[selectedMonthsArray[0]]?.fullLabel ?? periodLabel;
    }
    if (selectedMonthsArray.length <= 3) {
      return selectedMonthsArray
        .map((i) => monthSlots[i]?.shortLabel ?? "")
        .join(", ");
    }
    return `${selectedMonthsArray.length} months (${periodLabel})`;
  }, [selectedMonthsArray, monthSlots, periodLabel]);

  const activeTagFilterIds = useMemo(
    () =>
      !isAllTagsSelected && tags.length > 0
        ? Array.from(selectedTagIds).map((id) =>
            id === UNTAGGED_TAG_FILTER_ID ? "untagged" : id,
          )
        : undefined,
    [isAllTagsSelected, tags.length, selectedTagIds],
  );

  const buildPeriodDrillFilter = (monthIdx: number | null) => {
    const slot =
      monthIdx !== null
        ? monthSlots[monthIdx]
        : selectedMonthsArray.length === 1
          ? monthSlots[selectedMonthsArray[0]]
          : undefined;
    if (slot) {
      return {
        subtitle: slot.fullLabel,
        year: slot.year as number | "all",
        month: slot.monthIdx,
        startYm: undefined,
        endYm: undefined,
        yms: undefined,
      };
    }
    if (!isAllMonthsSelected && selectedMonthsArray.length > 1) {
      return {
        subtitle: activePeriodLabel,
        year: "all" as const,
        month: null,
        startYm: undefined,
        endYm: undefined,
        yms: selectedMonthsArray
          .map((i) => monthSlots[i]?.ym)
          .filter(Boolean) as string[],
      };
    }
    return {
      subtitle: activePeriodLabel,
      year: "all" as const,
      month: null,
      startYm: monthSlots[0]?.ym,
      endYm: monthSlots[monthSlots.length - 1]?.ym,
      yms: undefined,
    };
  };

  const openCellDrillDown = (row: MatrixRow, monthIdx: number | null) => {
    const periodFilter = buildPeriodDrillFilter(monthIdx);
    onDrillDown({
      title: row.name,
      subtitle: periodFilter.subtitle,
      year: periodFilter.year,
      month: periodFilter.month,
      startYm: periodFilter.startYm,
      endYm: periodFilter.endYm,
      yms: periodFilter.yms,
      categoryId: row.isUncategorized ? "uncategorized" : row.id,
      includeChildren: row.isParent,
      tagIds: activeTagFilterIds,
      flowType: row.isUncategorized ? row.flow : "all",
    });
  };

  const openMonthFlowDrillDown = (
    flow: FlowType | "all",
    monthIdx: number | null,
    label: string,
  ) => {
    const periodFilter = buildPeriodDrillFilter(monthIdx);
    const multiCatIds =
      selectedCategoryIds.size > 0
        ? Array.from(selectedCategoryIds).map((id) =>
            id === UNCATEGORIZED_FILTER_ID ? "uncategorized" : id,
          )
        : undefined;

    onDrillDown({
      title: label,
      subtitle: periodFilter.subtitle,
      year: periodFilter.year,
      month: periodFilter.month,
      startYm: periodFilter.startYm,
      endYm: periodFilter.endYm,
      yms: periodFilter.yms,
      categoryIds: multiCatIds,
      includeChildren: Boolean(multiCatIds && multiCatIds.length > 0),
      tagIds: activeTagFilterIds,
      flowType: flow,
    });
  };

  const buildOverviewExportRows = (): Array<Array<string | number>> => [
    ["Section", "Label", "Amount", "Details"],
    [
      "Summary",
      "Period",
      activePeriodLabel,
      `${effectiveActiveMonthCount} active mo`,
    ],
    [
      "Summary",
      "Total Income",
      totalIncome.toFixed(2),
      `${(totalIncome / effectiveActiveMonthCount).toFixed(2)} / mo avg`,
    ],
    [
      "Summary",
      "Total Expenses",
      totalExpenses.toFixed(2),
      `${(totalExpenses / effectiveActiveMonthCount).toFixed(2)} / mo avg`,
    ],
    [
      "Summary",
      "Net Cashflow",
      netCashflow.toFixed(2),
      `${savingsRate}% savings rate`,
    ],
    [],
    ["Monthly Totals", "Month", "Income", "Expenses", "Net"],
    ...monthSlots.map((slot, idx) => [
      "Monthly Totals",
      slot.shortLabel,
      (incomeMonthTotals[idx] ?? 0).toFixed(2),
      (expenseMonthTotals[idx] ?? 0).toFixed(2),
      (netMonthTotals[idx] ?? 0).toFixed(2),
    ]),
    [
      "Monthly Totals",
      "Total",
      totalIncome.toFixed(2),
      totalExpenses.toFixed(2),
      netCashflow.toFixed(2),
    ],
    [],
    ["Income by Category", "Category", "Amount", "Monthly Avg"],
    ...topIncomeCategories.map((r) => [
      "Income by Category",
      r.name,
      r.yearTotal.toFixed(2),
      (r.yearTotal / effectiveActiveMonthCount).toFixed(2),
    ]),
    [],
    ["Expenses by Category", "Category", "Amount", "Monthly Avg"],
    ...topExpenseCategories.map((r) => [
      "Expenses by Category",
      r.name,
      r.yearTotal.toFixed(2),
      (r.yearTotal / effectiveActiveMonthCount).toFixed(2),
    ]),
  ];

  const handleCopyTsv = () => {
    void copyText(serializeDelimitedRows(buildOverviewExportRows(), "\t"));
  };

  const handleDownloadCsv = () => {
    downloadCsvRows(
      buildOverviewExportRows(),
      `overview-report-${periodSlug}.csv`,
    );
  };

  const handleExportPdf = () => {
    const selectedCategoryNames = Array.from(selectedCategoryIds).map((id) =>
      id === UNCATEGORIZED_FILTER_ID
        ? "Uncategorized"
        : (categoryDisplayNames.get(id) ?? categoryMap.get(id)?.name ?? id),
    );

    exportOverviewPdf({
      year: activeYear,
      periodLabel,
      monthSlots,
      currency,
      totalIncome,
      totalExpenses,
      netCashflow,
      activeMonthCount: effectiveActiveMonthCount,
      selectedMonths,
      selectedCategoryIds,
      totalCategoryCount: categories.length + 1,
      selectedCategoryNames,
      incomeMonthTotals,
      expenseMonthTotals,
      netMonthTotals,
      topIncomeCategories: topIncomeCategories.map((r) => ({
        name: r.name,
        total: r.yearTotal,
      })),
      topExpenseCategories: topExpenseCategories.map((r) => ({
        name: r.name,
        total: r.yearTotal,
      })),
      largestIncomeTxs: topIncomeTransactions,
      largestExpenseTxs: topExpenseTransactions,
      minAmount: minLargeThreshold,
      includeExcludedLarge,
      categoryNameMap: categoryDisplayNames,
    });
  };

  const activeTabMeta =
    REPORT_TABS.find((tab) => tab.id === currentSubTab) ?? REPORT_TABS[0];

  if (!hasTransactions) {
    return (
      <ReportEmptyState
        heading="Annual Cashflow Report"
        subheading="Monthly income, expenses, and spending breakdown"
        promptTitle="Import your statements to build your annual report"
        promptDescription="Once you import CSV, Excel (.xlsx), OFX, QFX, or HomeBank (.xhb) files, your monthly category totals, charts, and drill-down breakdowns appear here automatically."
        ctaLabel="Import Statement"
        onOpenImport={onOpenImport}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Reports
        </h1>
        <SubpageTabs
          ariaLabel="Select report view"
          tabs={REPORT_TABS}
          activeId={currentSubTab}
          onSelect={setSubTab}
        />
      </div>

      {/* Active Report Name & Description */}
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
          {activeTabMeta.label}
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {activeTabMeta.getDescription(
            currentSubTab === "comparison" ? String(activeYear) : periodLabel,
          )}
        </span>
      </div>

      {showInspectTodo && onMarkInspected && (
        <div className="bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <TodoBadge label="Todo" title="Inspect cashflow reports" />
            <p className="text-xs text-slate-700 dark:text-slate-200">
              Inspect Overview KPIs, Category Cashflow, Tags Cashflow, and
              Account Cashflow—click any amount or bar to drill down into
              transactions.
            </p>
          </div>
          <button
            type="button"
            onClick={onMarkInspected}
            className="min-h-[30px] px-3 py-1 rounded-lg bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-amber-300/80 dark:border-amber-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Mark reports inspected</span>
          </button>
        </div>
      )}

      <KeepAliveTabs
        active={currentSubTab}
        renderers={{
          overview: () => (
            <div className="space-y-3">
              <ReportActionsBar
                year={activeYear}
                availableYears={availableYears}
                hideScopeSelector
                yearAriaLabel="Select overview report date range"
                transactionCount={overviewTransactions.length}
                uncategorizedCount={overviewUncategorizedCount}
                onGoToUncategorized={onGoToUncategorized}
                summary={<span>{activePeriodLabel}</span>}
                copiedTsv={copiedTsv}
                onCopyTsv={handleCopyTsv}
                onExportCsv={handleDownloadCsv}
                onExportPdf={handleExportPdf}
              />

              <AnnualOverviewFilterButtons
                monthSlots={monthSlots}
                reportPeriod={reportPeriod}
                onChangeReportPeriod={onChangeReportPeriod}
                availableYears={availableYears}
                periodLabel={periodLabel}
                categories={categories}
                selectedCategoryIds={selectedCategoryIds}
                onChangeCategoryIds={setSelectedCategoryIds}
                tags={tags}
                selectedTagIds={selectedTagIds}
                onChangeTagIds={setSelectedTagIds}
                selectedMonths={selectedMonths}
                onChangeMonths={setSelectedMonths}
                transactionCount={overviewTransactions.length}
                hasExcludedInFilter={hasExcludedInFilter}
              />

              <AnnualReportKpiStrip
                activePeriodLabel={activePeriodLabel}
                monthSlots={monthSlots}
                selectedMonthsArray={selectedMonthsArray}
                effectiveActiveMonthCount={effectiveActiveMonthCount}
                totalIncome={totalIncome}
                totalExpenses={totalExpenses}
                netCashflow={netCashflow}
                savingsRate={savingsRate}
                incomeTxCount={incomeTxCount}
                expenseTxCount={expenseTxCount}
                netTxCount={netTxCount}
                fmt={fmt}
                onDrillDownFlow={openMonthFlowDrillDown}
              />

              {/* Income & Expense Top-Level Category Pie Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <CategoryPieChart
                  title="Income by Category"
                  subtitle={`Top-level income distribution in ${activePeriodLabel} · Click slice to inspect`}
                  rows={topIncomeCategories}
                  total={totalIncome}
                  currency={currency}
                  emptyText={`No categorized income in ${activePeriodLabel} yet.`}
                  palette="income"
                  onSelectCategory={(row) => openCellDrillDown(row, null)}
                />
                <CategoryPieChart
                  title="Expenses by Category"
                  subtitle={`Top-level expense distribution in ${activePeriodLabel} · Click slice to inspect`}
                  rows={topExpenseCategories}
                  total={totalExpenses}
                  currency={currency}
                  emptyText={`No categorized expenses in ${activePeriodLabel} yet.`}
                  palette="expense"
                  onSelectCategory={(row) => openCellDrillDown(row, null)}
                />
              </div>

              {/* Income and Expenses by Month */}
              <OverviewMonthlyStackedBarChart
                year={activeYear}
                periodLabel={periodLabel}
                monthSlots={monthSlots}
                incomeRows={yearCatIncomeRows}
                expenseRows={yearCatExpenseRows}
                currency={currency}
                selectedMonths={selectedMonths}
                onSelectCategory={(row, mIdx) => openCellDrillDown(row, mIdx)}
              />

              <OverviewLargestTransactions
                activePeriodLabel={activePeriodLabel}
                currency={currency}
                minAmountInput={minAmountInput}
                onChangeMinAmountInput={setMinAmountInput}
                minLargeThreshold={minLargeThreshold}
                includeExcludedLarge={includeExcludedLarge}
                onChangeIncludeExcludedLarge={setIncludeExcludedLarge}
                topIncomeTransactions={topIncomeTransactions}
                topExpenseTransactions={topExpenseTransactions}
                categories={categories}
                tags={tags}
                rules={rules}
                categoryMap={categoryMap}
                categoryDisplayNames={categoryDisplayNames}
                onQuickCategorize={onQuickCategorize}
                onEditTransaction={onEditTransaction}
                onApplyRuleForTransaction={onApplyRuleForTransaction}
                onOpenRuleModal={onOpenRuleModal}
              />
            </div>
          ),
          "category-month": () => (
            <CashflowMatrixView
              yearTransactions={effectivePeriodTransactions}
              hasTransactions={hasTransactions}
              availableYears={availableYears}
              selectedYear={activeYear}
              onSelectYear={onSelectYear}
              period={reportPeriod}
              onChangePeriod={onChangeReportPeriod}
              monthSlots={monthSlots}
              periodLabel={periodLabel}
              periodSlug={periodSlug}
              categories={categories}
              currency={currency}
              onDrillDown={onDrillDown}
              onOpenImport={onOpenImport}
              onGoToUncategorized={onGoToUncategorized}
              hideTitle={true}
            />
          ),
          "tag-month": () => (
            <TagsCashflowView
              yearTransactions={effectivePeriodTransactions}
              hasTransactions={hasTransactions}
              availableYears={availableYears}
              selectedYear={activeYear}
              onSelectYear={onSelectYear}
              period={reportPeriod}
              onChangePeriod={onChangeReportPeriod}
              monthSlots={monthSlots}
              periodLabel={periodLabel}
              periodSlug={periodSlug}
              tags={tags}
              categories={categories}
              currency={currency}
              onDrillDown={onDrillDown}
              onOpenImport={onOpenImport}
              onGoToUncategorized={onGoToUncategorized}
              onGoToTagsSettings={onGoToTagsSettings}
              hideTitle={true}
            />
          ),
          "account-month": () => (
            <AccountSummaryView
              yearTransactions={effectivePeriodTransactions}
              allAccounts={allAccounts}
              closedAccounts={closedAccounts}
              accountTypes={accountTypes}
              categories={categories}
              hasTransactions={hasTransactions}
              availableYears={availableYears}
              selectedYear={activeYear}
              onSelectYear={onSelectYear}
              period={reportPeriod}
              onChangePeriod={onChangeReportPeriod}
              monthSlots={monthSlots}
              periodLabel={periodLabel}
              periodSlug={periodSlug}
              currency={currency}
              onDrillDown={onDrillDown}
              onOpenImport={onOpenImport}
              onGoToUncategorized={onGoToUncategorized}
              hideTitle={true}
            />
          ),
          comparison: () => (
            <CategoryAveragesComparisonView
              transactionsByYear={transactionsByYear}
              availableYears={availableYears}
              selectedYear={activeYear}
              onSelectYear={onSelectYear}
              categories={categories}
              currency={currency}
              onDrillDown={onDrillDown}
              onOpenImport={onOpenImport}
              onGoToUncategorized={onGoToUncategorized}
              initialPriorYear={comparisonPriorYear}
              initialAmountMode={comparisonAmountMode}
              onComparisonSettingsChange={onComparisonSettingsChange}
            />
          ),
        }}
      />
    </div>
  );
}
