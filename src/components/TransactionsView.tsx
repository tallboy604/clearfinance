import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  CopyCheck,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Landmark,
  Plus,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AccountType,
  CategorizationRule,
  Category,
  Tag,
  Transaction,
  TransactionExportSettings,
} from "../types/finance";
import { analyzeRulesOnTransactions, prepareRules } from "../utils/categorizer";
import { getCurrencySymbol } from "../utils/chartHelpers";
import {
  getDefaultTxDateRange,
  getPresetPeriod,
  getSelectableYears,
  isValidYearMonth,
  parseYearMonth,
} from "../utils/dateRange";
import {
  buildCategoryDisplayNameMap,
  DEFAULT_TRANSACTIONS_PAGE_SIZE,
  normalizePageSize,
} from "../utils/defaults";
import {
  findDuplicateGroups,
  getDuplicateTransactionIds,
} from "../utils/duplicates";
import { compareTagsByName } from "../utils/tags";
import {
  exportTransactions,
  type TransactionExportFormat,
} from "../utils/transactionExport";
import {
  buildTxFilterHash,
  buildTxFilterSummary,
  computeTransactionTotals,
  filterAndSortTransactions,
  hasAdvancedUrlFilters,
  normalizeInitialTxFilters,
  resolveActiveDatePreset,
  type TxFlowFilter,
} from "../utils/transactionFilters";
import { findTransferPairs } from "../utils/transfers";
import type { TxSortField, TxUrlFilters } from "../utils/urlRouting";
import { DuplicateCheckModal } from "./DuplicateCheckModal";
import { PaginationControls } from "./PaginationControls";
import { TodoBadge } from "./TodoMarker";
import {
  TransactionsBulkActionBar,
  TransactionsFilterContent,
  TransactionsMobileList,
  TransactionsTotalsBar,
} from "./TransactionsSections";
import { TransactionsTable } from "./TransactionsTable";
import { TransferCheckModal } from "./TransferCheckModal";

interface TransactionsViewProps {
  transactions: Transaction[];
  categories: Category[];
  tags?: Tag[];
  rules?: CategorizationRule[];
  accounts: string[];
  accountTypes?: Record<string, AccountType>;
  currency: string;
  pageSize?: number;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onBulkCategorize: (txIds: string[], categoryId: string | null) => void;
  onBulkSetFlow: (txIds: string[], direction: "income" | "expense") => void;
  onBulkSetAccount: (txIds: string[], account: string) => void;
  onBulkSetNote: (txIds: string[], note: string) => void;
  onBulkUpdateTags?: (
    txIds: string[],
    tagIds: string[],
    mode: "add" | "replace" | "remove",
  ) => void;
  onCreateTag?: (name: string) => Tag;
  onBulkDelete: (txIds: string[]) => void;
  onEditTransaction: (tx: Transaction) => void;
  onAddTransaction: () => void;
  onOpenImport: () => void;
  onRunAutoCategorize: (
    scope?: { transactionIds: string[]; label: string } | null,
  ) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
  applicableRuleCount?: number;
  uncategorizedRuleMatchCount?: number;
  ignoredDuplicatePairs?: string[];
  onMarkNotDuplicates?: (pairKeys: string[]) => void;
  onDeleteTransaction?: (txId: string) => void;
  onUpdateTransactionNote?: (txId: string, notes: string) => void;
  exportSettings?: TransactionExportSettings;
  onOpenExportSettings?: () => void;
  initialFilters?: TxUrlFilters;
  onFilterChange?: (filters: TxUrlFilters) => void;
}

type SortField = TxSortField;

const PAGE_SIZE_FALLBACK = DEFAULT_TRANSACTIONS_PAGE_SIZE;

function buildAutoCategorizeTitle(params: {
  hasUncategorizedMatches: boolean;
  effectiveUncategorizedMatches: number;
  canApply: boolean;
  effectiveApplicable: number;
  hasActiveFilters: boolean;
}): string {
  const scopeSuffix = params.hasActiveFilters ? " in current filter" : "";
  if (params.hasUncategorizedMatches) {
    const plural = params.effectiveUncategorizedMatches === 1 ? "" : "es";
    return `Apply rules (${params.effectiveUncategorizedMatches.toLocaleString()} uncategorized match${plural}${scopeSuffix})`;
  }
  if (params.canApply) {
    const plural = params.effectiveApplicable === 1 ? "" : "s";
    return `Review ${params.effectiveApplicable.toLocaleString()} differing assignment${plural}${scopeSuffix} (no uncategorized matches)`;
  }
  return params.hasActiveFilters
    ? "No rules can be applied to the currently filtered transactions"
    : "No rules can be applied to current transactions";
}

