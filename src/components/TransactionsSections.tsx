import { ArrowDownUp, CheckSquare, Search, Square, Trash2 } from "lucide-react";
import type {
  AccountType,
  CategorizationRule,
  Category,
  Tag,
  Transaction,
} from "../types/finance";
import {
  findAllMatchingRulesForTransaction,
  getTransactionRuleMatchStatus,
  type PreparedRule,
} from "../utils/categorizer";
import {
  getPeriodEndYm,
  type getPresetPeriod,
  isValidYearMonth,
  parseYearMonth,
  toYearMonth,
} from "../utils/dateRange";
import { formatCurrency, MONTH_NAMES } from "../utils/defaults";
import type { TxFlowFilter } from "../utils/transactionFilters";
import type { TxSortField } from "../utils/urlRouting";
import { CategorySelect } from "./CategorySelect";
import { NumericInput } from "./NumericInput";
import { TagPicker } from "./TagPicker";
import { TransactionRowItem } from "./TransactionRowItem";

const DATE_PRESETS = [
  ["last-12", "Last 12 months", "Last 12m"],
  ["ytd", "Year to date", "YTD"],
  ["last-calendar-year", "Last calendar year", "Last year"],
  ["all", "All dates", "All"],
] as const;

const BULK_TAG_MODES = [
  ["add", "Add"],
  ["replace", "Replace"],
  ["remove", "Remove"],
] as const;

function parseSortValue(raw: string): [TxSortField, boolean] {
  const [f, dir] = raw.split(":") as [TxSortField, "asc" | "desc"];
  return [f, dir === "asc"];
}

function getBulkTagPlaceholder(mode: "add" | "replace" | "remove"): string {
  if (mode === "replace") return "Select tags (empty clears all)…";
  if (mode === "remove") return "Select tags to remove…";
  return "Select or create tags to add…";
}

