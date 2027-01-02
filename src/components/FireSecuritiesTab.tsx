import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  LineChart,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  FireAccount,
  FireActiveDateRange,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FireSecurity,
} from "../types/fire";
import { formatCurrency } from "../utils/defaults";
import {
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  STANDARD_ASSET_CLASSES,
} from "../utils/fireDefaults";
import {
  computeSecurityHoldingValue,
  deleteSecurityFromPortfolio,
  formatSecurityUnits,
  getAssetClassAllocationBreakdown,
  getGeographyAllocationBreakdown,
  getOwnerDisplayName,
  upsertSecurityAndSyncPortfolio,
} from "../utils/firePortfolio";
import {
  fetchStockQuote,
  fetchStockQuotesWithRouting,
  formatBatchQuoteSummary,
  resolveQuoteConfigForSymbol,
  STOCK_QUOTE_PROVIDERS,
  type StockQuoteDocConfig,
  type StockQuoteProvider,
} from "../utils/stockQuotes";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  FireSecurityModal,
  type SecurityModalRequest,
} from "./FireSecurityModal";
import { NumericInput } from "./NumericInput";
import { PersonBadge } from "./PersonBadge";

interface FireSecuritiesTabProps {
  currency: string;
  portfolio: FirePortfolio;
  accounts: FireAccount[];
  accountById: Map<string, FireAccount>;
  people: FirePerson[];
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  totalPortfolioBalance: number;
  onUpdatePortfolio: (
    updater: (prev: FirePortfolio) => FirePortfolio,
    label?: string,
  ) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onOpenAddAssetWithSecurity: (securityId: string) => void;
  stockQuoteProvider?: StockQuoteProvider;
  alphaVantageApiKey?: string;
  finnhubApiKey?: string;
  onGoToQuoteSettings?: () => void;
}

interface SecuritySummaryEntry {
  security: FireSecurity;
  linkedAssets: FirePortfolioAsset[];
  totalUnits: number;
  totalValue: number;
}

type SecurityMappingFilter = "all" | "mapped" | "unmapped";
type SecuritySortOption =
  | "symbol_asc"
  | "symbol_desc"
  | "name_asc"
  | "value_desc"
  | "value_asc"
  | "share_desc"
  | "price_desc"
  | "date_desc";

function compareSecurityEntries(
  a: SecuritySummaryEntry,
  b: SecuritySummaryEntry,
  sortBy: SecuritySortOption,
): number {
  switch (sortBy) {
    case "symbol_desc":
      return b.security.symbol.localeCompare(a.security.symbol, undefined, {
        sensitivity: "base",
      });
    case "name_asc":
      return a.security.name.localeCompare(b.security.name, undefined, {
        sensitivity: "base",
      });
    case "value_desc":
      return b.totalValue - a.totalValue;
    case "value_asc":
      return a.totalValue - b.totalValue;
    case "share_desc":
      return b.totalValue - a.totalValue;
    case "price_desc":
      return b.security.unitPrice - a.security.unitPrice;
    case "date_desc":
      return (b.security.priceAsOfDate || "").localeCompare(
        a.security.priceAsOfDate || "",
      );
    default:
      return a.security.symbol.localeCompare(b.security.symbol, undefined, {
        sensitivity: "base",
      });
  }
}

function filterAndSortSecurityEntries(
  entries: SecuritySummaryEntry[],
  searchQuery: string,
  mappingFilter: SecurityMappingFilter,
  sortBy: SecuritySortOption,
): SecuritySummaryEntry[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    if (mappingFilter === "mapped" && entry.linkedAssets.length === 0) {
      return false;
    }
    if (mappingFilter === "unmapped" && entry.linkedAssets.length > 0) {
      return false;
    }
    if (!q) return true;
    return (
      entry.security.symbol.toLowerCase().includes(q) ||
      entry.security.name.toLowerCase().includes(q) ||
      (entry.security.notes ?? "").toLowerCase().includes(q)
    );
  });
  return [...filtered].sort((a, b) => compareSecurityEntries(a, b, sortBy));
}

interface QuoteStatusState {
  tone: "success" | "warning" | "error";
  title: string;
  errors?: Array<{ symbol: string; error: string }>;
  missingKey?: boolean;
}

const QUOTE_STATUS_CLASSES: Record<QuoteStatusState["tone"], string> = {
  success:
    "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300",
  warning:
    "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300",
  error:
    "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300",
};

