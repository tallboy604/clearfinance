import type { Category, FlowType, Tag, Transaction } from "../types/finance";
import {
  compareCategoryNames,
  expandCategoryIdsWithDescendants,
} from "./categories";
import {
  formatTxDateRangeLabel,
  getPeriodEndYm,
  type getPresetPeriod,
  isValidYearMonth,
} from "./dateRange";
import { compareIsoDateAsc, compareLocaleStrings } from "./sortHelpers";
import { getTransactionTagIds } from "./tags";
import type { TxSortField, TxUrlFilters } from "./urlRouting";

export type TxFlowFilter = "all" | FlowType | "uncategorized" | "duplicates";

export interface TxFilterCriteria {
  search: string;
  flowFilter: TxFlowFilter;
  categoryFilter: string;
  tagFilter: string;
  startYm: string;
  endYm: string;
  accountFilter: string;
  minAmount: string;
  maxAmount: string;
  sortField: TxSortField;
  sortAsc: boolean;
}

export interface TxFilterLookups {
  categories: Category[];
  categoryMap: Map<string, Category>;
  categoryDisplayNameMap: Map<string, string>;
  tagMap: Map<string, Tag>;
  duplicateIds: Set<string>;
}

const FLOW_LABELS: Record<string, string> = {
  expense: "Expenses",
  income: "Income",
  uncategorized: "Uncategorized",
  duplicates: "Duplicates",
  excluded: "Excluded",
};

export function hasAdvancedUrlFilters(
  initialFilters: TxUrlFilters | undefined,
  defaultRange: { startYm: string; endYm: string },
): boolean {
  if (!initialFilters) return false;
  if (
    initialFilters.categoryFilter &&
    initialFilters.categoryFilter !== "__ALL__"
  ) {
    return true;
  }
  if (initialFilters.tagFilter && initialFilters.tagFilter !== "__ALL__") {
    return true;
  }
  if (
    initialFilters.startYm !== undefined &&
    initialFilters.startYm !== defaultRange.startYm
  ) {
    return true;
  }
  if (
    initialFilters.endYm !== undefined &&
    initialFilters.endYm !== defaultRange.endYm
  ) {
    return true;
  }
  if (initialFilters.accountFilter && initialFilters.accountFilter !== "all") {
    return true;
  }
  return Boolean(
    initialFilters.minAmount?.trim() || initialFilters.maxAmount?.trim(),
  );
}

export function normalizeInitialTxFilters(
  initialFilters: TxUrlFilters,
  defaultRange: { startYm: string; endYm: string },
) {
  const flowFilter: TxFlowFilter =
    initialFilters.flowFilter && initialFilters.flowFilter !== "excluded"
      ? initialFilters.flowFilter
      : "all";
  return {
    search: initialFilters.search ?? "",
    flowFilter,
    categoryFilter: initialFilters.categoryFilter ?? "__ALL__",
    tagFilter: initialFilters.tagFilter ?? "__ALL__",
    startYm:
      initialFilters.startYm !== undefined
        ? initialFilters.startYm
        : defaultRange.startYm,
    endYm:
      initialFilters.endYm !== undefined
        ? initialFilters.endYm
        : defaultRange.endYm,
    accountFilter: initialFilters.accountFilter ?? "all",
    minAmount: initialFilters.minAmount ?? "",
    maxAmount: initialFilters.maxAmount ?? "",
    sortField: (initialFilters.sortField ?? "date") as TxSortField,
    sortAsc: initialFilters.sortAsc ?? false,
    page: initialFilters.page ?? 1,
  };
}

export function buildTxFilterHash(
  criteria: Omit<TxFilterCriteria, never>,
): string {
  return `${criteria.search}|${criteria.flowFilter}|${criteria.categoryFilter}|${criteria.tagFilter}|${criteria.startYm}|${criteria.endYm}|${criteria.accountFilter}|${criteria.minAmount}|${criteria.maxAmount}|${criteria.sortField}|${criteria.sortAsc}`;
}