function YearMonthBoundSelect({
  prefix,
  monthLabel,
  yearLabel,
  parsed,
  fallbackYear,
  fallbackMonthIdx,
  selectableYears,
  onSelectYm,
}: {
  prefix: string;
  monthLabel: string;
  yearLabel: string;
  parsed: ReturnType<typeof parseYearMonth>;
  fallbackYear: number;
  fallbackMonthIdx: number;
  selectableYears: number[];
  onSelectYm: (ym: string) => void;
}) {
  return (
    <div className="inline-flex items-center bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
      <span className="pl-2 pr-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
        {prefix}
      </span>
      <select
        aria-label={monthLabel}
        value={parsed ? String(parsed.monthIdx) : ""}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            onSelectYm("");
            return;
          }
          onSelectYm(toYearMonth(parsed?.year ?? fallbackYear, Number(val)));
        }}
        className="min-h-[32px] bg-transparent pl-0.5 pr-1 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
      >
        <option value="" className="bg-white dark:bg-[#1B2329]">
          Any
        </option>
        {MONTH_NAMES.map((m, idx) => (
          <option
            key={m}
            value={String(idx)}
            className="bg-white dark:bg-[#1B2329]"
          >
            {m}
          </option>
        ))}
      </select>
      <span
        className="w-px h-4 bg-slate-200 dark:bg-slate-700"
        aria-hidden="true"
      />
      <select
        aria-label={yearLabel}
        value={parsed ? String(parsed.year) : ""}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            onSelectYm("");
            return;
          }
          onSelectYm(
            toYearMonth(Number(val), parsed?.monthIdx ?? fallbackMonthIdx),
          );
        }}
        className="min-h-[32px] bg-transparent pl-1.5 pr-2 py-1 text-xs font-medium font-mono tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
      >
        <option value="" className="bg-white dark:bg-[#1B2329]">
          Any
        </option>
        {selectableYears.map((y) => (
          <option
            key={y}
            value={String(y)}
            className="bg-white dark:bg-[#1B2329]"
          >
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TransactionsFilterContent(props: {
  startYm: string;
  endYm: string;
  activeDatePreset: "all" | "last-12" | "ytd" | "last-calendar-year" | null;
  last12Range: ReturnType<typeof getPresetPeriod>;
  ytdRange: ReturnType<typeof getPresetPeriod>;
  lastYearRange: ReturnType<typeof getPresetPeriod>;
  selectableYears: number[];
  search: string;
  accountFilter: string;
  availableAccounts: string[];
  categories: Category[];
  categoryFilter: string;
  tagFilter: string;
  sortedTags: Tag[];
  flowFilter: TxFlowFilter;
  currencySymbol: string;
  minAmount: string;
  maxAmount: string;
  sortField: TxSortField;
  sortAsc: boolean;
  onChangeStartYm: (ym: string) => void;
  onChangeEndYm: (ym: string) => void;
  onChangeSearch: (q: string) => void;
  onChangeAccountFilter: (acct: string) => void;
  onChangeCategoryFilter: (cat: string) => void;
  onChangeTagFilter: (tag: string) => void;
  onChangeFlowFilter: (flow: TxFlowFilter) => void;
  onChangeMinAmount: (val: string) => void;
  onChangeMaxAmount: (val: string) => void;
  onChangeSort: (field: TxSortField, asc: boolean) => void;
}) {
  const startParsed = parseYearMonth(props.startYm);
  const endParsed = parseYearMonth(props.endYm);
  const fallbackYear = props.selectableYears[0] ?? new Date().getFullYear();

  const applyPreset = (
    presetId: "all" | "last-12" | "ytd" | "last-calendar-year",
  ) => {
    if (presetId === "all") {
      props.onChangeStartYm("");
      props.onChangeEndYm("");
      return;
    }
    const rangeMap = {
      "last-12": props.last12Range,
      ytd: props.ytdRange,
      "last-calendar-year": props.lastYearRange,
    };
    const p = rangeMap[presetId];
    props.onChangeStartYm(p.startYm);
    props.onChangeEndYm(getPeriodEndYm(p));
  };

  const handleSelectStart = (next: string) => {
    props.onChangeStartYm(next);
    if (next && isValidYearMonth(props.endYm) && next > props.endYm) {
      props.onChangeEndYm(next);
    }
  };

  const handleSelectEnd = (next: string) => {
    props.onChangeEndYm(next);
    if (next && isValidYearMonth(props.startYm) && next < props.startYm) {
      props.onChangeStartYm(next);
    }
  };

  return (
    <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5 bg-white dark:bg-[#161D22]">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg">
          {DATE_PRESETS.map(([presetId, label, shortLabel]) => {
            const isActive = props.activeDatePreset === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => applyPreset(presetId)}
                aria-pressed={isActive}
                className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <span className="sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <YearMonthBoundSelect
            prefix="From"
            monthLabel="Start month"
            yearLabel="Start year"
            parsed={startParsed}
            fallbackYear={fallbackYear}
            fallbackMonthIdx={0}
            selectableYears={props.selectableYears}
            onSelectYm={handleSelectStart}
          />
          <span className="text-slate-400 text-xs" aria-hidden="true">
            →
          </span>
          <YearMonthBoundSelect
            prefix="To"
            monthLabel="End month"
            yearLabel="End year"
            parsed={endParsed}
            fallbackYear={fallbackYear}
            fallbackMonthIdx={11}
            selectableYears={props.selectableYears}
            onSelectYm={handleSelectEnd}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
        <div className="md:col-span-5 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={props.search}
            onChange={(e) => props.onChangeSearch(e.target.value)}
            placeholder="Search description, account, tag, or notes…"
            className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </div>

        <div className="md:col-span-7 flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Filter by account"
            value={props.accountFilter}
            onChange={(e) => props.onChangeAccountFilter(e.target.value)}
            className="min-h-[36px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[180px]"
          >
            <option value="all">All accounts</option>
            {props.availableAccounts.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <CategorySelect
            categories={props.categories}
            value={props.categoryFilter}
            onChange={(val) =>
              props.onChangeCategoryFilter(val === null ? "" : val)
            }
            includeAllOption
            allLabel="All categories"
            className="min-h-[36px] text-xs py-1.5 bg-slate-50 dark:bg-[#1B2329] max-w-[200px]"
            ariaLabel="Filter by category"
          />

          <select
            aria-label="Filter by tag"
            value={props.tagFilter}
            onChange={(e) => props.onChangeTagFilter(e.target.value)}
            className="min-h-[36px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[160px]"
          >
            <option value="__ALL__">All tags</option>
            <option value="__TAGGED__">Any tag</option>
            <option value="__UNTAGGED__">Untagged</option>
            {props.sortedTags.map((t) => (
              <option key={t.id} value={t.id}>
                #{t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by transaction type"
            value={props.flowFilter}
            onChange={(e) =>
              props.onChangeFlowFilter(e.target.value as TxFlowFilter)
            }
            className="min-h-[36px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
            <option value="uncategorized">Uncategorized</option>
            <option value="duplicates">Duplicates</option>
            <option value="excluded">Excluded</option>
          </select>

          <div className="flex items-center gap-1.5">
            <div className="relative inline-flex items-center">
              <span className="absolute left-2.5 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
                {props.currencySymbol}
              </span>
              <NumericInput
                min={0}
                step="any"
                allowEmpty
                ariaLabel="Minimum transaction amount"
                placeholder="Min amt"
                value={
                  props.minAmount.trim() === "" ? null : Number(props.minAmount)
                }
                onChange={(val) => props.onChangeMinAmount(String(val))}
                onEmpty={() => props.onChangeMinAmount("")}
                className="w-24 sm:w-28"
                inputClassName="min-h-[36px] pl-6 pr-2 py-1.5 bg-slate-50 dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 rounded-xl text-xs placeholder-slate-400"
              />
            </div>
            <span
              className="text-xs text-slate-400 select-none"
              aria-hidden="true"
            >
              –
            </span>
            <div className="relative inline-flex items-center">
              <span className="absolute left-2.5 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
                {props.currencySymbol}
              </span>
              <NumericInput
                min={0}
                step="any"
                allowEmpty
                ariaLabel="Maximum transaction amount"
                placeholder="Max amt"
                value={
                  props.maxAmount.trim() === "" ? null : Number(props.maxAmount)
                }
                onChange={(val) => props.onChangeMaxAmount(String(val))}
                onEmpty={() => props.onChangeMaxAmount("")}
                className="w-24 sm:w-28"
                inputClassName="min-h-[36px] pl-6 pr-2 py-1.5 bg-slate-50 dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 rounded-xl text-xs placeholder-slate-400"
              />
            </div>
          </div>
        </div>

        <div className="flex lg:hidden items-center gap-1.5 text-xs">
          <ArrowDownUp className="w-3.5 h-3.5 text-slate-400" />
          <select
            aria-label="Sort transactions"
            value={`${props.sortField}:${props.sortAsc ? "asc" : "desc"}`}
            onChange={(e) => {
              const [f, asc] = parseSortValue(e.target.value);
              props.onChangeSort(f, asc);
            }}
            className="bg-transparent text-slate-700 dark:text-slate-300 font-medium py-1"
          >
            <option value="date:desc">Newest first</option>
            <option value="date:asc">Oldest first</option>
            <option value="amount:asc">Amount (lowest)</option>
            <option value="amount:desc">Amount (highest)</option>
            <option value="description:asc">Description (A–Z)</option>
            <option value="account:asc">Account (A–Z)</option>
            <option value="account:desc">Account (Z–A)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

export function TransactionsTotalsBar({
  filteredCount,
  totals,
  currency,
}: {
  filteredCount: number;
  totals: { credits: number; debits: number; net: number };
  currency: string;
}) {
  const netTone =
    totals.net >= 0
      ? "text-slate-900 dark:text-slate-100"
      : "text-rose-600 dark:text-rose-400";
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        Filtered ({filteredCount.toLocaleString()})
      </span>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
            Credits
          </span>
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totals.credits, currency, {
              showPlus: totals.credits > 0,
            })}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
            Debits
          </span>
          <span className="font-semibold text-rose-600 dark:text-rose-400">
            {formatCurrency(totals.debits, currency)}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
            Net
          </span>
          <span className={`font-bold ${netTone}`}>
            {formatCurrency(totals.net, currency, {
              showPlus: totals.net > 0,
            })}
          </span>
        </span>
      </div>
    </div>
  );
}

export function TransactionsBulkActionBar(props: {
  selectedCount: number;
  filteredCount: number;
  selectedTotals: { credits: number; debits: number; net: number };
  currency: string;
  categories: Category[];
  accounts: string[];
  availableAccounts: string[];
  tags: Tag[];
  bulkCategoryId: string | null;
  bulkFlowDirection: "expense" | "income";
  bulkAccountOption: string;
  bulkNewAccountName: string;
  bulkNote: string;
  bulkTagIds: string[];
  bulkTagMode: "add" | "replace" | "remove";
  onSelectAllMatching: () => void;
  onClearSelection: () => void;
  onBulkDelete: () => void;
  onChangeBulkCategory: (id: string | null) => void;
  onApplyBulkCategory: () => void;
  onChangeBulkFlow: (dir: "expense" | "income") => void;
  onApplyBulkFlow: () => void;
  onChangeBulkAccountOption: (val: string) => void;
  onChangeBulkNewAccountName: (val: string) => void;
  onApplyBulkAccount: (account: string) => void;
  onChangeBulkNote: (val: string) => void;
  onApplyBulkNote: () => void;
  onChangeBulkTagMode: (mode: "add" | "replace" | "remove") => void;
  onChangeBulkTagIds: (ids: string[]) => void;
  onCreateTag?: (name: string) => Tag;
  onApplyBulkTags?: () => void;
}) {
  const accountOptions =
    props.accounts.length > 0 ? props.accounts : props.availableAccounts;
  const resolvedAccount =
    props.bulkAccountOption === "__new__"
      ? props.bulkNewAccountName.trim()
      : props.bulkAccountOption.trim();
  const netTone =
    props.selectedTotals.net >= 0
      ? "text-blue-950 dark:text-blue-100"
      : "text-rose-700 dark:text-rose-400";

  return (
    <div className="bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-xs font-semibold text-blue-900 dark:text-blue-200">
            {props.selectedCount.toLocaleString()} selected
          </span>
          {props.selectedCount < props.filteredCount && (
            <button
              type="button"
              onClick={props.onSelectAllMatching}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Select all {props.filteredCount.toLocaleString()} matching
            </button>
          )}
          <span className="hidden sm:inline text-blue-300 dark:text-blue-700">
            |
          </span>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-mono tabular-nums">
            <span className="inline-flex items-center gap-1">
              <span className="font-sans text-[11px] text-blue-900/70 dark:text-blue-200/70">
                Credits
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(props.selectedTotals.credits, props.currency, {
                  showPlus: props.selectedTotals.credits > 0,
                })}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="font-sans text-[11px] text-blue-900/70 dark:text-blue-200/70">
                Debits
              </span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                {formatCurrency(props.selectedTotals.debits, props.currency)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="font-sans text-[11px] text-blue-900/70 dark:text-blue-200/70">
                Net
              </span>
              <span className={`font-bold ${netTone}`}>
                {formatCurrency(props.selectedTotals.net, props.currency, {
                  showPlus: props.selectedTotals.net > 0,
                })}
              </span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={props.onBulkDelete}
            className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
          <button
            type="button"
            onClick={props.onClearSelection}
            className="min-h-[32px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:underline px-2"
          >
            Clear selection
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-2.5 border-t border-blue-200/70 dark:border-blue-800/70">
        <div className="space-y-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
            Category
          </span>
          <div className="flex items-center gap-1.5">
            <CategorySelect
              categories={props.categories}
              value={props.bulkCategoryId}
              onChange={props.onChangeBulkCategory}
              className="text-xs py-1.5 min-h-[36px] flex-1 min-w-0"
              ariaLabel="Bulk assign category"
            />
            <button
              type="button"
              onClick={props.onApplyBulkCategory}
              className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              Apply
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
            Income or Expense
          </span>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Bulk assign income or expense"
              value={props.bulkFlowDirection}
              onChange={(e) =>
                props.onChangeBulkFlow(e.target.value as "expense" | "income")
              }
              className="flex-1 min-w-0 min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="expense">Expense (-)</option>
              <option value="income">Income (+)</option>
            </select>
            <button
              type="button"
              onClick={props.onApplyBulkFlow}
              className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              Apply
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
            Account
          </span>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Bulk assign account"
              value={props.bulkAccountOption}
              onChange={(e) => props.onChangeBulkAccountOption(e.target.value)}
              className="flex-1 min-w-0 min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="">Select account…</option>
              {accountOptions.map((acct) => (
                <option key={acct} value={acct}>
                  {acct}
                </option>
              ))}
              <option value="__new__">+ Add account…</option>
            </select>
            <button
              type="button"
              disabled={resolvedAccount.length === 0}
              onClick={() => props.onApplyBulkAccount(resolvedAccount)}
              className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Apply
            </button>
          </div>
          {props.bulkAccountOption === "__new__" && (
            <input
              type="text"
              value={props.bulkNewAccountName}
              onChange={(e) => props.onChangeBulkNewAccountName(e.target.value)}
              placeholder="Enter new account name"
              aria-label="New bulk account name"
              className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-blue-400 dark:border-blue-600 rounded-xl px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          )}
        </div>

        <div className="space-y-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
            Note
          </span>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              props.onApplyBulkNote();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={props.bulkNote}
              onChange={(e) => props.onChangeBulkNote(e.target.value)}
              placeholder="Note (blank clears)..."
              aria-label="Bulk assign note"
              className="flex-1 min-w-0 min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <button
              type="submit"
              className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              Apply
            </button>
          </form>
        </div>
      </div>

      {props.onApplyBulkTags && (
        <div className="space-y-1 pt-2 border-t border-blue-200/60 dark:border-blue-800/60">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
              Tags
            </span>
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-blue-100/70 dark:bg-blue-900/50 rounded-lg text-[11px]">
              {BULK_TAG_MODES.map(([modeVal, modeLabel]) => (
                <button
                  key={modeVal}
                  type="button"
                  onClick={() => props.onChangeBulkTagMode(modeVal)}
                  className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                    props.bulkTagMode === modeVal
                      ? "bg-white dark:bg-[#1B2329] text-blue-700 dark:text-blue-300 shadow-2xs"
                      : "text-blue-900/70 dark:text-blue-200/70 hover:text-blue-950 dark:hover:text-white"
                  }`}
                >
                  {modeLabel}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              <TagPicker
                tags={props.tags}
                selectedTagIds={props.bulkTagIds}
                onChange={props.onChangeBulkTagIds}
                onCreateTag={
                  props.bulkTagMode === "remove" ? undefined : props.onCreateTag
                }
                compact
                placeholder={getBulkTagPlaceholder(props.bulkTagMode)}
                ariaLabel="Bulk assign tags"
              />
            </div>
            <button
              type="button"
              disabled={
                props.bulkTagMode !== "replace" && props.bulkTagIds.length === 0
              }
              onClick={props.onApplyBulkTags}
              className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function TransactionsMobileList(props: {
  transactions: Transaction[];
  categories: Category[];
  categoryMap: Map<string, Category>;
  categoryDisplayNameMap: Map<string, string>;
  tagMap: Map<string, Tag>;
  accountTypes?: Record<string, AccountType>;
  currency: string;
  sortField: TxSortField;
  sortAsc: boolean;
  allPageSelected: boolean;
  selectedIds: Set<string>;
  editingCategoryTxId: string | null;
  preparedRules: PreparedRule[];
  onToggleSelectPage: () => void;
  onChangeSort: (field: TxSortField, asc: boolean) => void;
  onStartEditCategory: (txId: string) => void;
  onCancelEditCategory: () => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
  onToggleSelect: (id: string) => void;
}) {
  return (
    <div className="lg:hidden bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={props.onToggleSelectPage}
          aria-label="Select all transactions on this page"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
        >
          {props.allPageSelected ? (
            <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          ) : (
            <Square className="w-4 h-4 text-slate-400" />
          )}
          <span>{props.allPageSelected ? "Deselect page" : "Select page"}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <ArrowDownUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <label
            htmlFor="transactions-sort"
            className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
          >
            Sort:
          </label>
          <select
            id="transactions-sort"
            aria-label="Sort transactions"
            value={`${props.sortField}:${props.sortAsc ? "asc" : "desc"}`}
            onChange={(e) => {
              const [f, asc] = parseSortValue(e.target.value);
              props.onChangeSort(f, asc);
            }}
            className="text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer"
          >
            <option value="date:desc">Newest first</option>
            <option value="date:asc">Oldest first</option>
            <option value="amount:desc">Amount (highest)</option>
            <option value="amount:asc">Amount (lowest)</option>
            <option value="description:asc">Description (A–Z)</option>
            <option value="description:desc">Description (Z–A)</option>
            <option value="account:asc">Account (A–Z)</option>
            <option value="account:desc">Account (Z–A)</option>
            <option value="category:asc">Category (A–Z)</option>
            <option value="category:desc">Category (Z–A)</option>
          </select>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {props.transactions.map((tx) => {
          const cat = tx.categoryId
            ? props.categoryMap.get(tx.categoryId)
            : undefined;
          const catLabel = tx.categoryId
            ? (props.categoryDisplayNameMap.get(tx.categoryId) ??
              "Uncategorized")
            : "Uncategorized";
          const matchingRules =
            props.preparedRules.length > 0
              ? findAllMatchingRulesForTransaction(
                  tx.description,
                  tx.amount,
                  props.preparedRules,
                )
              : [];
          const primaryRule = matchingRules[0] ?? null;
          return (
            <TransactionRowItem
              key={tx.id}
              tx={tx}
              categories={props.categories}
              tagMap={props.tagMap}
              categoryLabel={catLabel}
              currency={props.currency}
              isExcluded={cat?.type === "excluded"}
              isEditingCategory={props.editingCategoryTxId === tx.id}
              onStartEditCategory={props.onStartEditCategory}
              onCancelEditCategory={props.onCancelEditCategory}
              onQuickCategorize={props.onQuickCategorize}
              onEditTransaction={props.onEditTransaction}
              matchingRules={matchingRules}
              ruleMatchStatus={getTransactionRuleMatchStatus(tx, matchingRules)}
              applicableRuleCategoryLabel={
                primaryRule
                  ? (props.categoryDisplayNameMap.get(primaryRule.categoryId) ??
                    "Unknown Category")
                  : undefined
              }
              onOpenRuleModal={props.onOpenRuleModal}
              onApplyRuleForTransaction={props.onApplyRuleForTransaction}
              selectable
              isSelected={props.selectedIds.has(tx.id)}
              onToggleSelect={props.onToggleSelect}
              accountTypes={props.accountTypes}
            />
          );
        })}
      </div>
    </div>
  );
}