function QuoteStatusBanner({
  status,
  onDismiss,
  onGoToQuoteSettings,
}: {
  status: QuoteStatusState;
  onDismiss: () => void;
  onGoToQuoteSettings?: () => void;
}) {
  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1.5 ${QUOTE_STATUS_CLASSES[status.tone]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium">{status.title}</span>
          {status.missingKey && onGoToQuoteSettings && (
            <button
              type="button"
              onClick={onGoToQuoteSettings}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Configure API key
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss quote status message"
          className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      {status.errors && status.errors.length > 0 && (
        <ul className="space-y-0.5 text-[11px] opacity-90">
          {status.errors.map((item) => (
            <li key={`${item.symbol}-${item.error}`}>
              <span className="font-mono font-semibold">{item.symbol}</span>:{" "}
              {item.error}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SecuritiesFilterSortBar({
  searchQuery,
  mappingFilter,
  sortBy,
  filteredCount,
  totalCount,
  onChangeSearch,
  onChangeMappingFilter,
  onChangeSort,
}: {
  searchQuery: string;
  mappingFilter: SecurityMappingFilter;
  sortBy: SecuritySortOption;
  filteredCount: number;
  totalCount: number;
  onChangeSearch: (value: string) => void;
  onChangeMappingFilter: (value: SecurityMappingFilter) => void;
  onChangeSort: (value: SecuritySortOption) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
      <div className="relative flex-1 min-w-0 sm:max-w-xs">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onChangeSearch(e.target.value)}
          placeholder="Filter ticker or name…"
          aria-label="Filter stocks and ETFs"
          className="w-full min-h-[34px] pl-8.5 pr-3 py-1.5 text-xs bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <fieldset
          aria-label="Filter by mapping status"
          className="m-0 inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "mapped", label: "Mapped" },
              { id: "unmapped", label: "Unmapped" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeMappingFilter(opt.id)}
              className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                mappingFilter === opt.id
                  ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </fieldset>

        <label className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] text-slate-500 dark:text-slate-400">
          <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
          <span className="sr-only">Sort stocks and ETFs</span>
          <select
            value={sortBy}
            onChange={(e) => onChangeSort(e.target.value as SecuritySortOption)}
            className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer pr-1"
          >
            <option value="symbol_asc">Symbol (A–Z)</option>
            <option value="symbol_desc">Symbol (Z–A)</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="value_desc">Value (High–Low)</option>
            <option value="value_asc">Value (Low–High)</option>
            <option value="share_desc">Share % (High–Low)</option>
            <option value="price_desc">Price (High–Low)</option>
            <option value="date_desc">Date (Newest)</option>
          </select>
        </label>

        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
          {filteredCount}
          {filteredCount !== totalCount ? ` of ${totalCount}` : ""}
        </span>
      </div>
    </div>
  );
}

function formatUnitPrice(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "CAD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(safe);
  } catch {
    return `$${safe.toFixed(2)}`;
  }
}

function SecurityAllocationSummary({ security }: { security: FireSecurity }) {
  const fakeAsset: FirePortfolioAsset = {
    id: security.id,
    institution: "",
    ownerId: null,
    name: security.name,
    type: "non_registered",
    value: 0,
    allocations: security.allocations,
    geographyAllocations: security.geographyAllocations,
  };
  const classBreakdown = getAssetClassAllocationBreakdown(
    fakeAsset,
    STANDARD_ASSET_CLASSES,
  );
  const geoBreakdown = getGeographyAllocationBreakdown(fakeAsset);

  if (classBreakdown.items.length === 0 && geoBreakdown.items.length === 0) {
    return (
      <p className="text-[10px] sm:text-[11px] text-amber-600 dark:text-amber-400 leading-tight">
        No allocation set — edit to assign mix.
      </p>
    );
  }

  return (
    <div className="space-y-1 sm:space-y-1.5">
      {classBreakdown.items.length > 0 && (
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
            {classBreakdown.items.map((item) => (
              <div
                key={item.assetClassId}
                title={`${item.name}: ${item.percentage}%`}
                style={{
                  width: `${Math.min(100, Math.max(0, item.percentage))}%`,
                  backgroundColor: item.color,
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-0.5 text-[9.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 leading-tight">
            {classBreakdown.items.map((item) => (
              <span
                key={item.assetClassId}
                className="inline-flex items-center gap-1"
              >
                <span
                  className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.shortName}</span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {item.percentage}%
                </span>
              </span>
            ))}
            {classBreakdown.unallocatedPct > 0.01 && (
              <span className="text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                {classBreakdown.unallocatedPct.toFixed(0)}% unallocated
              </span>
            )}
          </div>
        </div>
      )}

      {geoBreakdown.items.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[9.5px] sm:text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight">
          {geoBreakdown.items.map((geo, idx) => (
            <span
              key={geo.geographyId}
              className="inline-flex items-center gap-0.5 sm:gap-1"
            >
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>{geo.shortName}</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {geo.percentage}%
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function SecurityLinkedHoldingRow({
  asset,
  security,
  accountById,
  people,
  fmt,
  onOpenEditAsset,
}: {
  asset: FirePortfolioAsset;
  security: FireSecurity;
  accountById: Map<string, FireAccount>;
  people: FirePerson[];
  fmt: (n: number) => string;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
}) {
  const acct = asset.accountId ? accountById.get(asset.accountId) : undefined;
  const ownerId = acct?.ownerId ?? asset.ownerId ?? null;
  const jointOwnerIds =
    ownerId === null ? (acct?.jointOwnerIds ?? asset.jointOwnerIds) : undefined;
  const ownerLabel = getOwnerDisplayName(ownerId, people, jointOwnerIds);
  const inst = (acct?.institution || asset.institution || "Unspecified").trim();
  const acctName = acct?.name || getPortfolioAssetTypeLabel(asset.type);
  const units = Number.isFinite(asset.units)
    ? Math.max(0, asset.units ?? 0)
    : 0;
  const computedValue = computeSecurityHoldingValue(units, security.unitPrice);

  return (
    <button
      type="button"
      onClick={() => onOpenEditAsset(asset)}
      className="w-full text-left px-2 sm:px-3 py-1.5 sm:py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/45 transition-colors cursor-pointer"
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <span className="text-[11px] sm:text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
            {asset.name}
          </span>
          {asset.overrideSecurityAllocations && (
            <span className="text-[9.5px] sm:text-[10px] font-medium px-1 sm:px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Custom split
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-1 sm:gap-x-1.5 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate">
            {inst} · {acctName}
          </span>
          <span aria-hidden="true">·</span>
          <PersonBadge
            personId={ownerId}
            people={people}
            jointOwnerIds={jointOwnerIds}
            iconClassName="w-2.5 h-2.5 shrink-0"
            className="text-[9.5px] sm:text-[10px] font-medium px-1 sm:px-1.5 py-0.5 rounded"
            showJointIcon
          >
            {ownerLabel}
          </PersonBadge>
        </div>
      </div>

      <div className="flex sm:block items-baseline justify-between gap-2 sm:text-right shrink-0">
        <p className="font-mono tabular-nums text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 privacy-blur">
          {fmt(computedValue)}
        </p>
        <p className="font-mono tabular-nums text-[10px] sm:text-[10.5px] text-slate-500 dark:text-slate-400">
          {formatSecurityUnits(units)} units
        </p>
      </div>
    </button>
  );
}

function SecurityCard({
  entry,
  currency,
  totalPortfolioBalance,
  isExpanded,
  isEditingPrice,
  inlinePriceDraft,
  accountById,
  people,
  fmt,
  onToggleExpand,
  onStartInlinePriceEdit,
  onChangeInlinePrice,
  onCommitInlinePriceEdit,
  onCancelInlinePriceEdit,
  isRefreshingPrice,
  isBatchRefreshing,
  quoteProviderLabel,
  onRefreshPrice,
  onOpenEditSecurity,
  onRequestDeleteSecurity,
  onOpenEditAsset,
  onOpenAddAssetWithSecurity,
}: {
  entry: SecuritySummaryEntry;
  currency: string;
  totalPortfolioBalance: number;
  isExpanded: boolean;
  isEditingPrice: boolean;
  inlinePriceDraft: string;
  isRefreshingPrice: boolean;
  isBatchRefreshing: boolean;
  quoteProviderLabel: string;
  accountById: Map<string, FireAccount>;
  people: FirePerson[];
  fmt: (n: number) => string;
  onToggleExpand: () => void;
  onStartInlinePriceEdit: () => void;
  onChangeInlinePrice: (val: string) => void;
  onCommitInlinePriceEdit: () => void;
  onCancelInlinePriceEdit: () => void;
  onRefreshPrice: () => void;
  onOpenEditSecurity: () => void;
  onRequestDeleteSecurity: () => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onOpenAddAssetWithSecurity: () => void;
}) {
  const { security, linkedAssets, totalUnits, totalValue } = entry;
  const sharePct =
    totalPortfolioBalance > 0 ? (totalValue / totalPortfolioBalance) * 100 : 0;

  return (
    <article className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs min-w-0">
      <div className="p-2 sm:p-3 space-y-1.5 sm:space-y-2.5">
        <div className="space-y-0.5 sm:space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 sm:gap-1.5">
            <span className="font-mono text-[11px] sm:text-xs font-bold tracking-wide text-blue-700 dark:text-blue-300 truncate min-w-0 max-w-[140px]">
              {security.symbol}
            </span>
            <div className="flex items-center gap-0 sm:gap-0.5 shrink-0">
              <button
                type="button"
                onClick={onRefreshPrice}
                disabled={isRefreshingPrice || isBatchRefreshing}
                aria-label={`Refresh price for ${security.symbol}`}
                title={`Lookup latest price for ${security.symbol} via ${quoteProviderLabel}`}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-md sm:rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${isRefreshingPrice ? "animate-spin text-blue-600 dark:text-blue-400" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={onOpenEditSecurity}
                aria-label={`Edit ${security.symbol}`}
                title={`Edit ${security.symbol}`}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-md sm:rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Pencil className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRequestDeleteSecurity}
                aria-label={`Delete ${security.symbol}`}
                title={`Delete ${security.symbol}`}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-md sm:rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>
          <h3
            title={security.name}
            className="font-display font-semibold text-[11px] sm:text-[13px] text-slate-900 dark:text-slate-50 truncate leading-tight sm:leading-snug"
          >
            {security.name}
          </h3>
          {security.notes && (
            <p
              title={security.notes}
              className="text-[9.5px] sm:text-[10.5px] text-slate-500 dark:text-slate-400 truncate"
            >
              {security.notes}
            </p>
          )}
        </div>

        <div>
          {isEditingPrice ? (
            <div className="flex items-center gap-1">
              <NumericInput
                value={
                  inlinePriceDraft.trim() === ""
                    ? null
                    : Number(inlinePriceDraft)
                }
                min={0}
                step={0.01}
                autoFocus
                allowEmpty
                onEmpty={() => onChangeInlinePrice("")}
                onChange={(n) => onChangeInlinePrice(String(n))}
                ariaLabel={`Unit price for ${security.symbol}`}
                className="flex-1 min-w-0"
                inputClassName="min-h-[28px] sm:min-h-[30px] border-blue-500 rounded-lg px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs text-right"
              />
              <button
                type="button"
                onClick={onCommitInlinePriceEdit}
                aria-label={`Save price for ${security.symbol}`}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-md sm:rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
              <button
                type="button"
                onClick={onCancelInlinePriceEdit}
                aria-label={`Cancel editing price for ${security.symbol}`}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-md sm:rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onStartInlinePriceEdit}
              title="Update unit price"
              className="group w-full flex flex-col items-start gap-0 sm:flex-row sm:items-center sm:justify-between sm:gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-blue-400 dark:hover:border-blue-600 transition-colors cursor-pointer"
            >
              <span className="text-[9.5px] sm:text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate order-2 sm:order-1">
                {security.priceAsOfDate}
              </span>
              <span className="w-full sm:w-auto inline-flex items-center justify-between sm:justify-end gap-1 shrink-0 order-1 sm:order-2">
                <span className="font-mono tabular-nums text-[11.5px] sm:text-xs font-bold text-slate-900 dark:text-slate-50">
                  {formatUnitPrice(security.unitPrice, currency)}
                </span>
                <Pencil className="w-2.5 h-2.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0" />
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-1 sm:gap-1.5 rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/80 px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px]">
          <div className="min-w-0 order-2 sm:order-1">
            <p className="text-[9px] sm:text-[9.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Units
            </p>
            <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 truncate">
              {formatSecurityUnits(totalUnits)}
            </p>
          </div>
          <div className="min-w-0 col-span-2 sm:col-span-1 order-1 sm:order-2 flex items-baseline justify-between gap-1.5 sm:block border-b sm:border-b-0 border-slate-200/70 dark:border-slate-800 pb-1 sm:pb-0">
            <p className="text-[9px] sm:text-[9.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Value
            </p>
            <p className="font-mono tabular-nums text-[11px] font-bold text-slate-900 dark:text-slate-50 truncate privacy-blur">
              {fmt(totalValue)}
            </p>
          </div>
          <div className="text-right min-w-0 order-3">
            <p className="text-[9px] sm:text-[9.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Share
            </p>
            <p className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 truncate">
              {totalPortfolioBalance > 0 ? `${sharePct.toFixed(1)}%` : "—"}
            </p>
          </div>
        </div>

        <SecurityAllocationSummary security={security} />
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800/90 bg-slate-50/40 dark:bg-slate-900/20">
        <div className="px-2 sm:px-3 py-1 sm:py-1.5 flex items-center justify-between gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-0.5 sm:gap-1 text-[10px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer min-w-0"
          >
            {isExpanded ? (
              <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" />
            )}
            <Link2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-400 shrink-0" />
            <span className="truncate">
              {linkedAssets.length === 0
                ? "Unmapped"
                : `${linkedAssets.length} ${linkedAssets.length === 1 ? "holding" : "holdings"}`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAddAssetWithSecurity}
            className="text-[10px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            Map
          </button>
        </div>

        {isExpanded && linkedAssets.length > 0 && (
          <div className="border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-[#161D22] divide-y divide-slate-100 dark:divide-slate-800/80">
            {linkedAssets.map((asset) => (
              <SecurityLinkedHoldingRow
                key={asset.id}
                asset={asset}
                security={security}
                accountById={accountById}
                people={people}
                fmt={fmt}
                onOpenEditAsset={onOpenEditAsset}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function FireSecuritiesTab({
  currency,
  portfolio,
  accounts,
  accountById,
  people,
  institutionActiveRanges,
  totalPortfolioBalance,
  onUpdatePortfolio,
  onOpenEditAsset,
  onOpenAddAssetWithSecurity,
  stockQuoteProvider,
  alphaVantageApiKey,
  finnhubApiKey,
  onGoToQuoteSettings,
}: FireSecuritiesTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [mappingFilter, setMappingFilter] =
    useState<SecurityMappingFilter>("all");
  const [sortBy, setSortBy] = useState<SecuritySortOption>("symbol_asc");
  const [securityModalRequest, setSecurityModalRequest] =
    useState<SecurityModalRequest>(null);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [inlinePriceDraft, setInlinePriceDraft] = useState("");
  const [expandedSecurityIds, setExpandedSecurityIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [pendingDeleteSecurity, setPendingDeleteSecurity] =
    useState<FireSecurity | null>(null);
  const [refreshingSecurityId, setRefreshingSecurityId] = useState<
    string | null
  >(null);
  const [batchProgress, setBatchProgress] = useState<{
    completed: number;
    total: number;
    symbol: string;
  } | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<{
    tone: "success" | "warning" | "error";
    title: string;
    errors?: Array<{ symbol: string; error: string }>;
    missingKey?: boolean;
  } | null>(null);
  const refreshAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      refreshAbortRef.current?.abort();
    };
  }, []);

  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });
  const securities = portfolio.securities ?? [];

  const securityEntries = useMemo<SecuritySummaryEntry[]>(() => {
    const assetsBySec = new Map<string, FirePortfolioAsset[]>();
    for (const asset of portfolio.assets) {
      if (!asset.securityId) continue;
      const list = assetsBySec.get(asset.securityId) ?? [];
      list.push(asset);
      assetsBySec.set(asset.securityId, list);
    }

    return [...securities]
      .sort((a, b) =>
        a.symbol.localeCompare(b.symbol, undefined, { sensitivity: "base" }),
      )
      .map((security) => {
        const linkedAssets = assetsBySec.get(security.id) ?? [];
        const totalUnits = linkedAssets.reduce(
          (sum, a) =>
            sum + (Number.isFinite(a.units) ? Math.max(0, a.units ?? 0) : 0),
          0,
        );
        const totalValue = computeSecurityHoldingValue(
          totalUnits,
          security.unitPrice,
        );
        return { security, linkedAssets, totalUnits, totalValue };
      });
  }, [portfolio.assets, securities]);

  const filteredEntries = useMemo(
    () =>
      filterAndSortSecurityEntries(
        securityEntries,
        searchQuery,
        mappingFilter,
        sortBy,
      ),
    [mappingFilter, searchQuery, securityEntries, sortBy],
  );

  const handleSaveSecurity = (security: FireSecurity, isNew: boolean) => {
    onUpdatePortfolio(
      (prev) =>
        upsertSecurityAndSyncPortfolio({
          prev,
          security,
          isNew,
          accounts,
          institutionRanges: institutionActiveRanges,
        }),
      `${isNew ? "Add" : "Update"} stock/ETF "${security.symbol}"`,
    );
  };

  const commitInlinePrice = (sec: FireSecurity) => {
    const parsed = Number(inlinePriceDraft);
    const nextPrice = Number.isFinite(parsed)
      ? Math.max(0, Math.round(parsed * 1e6) / 1e6)
      : sec.unitPrice;
    const todayIso = getTodayIsoDate();
    const updated: FireSecurity = {
      ...sec,
      unitPrice: nextPrice,
      priceAsOfDate: todayIso,
    };
    onUpdatePortfolio(
      (prev) =>
        upsertSecurityAndSyncPortfolio({
          prev,
          security: updated,
          isNew: false,
          accounts,
          institutionRanges: institutionActiveRanges,
        }),
      `Update price for ${sec.symbol} to ${formatUnitPrice(nextPrice, currency)}`,
    );
    setEditingPriceId(null);
    setInlinePriceDraft("");
  };

  const quoteConfig: StockQuoteDocConfig = {
    provider: stockQuoteProvider,
    alphaVantageApiKey,
    finnhubApiKey,
  };

  const batchProviderLabels = useMemo(() => {
    const labels = new Set<string>();
    for (const sec of securities) {
      labels.add(
        resolveQuoteConfigForSymbol(sec.symbol, {
          provider: stockQuoteProvider,
          alphaVantageApiKey,
          finnhubApiKey,
        }).meta.label,
      );
    }
    return Array.from(labels).join(" & ");
  }, [alphaVantageApiKey, finnhubApiKey, securities, stockQuoteProvider]);

  const handleRefreshSingleSecurity = async (sec: FireSecurity) => {
    const { provider, apiKey, meta } = resolveQuoteConfigForSymbol(
      sec.symbol,
      quoteConfig,
    );
    if (!apiKey) {
      setQuoteStatus({
        tone: "warning",
        title: `Add your ${meta.label} API key in Settings → Stock Quotes to look up ${sec.symbol}.`,
        missingKey: true,
      });
      return;
    }

    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    setRefreshingSecurityId(sec.id);
    setQuoteStatus(null);

    const result = await fetchStockQuote(sec.symbol, provider, apiKey, {
      signal: controller.signal,
    });

    if (refreshAbortRef.current !== controller) return;
    refreshAbortRef.current = null;
    setRefreshingSecurityId(null);

    if (!result.ok) {
      setQuoteStatus({
        tone: result.isRateLimit ? "warning" : "error",
        title: `${sec.symbol}: ${result.error}`,
      });
      return;
    }

    const updated: FireSecurity = {
      ...sec,
      unitPrice: result.quote.price,
      priceAsOfDate: result.quote.asOfDate ?? getTodayIsoDate(),
    };

    onUpdatePortfolio(
      (prev) =>
        upsertSecurityAndSyncPortfolio({
          prev,
          security: updated,
          isNew: false,
          accounts,
          institutionRanges: institutionActiveRanges,
        }),
      `Refresh ${sec.symbol} price to ${formatUnitPrice(updated.unitPrice, currency)}`,
    );
    setQuoteStatus({
      tone: "success",
      title: `Updated ${sec.symbol} to ${formatUnitPrice(updated.unitPrice, currency)} (${updated.priceAsOfDate}) via ${meta.label}.`,
    });
  };

  const inspectBatchQuoteKeys = () => {
    const missingProviders = new Set<StockQuoteProvider>();
    let hasAnyKey = false;
    for (const sec of securities) {
      const resolved = resolveQuoteConfigForSymbol(sec.symbol, quoteConfig);
      if (resolved.apiKey) hasAnyKey = true;
      else missingProviders.add(resolved.provider);
    }
    return { hasAnyKey, missingProviders };
  };

  const applyBatchUpdates = (
    updatesById: Map<string, { price: number; asOfDate: string | null }>,
  ) => {
    if (updatesById.size === 0) return;
    const todayIso = getTodayIsoDate();
    onUpdatePortfolio(
      (prev) => {
        let next = prev;
        for (const sec of prev.securities ?? []) {
          const quote = updatesById.get(sec.id);
          if (!quote) continue;
          const updated: FireSecurity = {
            ...sec,
            unitPrice: quote.price,
            priceAsOfDate: quote.asOfDate ?? todayIso,
          };
          next = upsertSecurityAndSyncPortfolio({
            prev: next,
            security: updated,
            isNew: false,
            accounts,
            institutionRanges: institutionActiveRanges,
          });
        }
        return next;
      },
      `Refresh ${updatesById.size} stock/ETF ${updatesById.size === 1 ? "price" : "prices"}`,
    );
  };

  const handleRefreshAllPrices = async () => {
    if (securities.length === 0) return;

    const { hasAnyKey, missingProviders } = inspectBatchQuoteKeys();
    if (!hasAnyKey) {
      const missingLabel = Array.from(missingProviders)
        .map((p) => STOCK_QUOTE_PROVIDERS[p].label)
        .join(" & ");
      setQuoteStatus({
        tone: "warning",
        title: `Add your ${missingLabel} API ${missingProviders.size === 1 ? "key" : "keys"} in Settings → Stock Quotes to refresh prices.`,
        missingKey: true,
      });
      return;
    }

    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    setQuoteStatus(null);
    setBatchProgress({
      completed: 0,
      total: securities.length,
      symbol: securities[0].symbol,
    });

    const batch = await fetchStockQuotesWithRouting(
      securities.map((s) => ({ id: s.id, symbol: s.symbol })),
      quoteConfig,
      {
        signal: controller.signal,
        onProgress: (completed, total, currentSymbol) => {
          if (refreshAbortRef.current !== controller) return;
          setBatchProgress({ completed, total, symbol: currentSymbol });
        },
      },
    );

    if (refreshAbortRef.current !== controller) return;
    refreshAbortRef.current = null;
    setBatchProgress(null);

    const updatesById = new Map<
      string,
      { price: number; asOfDate: string | null }
    >();
    const errors: Array<{ symbol: string; error: string }> = [];
    for (const item of batch.results) {
      if (item.result.ok) {
        updatesById.set(item.id, {
          price: item.result.quote.price,
          asOfDate: item.result.quote.asOfDate,
        });
      } else {
        errors.push({ symbol: item.symbol, error: item.result.error });
      }
    }

    applyBatchUpdates(updatesById);

    const summary = formatBatchQuoteSummary(
      batch,
      stockQuoteProvider ?? "finnhub",
    );
    setQuoteStatus({
      tone: summary.tone,
      title: summary.title,
      ...(missingProviders.size > 0 ? { missingKey: true } : {}),
      ...(errors.length > 0 ? { errors } : {}),
    });
  };

  const handleCancelRefresh = () => {
    refreshAbortRef.current?.abort();
  };

  const isBatchRefreshing = batchProgress !== null;

  const pendingDeleteLinkedCount = pendingDeleteSecurity
    ? portfolio.assets.filter((a) => a.securityId === pendingDeleteSecurity.id)
        .length
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Stocks/ETFs
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Maintain share prices and asset allocations once — linked holdings
            across your accounts recalculate automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {securities.length > 0 &&
            (isBatchRefreshing ? (
              <button
                type="button"
                onClick={handleCancelRefresh}
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  {batchProgress.completed + 1}/{batchProgress.total}:{" "}
                  {batchProgress.symbol} · Cancel
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleRefreshAllPrices()}
                disabled={refreshingSecurityId !== null}
                title={`Manually fetch latest prices from ${batchProviderLabels} (uses 1 request per ticker)`}
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>Refresh Prices</span>
              </button>
            ))}
          <button
            type="button"
            onClick={() => setSecurityModalRequest({ mode: "add" })}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Stock / ETF
          </button>
        </div>
      </div>

      {quoteStatus && (
        <QuoteStatusBanner
          status={quoteStatus}
          onDismiss={() => setQuoteStatus(null)}
          onGoToQuoteSettings={onGoToQuoteSettings}
        />
      )}

      {securities.length === 0 ? (
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <LineChart className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Track shared Stocks/ETFs in one place
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hold the same ETF (like XEQT.TO or VOO) in multiple accounts? Add
              it once with its latest unit price and allocation split, then map
              holdings by share count.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSecurityModalRequest({ mode: "add" })}
            className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add First Stock / ETF
          </button>
        </section>
      ) : (
        <>
          <SecuritiesFilterSortBar
            searchQuery={searchQuery}
            mappingFilter={mappingFilter}
            sortBy={sortBy}
            filteredCount={filteredEntries.length}
            totalCount={securities.length}
            onChangeSearch={setSearchQuery}
            onChangeMappingFilter={setMappingFilter}
            onChangeSort={setSortBy}
          />

          {filteredEntries.length === 0 ? (
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {searchQuery.trim()
                ? `No stocks or ETFs match “${searchQuery}”.`
                : `No ${mappingFilter} stocks or ETFs.`}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 items-start">
              {filteredEntries.map((entry) => {
                const secId = entry.security.id;
                const isExpanded = expandedSecurityIds.has(secId);
                return (
                  <SecurityCard
                    key={secId}
                    entry={entry}
                    currency={currency}
                    totalPortfolioBalance={totalPortfolioBalance}
                    isExpanded={isExpanded}
                    isEditingPrice={editingPriceId === secId}
                    inlinePriceDraft={inlinePriceDraft}
                    isRefreshingPrice={refreshingSecurityId === secId}
                    isBatchRefreshing={isBatchRefreshing}
                    quoteProviderLabel={
                      resolveQuoteConfigForSymbol(
                        entry.security.symbol,
                        quoteConfig,
                      ).meta.label
                    }
                    accountById={accountById}
                    people={people}
                    fmt={fmt}
                    onToggleExpand={() =>
                      setExpandedSecurityIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(secId)) next.delete(secId);
                        else next.add(secId);
                        return next;
                      })
                    }
                    onStartInlinePriceEdit={() => {
                      setEditingPriceId(secId);
                      setInlinePriceDraft(String(entry.security.unitPrice));
                    }}
                    onChangeInlinePrice={setInlinePriceDraft}
                    onCommitInlinePriceEdit={() =>
                      commitInlinePrice(entry.security)
                    }
                    onCancelInlinePriceEdit={() => {
                      setEditingPriceId(null);
                      setInlinePriceDraft("");
                    }}
                    onRefreshPrice={() =>
                      void handleRefreshSingleSecurity(entry.security)
                    }
                    onOpenEditSecurity={() =>
                      setSecurityModalRequest({
                        mode: "edit",
                        security: entry.security,
                      })
                    }
                    onRequestDeleteSecurity={() =>
                      setPendingDeleteSecurity(entry.security)
                    }
                    onOpenEditAsset={onOpenEditAsset}
                    onOpenAddAssetWithSecurity={() =>
                      onOpenAddAssetWithSecurity(secId)
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      <FireSecurityModal
        request={securityModalRequest}
        currency={currency}
        existingSecurities={securities}
        linkedAssets={
          securityModalRequest?.mode === "edit"
            ? portfolio.assets.filter(
                (a) => a.securityId === securityModalRequest.security.id,
              )
            : []
        }
        defaultDate={portfolio.asOfDate || getTodayIsoDate()}
        fmt={fmt}
        onClose={() => setSecurityModalRequest(null)}
        onSaveSecurity={handleSaveSecurity}
        onRequestDelete={(sec) => setPendingDeleteSecurity(sec)}
        stockQuoteProvider={stockQuoteProvider}
        alphaVantageApiKey={alphaVantageApiKey}
        finnhubApiKey={finnhubApiKey}
        onGoToQuoteSettings={onGoToQuoteSettings}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteSecurity)}
        title={`Delete ${pendingDeleteSecurity?.symbol ?? "Stock / ETF"}?`}
        description={
          pendingDeleteLinkedCount > 0
            ? `${pendingDeleteLinkedCount} mapped ${pendingDeleteLinkedCount === 1 ? "holding" : "holdings"} will be converted to manual assets preserving their current dollar balances and allocations.`
            : "This stock or ETF is not mapped to any holdings and will be removed."
        }
        confirmLabel="Delete Stock / ETF"
        destructive
        onCancel={() => setPendingDeleteSecurity(null)}
        onConfirm={() => {
          if (!pendingDeleteSecurity) return;
          const target = pendingDeleteSecurity;
          onUpdatePortfolio(
            (prev) =>
              deleteSecurityFromPortfolio({
                prev,
                securityId: target.id,
                accounts,
                institutionRanges: institutionActiveRanges,
              }),
            `Delete stock/ETF "${target.symbol}"`,
          );
          setPendingDeleteSecurity(null);
        }}
      />
    </div>
  );
}