function parseNonNegativeBound(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function matchesDateAccountAmount(
  tx: Transaction,
  criteria: TxFilterCriteria,
  minBound: number | null,
  maxBound: number | null,
): boolean {
  const txYm = tx.date.slice(0, 7);
  if (isValidYearMonth(criteria.startYm) && txYm < criteria.startYm) {
    return false;
  }
  if (isValidYearMonth(criteria.endYm) && txYm > criteria.endYm) {
    return false;
  }
  if (
    criteria.accountFilter !== "all" &&
    tx.account !== criteria.accountFilter
  ) {
    return false;
  }
  if (minBound === null && maxBound === null) return true;
  const absAmt = Math.abs(tx.amount);
  if (minBound !== null && absAmt < minBound) return false;
  if (maxBound !== null && absAmt > maxBound) return false;
  return true;
}

function matchesFlowFilter(
  tx: Transaction,
  flowFilter: TxFlowFilter,
  cat: Category | undefined,
  duplicateIds: Set<string>,
): boolean {
  switch (flowFilter) {
    case "all":
      return true;
    case "uncategorized":
      return tx.categoryId === null;
    case "duplicates":
      return duplicateIds.has(tx.id);
    case "income":
      return cat ? cat.type === "income" : tx.amount > 0;
    case "expense":
      return cat ? cat.type === "expense" : tx.amount < 0;
    case "excluded":
      return cat?.type === "excluded";
  }
}

function matchesCategoryFilter(
  tx: Transaction,
  categoryFilter: string,
  targetCategoryIds: Set<string> | null,
): boolean {
  if (categoryFilter === "") return tx.categoryId === null;
  if (!targetCategoryIds) return true;
  return Boolean(tx.categoryId && targetCategoryIds.has(tx.categoryId));
}

function matchesTagFilter(txTagIds: string[], tagFilter: string): boolean {
  if (tagFilter === "__UNTAGGED__") return txTagIds.length === 0;
  if (tagFilter === "__TAGGED__") return txTagIds.length > 0;
  if (tagFilter === "__ALL__") return true;
  return txTagIds.includes(tagFilter);
}

function matchesSearchQuery(
  tx: Transaction,
  txTagIds: string[],
  q: string,
  categoryDisplayNameMap: Map<string, string>,
  tagMap: Map<string, Tag>,
): boolean {
  if (!q) return true;
  if (tx.description.toLowerCase().includes(q)) return true;
  if (tx.account.toLowerCase().includes(q)) return true;
  if (tx.notes?.toLowerCase().includes(q)) return true;
  const catName = tx.categoryId
    ? (categoryDisplayNameMap.get(tx.categoryId) ?? "Uncategorized")
    : "Uncategorized";
  if (catName.toLowerCase().includes(q)) return true;
  return txTagIds.some((tid) =>
    tagMap.get(tid)?.name.toLowerCase().includes(q),
  );
}

function getCategorySortLabel(
  tx: Transaction,
  categoryDisplayNameMap: Map<string, string>,
): string {
  if (!tx.categoryId) return "Uncategorized";
  return categoryDisplayNameMap.get(tx.categoryId) ?? "Uncategorized";
}

function compareTransactionsByField(
  a: Transaction,
  b: Transaction,
  sortField: TxSortField,
  categoryDisplayNameMap: Map<string, string>,
): number {
  switch (sortField) {
    case "date": {
      const byDate = compareIsoDateAsc(a.date, b.date);
      if (byDate !== 0) return byDate;
      return (
        compareLocaleStrings(a.description, b.description) ||
        a.amount - b.amount
      );
    }
    case "description":
      return compareLocaleStrings(a.description, b.description);
    case "account":
      return compareLocaleStrings(a.account, b.account);
    case "amount":
      return a.amount - b.amount;
    case "category":
      return compareCategoryNames(
        getCategorySortLabel(a, categoryDisplayNameMap),
        getCategorySortLabel(b, categoryDisplayNameMap),
      );
  }
}

function matchesAllCriteria(
  tx: Transaction,
  criteria: TxFilterCriteria,
  lookups: TxFilterLookups,
  q: string,
  minBound: number | null,
  maxBound: number | null,
  targetCategoryIds: Set<string> | null,
): boolean {
  if (!matchesDateAccountAmount(tx, criteria, minBound, maxBound)) return false;
  const cat = tx.categoryId
    ? lookups.categoryMap.get(tx.categoryId)
    : undefined;
  if (!matchesFlowFilter(tx, criteria.flowFilter, cat, lookups.duplicateIds)) {
    return false;
  }
  if (!matchesCategoryFilter(tx, criteria.categoryFilter, targetCategoryIds)) {
    return false;
  }
  const txTagIds = getTransactionTagIds(tx);
  if (!matchesTagFilter(txTagIds, criteria.tagFilter)) return false;
  return matchesSearchQuery(
    tx,
    txTagIds,
    q,
    lookups.categoryDisplayNameMap,
    lookups.tagMap,
  );
}

export function filterAndSortTransactions(
  transactions: Transaction[],
  criteria: TxFilterCriteria,
  lookups: TxFilterLookups,
): Transaction[] {
  const q = criteria.search.trim().toLowerCase();
  const minBound = parseNonNegativeBound(criteria.minAmount);
  const maxBound = parseNonNegativeBound(criteria.maxAmount);
  const targetCategoryIds =
    criteria.categoryFilter !== "__ALL__" && criteria.categoryFilter !== ""
      ? expandCategoryIdsWithDescendants(
          [criteria.categoryFilter],
          lookups.categories,
        )
      : null;

  const list = transactions.filter((tx) =>
    matchesAllCriteria(
      tx,
      criteria,
      lookups,
      q,
      minBound,
      maxBound,
      targetCategoryIds,
    ),
  );

  const direction = criteria.sortAsc ? 1 : -1;
  list.sort(
    (a, b) =>
      compareTransactionsByField(
        a,
        b,
        criteria.sortField,
        lookups.categoryDisplayNameMap,
      ) * direction,
  );
  return list;
}

function formatAmountRangeSummary(
  minAmount: string,
  maxAmount: string,
  currencySymbol: string,
): string | null {
  const minStr = minAmount.trim();
  const maxStr = maxAmount.trim();
  if (minStr && maxStr) {
    return `${currencySymbol}${minStr}–${currencySymbol}${maxStr}`;
  }
  if (minStr) return `≥${currencySymbol}${minStr}`;
  if (maxStr) return `≤${currencySymbol}${maxStr}`;
  return null;
}

function formatTagSummary(
  tagFilter: string,
  tagMap: Map<string, Tag>,
): string | null {
  if (tagFilter === "__ALL__") return null;
  if (tagFilter === "__UNTAGGED__") return "Untagged";
  if (tagFilter === "__TAGGED__") return "Has tag";
  return `#${tagMap.get(tagFilter)?.name ?? "Tag"}`;
}

export function buildTxFilterSummary(params: {
  startYm: string;
  endYm: string;
  search: string;
  accountFilter: string;
  categoryFilter: string;
  categoryDisplayNameMap: Map<string, string>;
  tagFilter: string;
  tagMap: Map<string, Tag>;
  flowFilter: TxFlowFilter;
  minAmount: string;
  maxAmount: string;
  currencySymbol: string;
}): string {
  const parts: string[] = [
    formatTxDateRangeLabel(params.startYm, params.endYm),
  ];
  const trimmedSearch = params.search.trim();
  if (trimmedSearch) parts.push(`"${trimmedSearch}"`);
  if (params.accountFilter !== "all") parts.push(params.accountFilter);
  if (params.categoryFilter !== "__ALL__") {
    parts.push(
      params.categoryFilter === ""
        ? "Uncategorized"
        : (params.categoryDisplayNameMap.get(params.categoryFilter) ??
            "Category"),
    );
  }
  const tagLabel = formatTagSummary(params.tagFilter, params.tagMap);
  if (tagLabel) parts.push(tagLabel);
  if (params.flowFilter !== "all") {
    parts.push(FLOW_LABELS[params.flowFilter] ?? params.flowFilter);
  }
  const rangeLabel = formatAmountRangeSummary(
    params.minAmount,
    params.maxAmount,
    params.currencySymbol,
  );
  if (rangeLabel) parts.push(rangeLabel);
  return parts.join(" · ");
}

export function resolveActiveDatePreset(
  startYm: string,
  endYm: string,
  last12Range: ReturnType<typeof getPresetPeriod>,
  ytdRange: ReturnType<typeof getPresetPeriod>,
  lastYearRange: ReturnType<typeof getPresetPeriod>,
): "all" | "last-12" | "ytd" | "last-calendar-year" | null {
  if (!startYm && !endYm) return "all";
  if (
    startYm === last12Range.startYm &&
    endYm === getPeriodEndYm(last12Range)
  ) {
    return "last-12";
  }
  if (startYm === ytdRange.startYm && endYm === getPeriodEndYm(ytdRange)) {
    return "ytd";
  }
  if (
    startYm === lastYearRange.startYm &&
    endYm === getPeriodEndYm(lastYearRange)
  ) {
    return "last-calendar-year";
  }
  return null;
}

export function computeTransactionTotals(
  transactions: Transaction[],
  selectedIds?: Set<string>,
): { credits: number; debits: number; net: number } {
  if (selectedIds && selectedIds.size === 0) {
    return { credits: 0, debits: 0, net: 0 };
  }
  let credits = 0;
  let debits = 0;
  for (const tx of transactions) {
    if (selectedIds && !selectedIds.has(tx.id)) continue;
    if (tx.amount >= 0) credits += tx.amount;
    else debits += tx.amount;
  }
  const net = credits + debits;
  return {
    credits: Math.abs(credits) < 0.005 ? 0 : credits,
    debits: Math.abs(debits) < 0.005 ? 0 : debits,
    net: Math.abs(net) < 0.005 ? 0 : net,
  };
}