function AutoCategorizeActionButton({
  effectiveApplicable,
  effectiveUncategorizedMatches,
  hasActiveFilters,
  onClick,
}: {
  effectiveApplicable: number;
  effectiveUncategorizedMatches: number;
  hasActiveFilters: boolean;
  onClick: () => void;
}) {
  const canApply = effectiveApplicable > 0;
  const hasUncategorizedMatches = effectiveUncategorizedMatches > 0;
  const suffix = hasUncategorizedMatches
    ? ` (${effectiveUncategorizedMatches})`
    : "";
  const stateClass = !canApply
    ? "text-slate-400 dark:text-slate-500 cursor-not-allowed"
    : hasUncategorizedMatches
      ? "text-blue-700 dark:text-blue-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs cursor-pointer"
      : "text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs cursor-pointer";
  const iconTone =
    canApply && !hasUncategorizedMatches
      ? "text-slate-500 dark:text-slate-400"
      : "";

  return (
    <button
      type="button"
      disabled={!canApply}
      onClick={onClick}
      aria-label={`Auto-Categorize${suffix}`}
      title={buildAutoCategorizeTitle({
        hasUncategorizedMatches,
        effectiveUncategorizedMatches,
        canApply,
        effectiveApplicable,
        hasActiveFilters,
      })}
      className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${stateClass}`}
    >
      <Sparkles className={`w-3.5 h-3.5 shrink-0 ${iconTone}`} />
      <span className="sm:hidden">Auto{suffix}</span>
      <span className="hidden sm:inline">Auto-Categorize{suffix}</span>
    </button>
  );
}

function DuplicateActionButton({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) {
  const hasDupes = count > 0;
  const suffix = hasDupes ? ` (${count})` : "";
  const plural = count === 1 ? "" : "s";
  const title = hasDupes
    ? `Review ${count} possible duplicate group${plural} (same date, amount, and account)`
    : "Check for duplicate transactions (same date, amount, and account)";
  const btnTone = hasDupes
    ? "text-amber-700 dark:text-amber-400 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs"
    : "text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs";
  const iconTone = hasDupes
    ? "text-amber-600 dark:text-amber-400"
    : "text-slate-500 dark:text-slate-400";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Duplicate Check${suffix}`}
      title={title}
      className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${btnTone}`}
    >
      <CopyCheck className={`w-3.5 h-3.5 shrink-0 ${iconTone}`} />
      <span className="sm:hidden">Dupes{suffix}</span>
      <span className="hidden sm:inline">Duplicates{suffix}</span>
    </button>
  );
}

function TransferActionButton({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) {
  const hasPairs = count > 0;
  const suffix = hasPairs ? ` (${count})` : "";
  const plural = count === 1 ? "" : "s";
  const title = hasPairs
    ? `Review ${count} possible transfer pair${plural} (same date, amount, opposite sign, different accounts)`
    : "Detect inter-account transfers to categorize as excluded";
  const btnTone = hasPairs
    ? "text-sky-700 dark:text-sky-400 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs"
    : "text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs";
  const iconTone = hasPairs
    ? "text-sky-600 dark:text-sky-400"
    : "text-slate-500 dark:text-slate-400";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Transfer Check${suffix}`}
      title={title}
      className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${btnTone}`}
    >
      <ArrowLeftRight className={`w-3.5 h-3.5 shrink-0 ${iconTone}`} />
      <span>Transfers{suffix}</span>
    </button>
  );
}

function ExportTransactionsMenu({
  menuRef,
  open,
  disabled,
  exportScope,
  filteredCount,
  totalCount,
  targetCount,
  onToggle,
  onChangeScope,
  onExport,
  onOpenSettings,
}: {
  menuRef: React.RefObject<HTMLDivElement | null>;
  open: boolean;
  disabled: boolean;
  exportScope: "filtered" | "all";
  filteredCount: number;
  totalCount: number;
  targetCount: number;
  onToggle: () => void;
  onChangeScope: (scope: "filtered" | "all") => void;
  onExport: (format: TransactionExportFormat) => void;
  onOpenSettings?: () => void;
}) {
  const scopeWord = exportScope === "all" ? "total" : "filtered";
  const targetPlural = targetCount === 1 ? "" : "s";
  const helperCopy =
    targetCount === 0
      ? "No filtered transactions — switch to All to export."
      : `Exporting ${targetCount.toLocaleString()} ${scopeWord} transaction${targetPlural}`;
  const activeTabClass =
    "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-2xs font-semibold";
  const inactiveTabClass =
    "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100";

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap disabled:opacity-40 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
        <span>Export</span>
        <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Export transactions"
          className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-60 bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-30"
        >
          <div className="px-2.5 pt-1 pb-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
            <fieldset
              aria-label="Transactions to export"
              className="grid grid-cols-2 gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200/70 dark:border-slate-800 m-0"
            >
              <button
                type="button"
                aria-pressed={exportScope === "filtered"}
                onClick={() => onChangeScope("filtered")}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  exportScope === "filtered" ? activeTabClass : inactiveTabClass
                }`}
              >
                Filtered ({filteredCount.toLocaleString()})
              </button>
              <button
                type="button"
                aria-pressed={exportScope === "all"}
                onClick={() => onChangeScope("all")}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  exportScope === "all" ? activeTabClass : inactiveTabClass
                }`}
              >
                All ({totalCount.toLocaleString()})
              </button>
            </fieldset>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
              {helperCopy}
            </p>
          </div>

          <button
            type="button"
            role="menuitem"
            disabled={targetCount === 0}
            onClick={() => onExport("csv")}
            className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Export CSV (.csv)</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={targetCount === 0}
            onClick={() => onExport("xlsx")}
            className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Export Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={targetCount === 0}
            onClick={() => onExport("ofx")}
            className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Export OFX (.ofx)</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={targetCount === 0}
            onClick={() => onExport("qfx")}
            className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Landmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Export QFX (.qfx)</span>
          </button>
          {onOpenSettings && (
            <>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <button
                type="button"
                role="menuitem"
                onClick={onOpenSettings}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Export settings…</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function FilterCountStatus({
  hasActiveFilters,
  isDateNarrowed,
  filteredCount,
  totalCount,
  uncategorizedCount,
  onFilterUncategorized,
}: {
  hasActiveFilters: boolean;
  isDateNarrowed: boolean;
  filteredCount: number;
  totalCount: number;
  uncategorizedCount: number;
  onFilterUncategorized: () => void;
}) {
  const countLabel =
    hasActiveFilters || isDateNarrowed
      ? `${filteredCount.toLocaleString()} of ${totalCount.toLocaleString()}`
      : `${totalCount.toLocaleString()} transaction${totalCount === 1 ? "" : "s"}`;

  return (
    <div className="flex items-baseline gap-1.5 font-mono tabular-nums text-[11px]">
      <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {countLabel}
      </span>
      {uncategorizedCount > 0 ? (
        <button
          type="button"
          onClick={onFilterUncategorized}
          className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer whitespace-nowrap"
          title="Filter to uncategorized transactions"
        >
          <TodoBadge label="Todo" compactOnMobile />
          <span>({uncategorizedCount.toLocaleString()} uncategorized)</span>
        </button>
      ) : (
        <span className="text-slate-400 dark:text-slate-500 whitespace-nowrap">
          (0 uncategorized)
        </span>
      )}
    </div>
  );
}

function resolveInitialTxFields(
  initialFilters: TxUrlFilters | undefined,
  defaultRange: { startYm: string; endYm: string },
) {
  return {
    search: initialFilters?.search ?? "",
    flowFilter: (initialFilters?.flowFilter ?? "all") as TxFlowFilter,
    categoryFilter: initialFilters?.categoryFilter ?? "__ALL__",
    tagFilter: initialFilters?.tagFilter ?? "__ALL__",
    startYm:
      initialFilters?.startYm !== undefined
        ? initialFilters.startYm
        : defaultRange.startYm,
    endYm:
      initialFilters?.endYm !== undefined
        ? initialFilters.endYm
        : defaultRange.endYm,
    accountFilter: initialFilters?.accountFilter ?? "all",
    minAmount: initialFilters?.minAmount ?? "",
    maxAmount: initialFilters?.maxAmount ?? "",
    sortField: (initialFilters?.sortField ?? "date") as SortField,
    sortAsc: initialFilters?.sortAsc ?? false,
    page: initialFilters?.page ?? 1,
  };
}

function computeSelectableYears(
  transactions: Transaction[],
  startYm: string,
  endYm: string,
): number[] {
  const txYears: number[] = [];
  for (const tx of transactions) {
    const y = Number(tx.date.slice(0, 4));
    if (Number.isFinite(y)) txYears.push(y);
  }
  const extra: number[] = [];
  const sParsed = parseYearMonth(startYm);
  const eParsed = parseYearMonth(endYm);
  if (sParsed) extra.push(sParsed.year);
  if (eParsed) extra.push(eParsed.year);
  return getSelectableYears(txYears, extra);
}

function computeAvailableAccounts(transactions: Transaction[]): string[] {
  const accts = new Set<string>();
  for (const tx of transactions) {
    if (tx.account) accts.add(tx.account);
  }
  return Array.from(accts).sort();
}

function countUncategorizedTransactions(transactions: Transaction[]): number {
  let count = 0;
  for (const t of transactions) {
    if (!t.categoryId) count += 1;
  }
  return count;
}

function TransactionsEmptyView({
  hasAnyTransactions,
  onOpenImport,
  onAddTransaction,
  onResetFilters,
}: {
  hasAnyTransactions: boolean;
  onOpenImport: () => void;
  onAddTransaction: () => void;
  onResetFilters: () => void;
}) {
  if (!hasAnyTransactions) {
    return (
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-4">
        <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
          No transactions yet
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Import CSV, Excel (.xlsx), bank OFX / QFX, or HomeBank (.xhb) files to
          organize your cashflow and populate your reports.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenImport}
            className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            Import Statement
          </button>
          <button
            type="button"
            onClick={onAddTransaction}
            className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Add Manually
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
        No transactions match your current filters
      </p>
      <button
        type="button"
        onClick={onResetFilters}
        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
      >
        Reset all filters
      </button>
    </div>
  );
}

export function TransactionsView({
  transactions,
  categories,
  tags = [],
  rules,
  accounts,
  accountTypes,
  currency,
  pageSize,
  onQuickCategorize,
  onBulkCategorize,
  onBulkSetFlow,
  onBulkSetAccount,
  onBulkSetNote,
  onBulkUpdateTags,
  onCreateTag,
  onBulkDelete,
  onEditTransaction,
  onAddTransaction,
  onOpenImport,
  onRunAutoCategorize,
  onApplyRuleForTransaction,
  onOpenRuleModal,
  applicableRuleCount,
  uncategorizedRuleMatchCount,
  ignoredDuplicatePairs = [],
  onMarkNotDuplicates,
  onDeleteTransaction,
  onUpdateTransactionNote,
  exportSettings,
  onOpenExportSettings,
  initialFilters,
  onFilterChange,
}: TransactionsViewProps) {
  const defaultRange = useMemo(() => getDefaultTxDateRange(), []);

  const [initial] = useState(() =>
    resolveInitialTxFields(initialFilters, defaultRange),
  );

  const [search, setSearch] = useState(initial.search);
  const [flowFilter, setFlowFilter] = useState<TxFlowFilter>(
    initial.flowFilter,
  );
  const [categoryFilter, setCategoryFilter] = useState<string>(
    initial.categoryFilter,
  );
  const [tagFilter, setTagFilter] = useState<string>(initial.tagFilter);
  const [startYm, setStartYm] = useState<string>(initial.startYm);
  const [endYm, setEndYm] = useState<string>(initial.endYm);
  const [accountFilter, setAccountFilter] = useState<string>(
    initial.accountFilter,
  );
  const [minAmount, setMinAmount] = useState<string>(initial.minAmount);
  const [maxAmount, setMaxAmount] = useState<string>(initial.maxAmount);
  const [sortField, setSortField] = useState<SortField>(initial.sortField);
  const [sortAsc, setSortAsc] = useState<boolean>(initial.sortAsc);
  const [page, setPage] = useState<number>(initial.page);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategoryId, setBulkCategoryId] = useState<string | null>(null);
  const [bulkFlowDirection, setBulkFlowDirection] = useState<
    "expense" | "income"
  >("expense");
  const [bulkAccountOption, setBulkAccountOption] = useState<string>("");
  const [bulkNewAccountName, setBulkNewAccountName] = useState<string>("");
  const [bulkNote, setBulkNote] = useState<string>("");
  const [bulkTagIds, setBulkTagIds] = useState<string[]>([]);
  const [bulkTagMode, setBulkTagMode] = useState<"add" | "replace" | "remove">(
    "add",
  );

  const [isFilterExpanded, setIsFilterExpanded] = useState(() =>
    hasAdvancedUrlFilters(initialFilters, defaultRange),
  );

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportScope, setExportScope] = useState<"filtered" | "all">(
    "filtered",
  );
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [editingCategoryTxId, setEditingCategoryTxId] = useState<string | null>(
    null,
  );
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const isFirstRender = useRef(true);
  const prevFilterHash = useRef("");
  const lastEmittedFiltersRef = useRef("");
  const lastEmittedFiltersObjRef = useRef<TxUrlFilters | null>(null);

  // Synchronize when external initialFilters change (e.g. popstate / Back button)
  useEffect(() => {
    if (!initialFilters || initialFilters === lastEmittedFiltersObjRef.current)
      return;
    const next = normalizeInitialTxFilters(initialFilters, defaultRange);
    prevFilterHash.current = buildTxFilterHash(next);
    setSearch(next.search);
    setFlowFilter(next.flowFilter);
    setCategoryFilter(next.categoryFilter);
    setTagFilter(next.tagFilter);
    setStartYm(next.startYm);
    setEndYm(next.endYm);
    setAccountFilter(next.accountFilter);
    setMinAmount(next.minAmount);
    setMaxAmount(next.maxAmount);
    setSortField(next.sortField);
    setSortAsc(next.sortAsc);
    setPage(next.page);
  }, [defaultRange, initialFilters]);

  // Reset page when user actively modifies any filter (excluding initial mount),
  // and emit current filters upward so URL query params stay synchronized without stale page echoes.
  useEffect(() => {
    const currentHash = buildTxFilterHash({
      search,
      flowFilter,
      categoryFilter,
      tagFilter,
      startYm,
      endYm,
      accountFilter,
      minAmount,
      maxAmount,
      sortField,
      sortAsc,
    });
    let effectivePage = page;

    if (isFirstRender.current) {
      isFirstRender.current = false;
      prevFilterHash.current = currentHash;
    } else if (prevFilterHash.current !== currentHash) {
      prevFilterHash.current = currentHash;
      effectivePage = 1;
      setPage((prev) => (prev === 1 ? prev : 1));
      setEditingCategoryTxId(null);
    }

    const filtersPayload: TxUrlFilters = {
      search,
      flowFilter,
      categoryFilter,
      tagFilter,
      startYm,
      endYm,
      accountFilter,
      minAmount,
      maxAmount,
      sortField,
      sortAsc,
      page: effectivePage,
    };
    const serialized = JSON.stringify(filtersPayload);
    if (lastEmittedFiltersRef.current !== serialized) {
      lastEmittedFiltersRef.current = serialized;
      lastEmittedFiltersObjRef.current = filtersPayload;
      onFilterChange?.(filtersPayload);
    }
  }, [
    search,
    flowFilter,
    categoryFilter,
    tagFilter,
    startYm,
    endYm,
    accountFilter,
    minAmount,
    maxAmount,
    sortField,
    sortAsc,
    page,
    onFilterChange,
  ]);

  useEffect(() => {
    if (page >= 0) {
      setEditingCategoryTxId(null);
    }
  }, [page]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportMenuOpen]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const categoryDisplayNameMap = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories],
  );

  const sortedTags = useMemo(() => [...tags].sort(compareTagsByName), [tags]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const currencySymbol = useMemo(() => getCurrencySymbol(currency), [currency]);

  const preparedRules = useMemo(
    () => (rules ? prepareRules(rules, categories) : []),
    [rules, categories],
  );

  const selectableYears = useMemo(
    () => computeSelectableYears(transactions, startYm, endYm),
    [transactions, startYm, endYm],
  );

  const availableAccounts = useMemo(
    () => computeAvailableAccounts(transactions),
    [transactions],
  );

  const uncategorizedCount = useMemo(
    () => countUncategorizedTransactions(transactions),
    [transactions],
  );

  const ignoredDuplicatePairSet = useMemo(
    () => new Set(ignoredDuplicatePairs),
    [ignoredDuplicatePairs],
  );

  const duplicateGroups = useMemo(
    () =>
      findDuplicateGroups(transactions, ignoredDuplicatePairSet, categories),
    [transactions, ignoredDuplicatePairSet, categories],
  );

  const duplicateIds = useMemo(
    () => getDuplicateTransactionIds(duplicateGroups),
    [duplicateGroups],
  );

  const transferPairs = useMemo(
    () => findTransferPairs(transactions, categories),
    [transactions, categories],
  );

  const filteredTransactions = useMemo(
    () =>
      filterAndSortTransactions(
        transactions,
        {
          search,
          flowFilter,
          categoryFilter,
          tagFilter,
          startYm,
          endYm,
          accountFilter,
          minAmount,
          maxAmount,
          sortField,
          sortAsc,
        },
        {
          categories,
          categoryMap,
          categoryDisplayNameMap,
          tagMap,
          duplicateIds,
        },
      ),
    [
      transactions,
      search,
      startYm,
      endYm,
      accountFilter,
      minAmount,
      maxAmount,
      flowFilter,
      categoryFilter,
      tagFilter,
      sortField,
      sortAsc,
      categories,
      categoryMap,
      categoryDisplayNameMap,
      tagMap,
      duplicateIds,
    ],
  );

  const isDefaultDateRange =
    startYm === defaultRange.startYm && endYm === defaultRange.endYm;

  const isDateNarrowed = isValidYearMonth(startYm) || isValidYearMonth(endYm);

  const hasMinFilter = minAmount.trim() !== "";
  const hasMaxFilter = maxAmount.trim() !== "";

  const hasNonDateFilters =
    search.trim() !== "" ||
    flowFilter !== "all" ||
    categoryFilter !== "__ALL__" ||
    tagFilter !== "__ALL__" ||
    accountFilter !== "all" ||
    hasMinFilter ||
    hasMaxFilter;

  const hasActiveFilters = hasNonDateFilters || !isDefaultDateRange;

  const filteredRuleAnalysis = useMemo(() => {
    if (!rules) return null;
    if (
      !hasNonDateFilters &&
      !isDateNarrowed &&
      applicableRuleCount !== undefined &&
      uncategorizedRuleMatchCount !== undefined
    ) {
      return null;
    }
    return analyzeRulesOnTransactions(filteredTransactions, rules, categories);
  }, [
    filteredTransactions,
    rules,
    categories,
    hasNonDateFilters,
    isDateNarrowed,
    applicableRuleCount,
    uncategorizedRuleMatchCount,
  ]);

  const filteredTotals = useMemo(
    () => computeTransactionTotals(filteredTransactions),
    [filteredTransactions],
  );

  const selectedTotals = useMemo(
    () => computeTransactionTotals(transactions, selectedIds),
    [transactions, selectedIds],
  );

  const filterSummary = useMemo(
    () =>
      buildTxFilterSummary({
        startYm,
        endYm,
        search,
        accountFilter,
        categoryFilter,
        categoryDisplayNameMap,
        tagFilter,
        tagMap,
        flowFilter,
        minAmount,
        maxAmount,
        currencySymbol,
      }),
    [
      startYm,
      endYm,
      search,
      accountFilter,
      categoryFilter,
      categoryDisplayNameMap,
      tagFilter,
      tagMap,
      flowFilter,
      minAmount,
      maxAmount,
      currencySymbol,
    ],
  );

  const handleResetFilters = () => {
    setSearch("");
    setFlowFilter("all");
    setCategoryFilter("__ALL__");
    setTagFilter("__ALL__");
    setStartYm(defaultRange.startYm);
    setEndYm(defaultRange.endYm);
    setAccountFilter("all");
    setMinAmount("");
    setMaxAmount("");
  };

  const handleSortColumn = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(
        field === "description" || field === "account" || field === "category",
      );
    }
  };

  const last12Range = useMemo(() => getPresetPeriod("last-12"), []);
  const ytdRange = useMemo(() => getPresetPeriod("ytd"), []);
  const lastYearRange = useMemo(
    () => getPresetPeriod("last-calendar-year"),
    [],
  );

  const activeDatePreset = useMemo(
    () =>
      resolveActiveDatePreset(
        startYm,
        endYm,
        last12Range,
        ytdRange,
        lastYearRange,
      ),
    [startYm, endYm, last12Range, ytdRange, lastYearRange],
  );

  const effectivePageSize = normalizePageSize(pageSize ?? PAGE_SIZE_FALLBACK);
  const totalPages = Math.max(
    1,
    Math.ceil(filteredTransactions.length / effectivePageSize),
  );
  const safePage = Math.min(Math.max(1, page), totalPages);

  const displayedSlice = useMemo(() => {
    const start = (safePage - 1) * effectivePageSize;
    return filteredTransactions.slice(start, start + effectivePageSize);
  }, [filteredTransactions, safePage, effectivePageSize]);

  const allPageSelected =
    displayedSlice.length > 0 &&
    displayedSlice.every((t) => selectedIds.has(t.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const t of displayedSlice) next.delete(t.id);
      } else {
        for (const t of displayedSlice) next.add(t.id);
      }
      return next;
    });
  };

  const selectAllMatching = () => {
    setSelectedIds(new Set(filteredTransactions.map((t) => t.id)));
  };

  const exportTargetTransactions =
    exportScope === "all" ? transactions : filteredTransactions;

  const handleExportFormat = (format: TransactionExportFormat) => {
    const target = exportScope === "all" ? transactions : filteredTransactions;
    setExportMenuOpen(false);
    if (target.length === 0) return;
    exportTransactions(
      target,
      {
        categories,
        tags,
        currency,
        accountTypes,
        exportSettings,
      },
      format,
    );
  };

  return (
    <div className="space-y-3">
      {/* Toolbar Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight shrink-0">
          Transactions
        </h1>

        <fieldset
          aria-label="Transaction actions"
          className="flex flex-wrap lg:inline-flex lg:flex-nowrap items-center gap-1 lg:gap-0.5 w-full lg:w-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 m-0"
        >
          <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
            Actions
          </span>
          <span
            aria-hidden="true"
            className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
          />

          <AutoCategorizeActionButton
            effectiveApplicable={
              filteredRuleAnalysis
                ? filteredRuleAnalysis.applicableCount
                : (applicableRuleCount ?? uncategorizedCount)
            }
            effectiveUncategorizedMatches={
              filteredRuleAnalysis
                ? filteredRuleAnalysis.uncategorizedMatches.length
                : (uncategorizedRuleMatchCount ??
                  applicableRuleCount ??
                  uncategorizedCount)
            }
            hasActiveFilters={hasActiveFilters}
            onClick={() =>
              onRunAutoCategorize(
                hasActiveFilters
                  ? {
                      transactionIds: filteredTransactions.map((t) => t.id),
                      label: filterSummary,
                    }
                  : null,
              )
            }
          />

          <DuplicateActionButton
            count={duplicateGroups.length}
            onClick={() => setDuplicateModalOpen(true)}
          />

          <TransferActionButton
            count={transferPairs.length}
            onClick={() => setTransferModalOpen(true)}
          />

          <ExportTransactionsMenu
            menuRef={exportMenuRef}
            open={exportMenuOpen}
            disabled={transactions.length === 0}
            exportScope={exportScope}
            filteredCount={filteredTransactions.length}
            totalCount={transactions.length}
            targetCount={exportTargetTransactions.length}
            onToggle={() =>
              setExportMenuOpen((prev) => {
                if (!prev) setExportScope("filtered");
                return !prev;
              })
            }
            onChangeScope={setExportScope}
            onExport={handleExportFormat}
            onOpenSettings={
              onOpenExportSettings
                ? () => {
                    setExportMenuOpen(false);
                    onOpenExportSettings();
                  }
                : undefined
            }
          />

          <button
            type="button"
            onClick={onOpenImport}
            aria-label="Import CSV / XLSX / OFX / QFX / XHB"
            title="Import CSV / XLSX / OFX / QFX / XHB"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Import</span>
          </button>

          <button
            type="button"
            onClick={onAddTransaction}
            aria-label="Add Entry"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer sm:ml-0.5"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add Entry</span>
          </button>
        </fieldset>
      </div>

      {/* Collapsible Filters matching Reports Filter style */}
      <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {/* Collapsible Header Bar */}
        <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsFilterExpanded((prev) => !prev)}
            aria-expanded={isFilterExpanded}
            className="inline-flex items-center gap-2 text-left group cursor-pointer min-w-0"
          >
            <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0">
              Filters
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-[240px] sm:max-w-md">
              {filterSummary}
            </span>
            <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors shrink-0">
              {isFilterExpanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}

            <FilterCountStatus
              hasActiveFilters={hasActiveFilters}
              isDateNarrowed={isDateNarrowed}
              filteredCount={filteredTransactions.length}
              totalCount={transactions.length}
              uncategorizedCount={uncategorizedCount}
              onFilterUncategorized={() => {
                setFlowFilter("uncategorized");
                setIsFilterExpanded(true);
              }}
            />
          </div>
        </div>

        {/* Expandable Filter Content */}
        {isFilterExpanded && (
          <TransactionsFilterContent
            startYm={startYm}
            endYm={endYm}
            activeDatePreset={activeDatePreset}
            last12Range={last12Range}
            ytdRange={ytdRange}
            lastYearRange={lastYearRange}
            selectableYears={selectableYears}
            search={search}
            accountFilter={accountFilter}
            availableAccounts={availableAccounts}
            categories={categories}
            categoryFilter={categoryFilter}
            tagFilter={tagFilter}
            sortedTags={sortedTags}
            flowFilter={flowFilter}
            currencySymbol={currencySymbol}
            minAmount={minAmount}
            maxAmount={maxAmount}
            sortField={sortField}
            sortAsc={sortAsc}
            onChangeStartYm={setStartYm}
            onChangeEndYm={setEndYm}
            onChangeSearch={setSearch}
            onChangeAccountFilter={setAccountFilter}
            onChangeCategoryFilter={setCategoryFilter}
            onChangeTagFilter={setTagFilter}
            onChangeFlowFilter={setFlowFilter}
            onChangeMinAmount={setMinAmount}
            onChangeMaxAmount={setMaxAmount}
            onChangeSort={(f, asc) => {
              setSortField(f);
              setSortAsc(asc);
            }}
          />
        )}
      </div>

      {transactions.length > 0 && filteredTransactions.length > 0 && (
        <TransactionsTotalsBar
          filteredCount={filteredTransactions.length}
          totals={filteredTotals}
          currency={currency}
        />
      )}

      {selectedIds.size > 0 && (
        <TransactionsBulkActionBar
          selectedCount={selectedIds.size}
          filteredCount={filteredTransactions.length}
          selectedTotals={selectedTotals}
          currency={currency}
          categories={categories}
          accounts={accounts}
          availableAccounts={availableAccounts}
          tags={tags}
          bulkCategoryId={bulkCategoryId}
          bulkFlowDirection={bulkFlowDirection}
          bulkAccountOption={bulkAccountOption}
          bulkNewAccountName={bulkNewAccountName}
          bulkNote={bulkNote}
          bulkTagIds={bulkTagIds}
          bulkTagMode={bulkTagMode}
          onSelectAllMatching={selectAllMatching}
          onClearSelection={() => setSelectedIds(new Set())}
          onBulkDelete={() => {
            onBulkDelete(Array.from(selectedIds));
            setSelectedIds(new Set());
          }}
          onChangeBulkCategory={setBulkCategoryId}
          onApplyBulkCategory={() =>
            onBulkCategorize(Array.from(selectedIds), bulkCategoryId)
          }
          onChangeBulkFlow={setBulkFlowDirection}
          onApplyBulkFlow={() =>
            onBulkSetFlow(Array.from(selectedIds), bulkFlowDirection)
          }
          onChangeBulkAccountOption={setBulkAccountOption}
          onChangeBulkNewAccountName={setBulkNewAccountName}
          onApplyBulkAccount={(resolved) =>
            onBulkSetAccount(Array.from(selectedIds), resolved)
          }
          onChangeBulkNote={setBulkNote}
          onApplyBulkNote={() =>
            onBulkSetNote(Array.from(selectedIds), bulkNote)
          }
          onChangeBulkTagMode={setBulkTagMode}
          onChangeBulkTagIds={setBulkTagIds}
          onCreateTag={onCreateTag}
          onApplyBulkTags={
            onBulkUpdateTags
              ? () => {
                  onBulkUpdateTags(
                    Array.from(selectedIds),
                    bulkTagIds,
                    bulkTagMode,
                  );
                  setBulkTagIds([]);
                }
              : undefined
          }
        />
      )}

      {/* Empty State */}
      {transactions.length === 0 || filteredTransactions.length === 0 ? (
        <TransactionsEmptyView
          hasAnyTransactions={transactions.length > 0}
          onOpenImport={onOpenImport}
          onAddTransaction={onAddTransaction}
          onResetFilters={handleResetFilters}
        />
      ) : (
        <>
          {/* Desktop Table View */}
          <TransactionsTable
            transactions={displayedSlice}
            categories={categories}
            tagMap={tagMap}
            categoryMap={categoryMap}
            categoryDisplayNameMap={categoryDisplayNameMap}
            accountTypes={accountTypes}
            currency={currency}
            sortField={sortField}
            sortAsc={sortAsc}
            onSortColumn={handleSortColumn}
            selectedIds={selectedIds}
            allPageSelected={allPageSelected}
            onToggleSelect={toggleSelect}
            onToggleSelectPage={toggleSelectPage}
            editingCategoryTxId={editingCategoryTxId}
            onStartEditCategory={setEditingCategoryTxId}
            onCancelEditCategory={() => setEditingCategoryTxId(null)}
            onQuickCategorize={onQuickCategorize}
            onEditTransaction={onEditTransaction}
            preparedRules={preparedRules}
            onOpenRuleModal={onOpenRuleModal}
            onApplyRuleForTransaction={onApplyRuleForTransaction}
          />

          <TransactionsMobileList
            transactions={displayedSlice}
            categories={categories}
            categoryMap={categoryMap}
            categoryDisplayNameMap={categoryDisplayNameMap}
            tagMap={tagMap}
            accountTypes={accountTypes}
            currency={currency}
            sortField={sortField}
            sortAsc={sortAsc}
            allPageSelected={allPageSelected}
            selectedIds={selectedIds}
            editingCategoryTxId={editingCategoryTxId}
            preparedRules={preparedRules}
            onToggleSelectPage={toggleSelectPage}
            onChangeSort={(f, asc) => {
              setSortField(f);
              setSortAsc(asc);
            }}
            onStartEditCategory={setEditingCategoryTxId}
            onCancelEditCategory={() => setEditingCategoryTxId(null)}
            onQuickCategorize={onQuickCategorize}
            onEditTransaction={onEditTransaction}
            onOpenRuleModal={onOpenRuleModal}
            onApplyRuleForTransaction={onApplyRuleForTransaction}
            onToggleSelect={toggleSelect}
          />

          {/* Pagination Footer */}
          <PaginationControls
            page={safePage}
            totalPages={totalPages}
            pageSize={effectivePageSize}
            totalItems={filteredTransactions.length}
            onPageChange={setPage}
          />
        </>
      )}

      <DuplicateCheckModal
        open={duplicateModalOpen}
        onClose={() => setDuplicateModalOpen(false)}
        groups={duplicateGroups}
        categories={categories}
        categoryDisplayNameMap={categoryDisplayNameMap}
        accountTypes={accountTypes}
        currency={currency}
        onMarkNotDuplicates={(pairKeys) => onMarkNotDuplicates?.(pairKeys)}
        onDeleteTransaction={(txId) => onDeleteTransaction?.(txId)}
        onUpdateTransactionNote={(txId, notes) =>
          onUpdateTransactionNote?.(txId, notes)
        }
        onQuickCategorize={onQuickCategorize}
        onEditTransaction={onEditTransaction}
      />

      <TransferCheckModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        pairs={transferPairs}
        categories={categories}
        categoryDisplayNameMap={categoryDisplayNameMap}
        accountTypes={accountTypes}
        currency={currency}
        onCategorizeTransactions={(txIds, categoryId) =>
          onBulkCategorize(txIds, categoryId)
        }
      />
    </div>
  );
}
