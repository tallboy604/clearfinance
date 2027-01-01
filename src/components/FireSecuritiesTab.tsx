import {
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
  fetchStockQuotes,
  formatBatchQuoteSummary,
  resolveActiveQuoteConfig,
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
      <p className="text-[11px] text-amber-600 dark:text-amber-400">
        No asset class allocation set yet — edit to assign mix.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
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
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
            {classBreakdown.items.map((item) => (
              <span
                key={item.assetClassId}
                className="inline-flex items-center gap-1"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
          {geoBreakdown.items.map((geo, idx) => (
            <span
              key={geo.geographyId}
              className="inline-flex items-center gap-1"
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
      className="w-full text-left px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/45 transition-colors cursor-pointer"
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
            {asset.name}
          </span>
          {asset.overrideSecurityAllocations && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Custom split
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate">
            {inst} · {acctName}
          </span>
          <span aria-hidden="true">·</span>
          <PersonBadge
            personId={ownerId}
            people={people}
            jointOwnerIds={jointOwnerIds}
            iconClassName="w-2.5 h-2.5 shrink-0"
            className="text-[10px] font-medium px-1.5 py-0.5 rounded"
            showJointIcon
          >
            {ownerLabel}
          </PersonBadge>
        </div>
      </div>

      <div className="text-right shrink-0">
        <p className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100 privacy-blur">
          {fmt(computedValue)}
        </p>
        <p className="font-mono tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400">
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
    <article className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      <div className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-mono text-xs font-bold tracking-wide">
                {security.symbol}
              </span>
              <h3 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate">
                {security.name}
              </h3>
            </div>
            {security.notes && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {security.notes}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            {isEditingPrice ? (
              <div className="inline-flex items-center gap-1">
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
                  className="w-24 sm:w-28"
                  inputClassName="min-h-[30px] border-blue-500 rounded-lg px-2 py-1 text-xs text-right"
                />
                <button
                  type="button"
                  onClick={onCommitInlinePriceEdit}
                  aria-label={`Save price for ${security.symbol}`}
                  className="w-7 h-7 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onCancelInlinePriceEdit}
                  aria-label={`Cancel editing price for ${security.symbol}`}
                  className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onStartInlinePriceEdit}
                title="Update unit price"
                className="group text-right px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-blue-400 dark:hover:border-blue-600 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50">
                    {formatUnitPrice(security.unitPrice, currency)}
                  </span>
                  <Pencil className="w-3 h-3 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                </div>
                <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 leading-tight">
                  per unit · {security.priceAsOfDate}
                </p>
              </button>
            )}

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onRefreshPrice}
                disabled={isRefreshingPrice || isBatchRefreshing}
                aria-label={`Refresh price for ${security.symbol}`}
                title={`Lookup latest price for ${security.symbol}`}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingPrice ? "animate-spin text-blue-600 dark:text-blue-400" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={onOpenEditSecurity}
                aria-label={`Edit ${security.symbol}`}
                title={`Edit ${security.symbol}`}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRequestDeleteSecurity}
                aria-label={`Delete ${security.symbol}`}
                title={`Delete ${security.symbol}`}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/80 px-3 py-2 text-xs">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Units
            </p>
            <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {formatSecurityUnits(totalUnits)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Combined Value
            </p>
            <p className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50 mt-0.5 privacy-blur">
              {fmt(totalValue)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Portfolio Share
            </p>
            <p className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 mt-0.5">
              {totalPortfolioBalance > 0 ? `${sharePct.toFixed(1)}%` : "—"}
            </p>
          </div>
        </div>

        <SecurityAllocationSummary security={security} />
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800/90 bg-slate-50/40 dark:bg-slate-900/20">
        <div className="px-3.5 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
            <Link2 className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {linkedAssets.length === 0
                ? "No mapped holdings yet"
                : `${linkedAssets.length} mapped ${linkedAssets.length === 1 ? "holding" : "holdings"}`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAddAssetWithSecurity}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            Map holding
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

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return securityEntries;
    return securityEntries.filter(
      (entry) =>
        entry.security.symbol.toLowerCase().includes(q) ||
        entry.security.name.toLowerCase().includes(q) ||
        (entry.security.notes ?? "").toLowerCase().includes(q),
    );
  }, [searchQuery, securityEntries]);

  const totalMappedHoldingsCount = useMemo(
    () => securityEntries.reduce((sum, e) => sum + e.linkedAssets.length, 0),
    [securityEntries],
  );
  const totalMappedValue = useMemo(
    () => securityEntries.reduce((sum, e) => sum + e.totalValue, 0),
    [securityEntries],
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

  const activeQuoteConfig = resolveActiveQuoteConfig({
    provider: stockQuoteProvider,
    alphaVantageApiKey,
    finnhubApiKey,
  });

  const handleRefreshSingleSecurity = async (sec: FireSecurity) => {
    const { provider, apiKey, meta } = resolveActiveQuoteConfig({
      provider: stockQuoteProvider,
      alphaVantageApiKey,
      finnhubApiKey,
    });
    if (!apiKey) {
      setQuoteStatus({
        tone: "warning",
        title: `Add your ${meta.label} API key in Settings → Stock Quotes to look up prices.`,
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

  const handleRefreshAllPrices = async () => {
    if (securities.length === 0) return;
    const { provider, apiKey, meta } = resolveActiveQuoteConfig({
      provider: stockQuoteProvider,
      alphaVantageApiKey,
      finnhubApiKey,
    });
    if (!apiKey) {
      setQuoteStatus({
        tone: "warning",
        title: `Add your ${meta.label} API key in Settings → Stock Quotes to refresh prices.`,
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

    const batch = await fetchStockQuotes(
      securities.map((s) => ({ id: s.id, symbol: s.symbol })),
      provider,
      apiKey,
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

    if (updatesById.size > 0) {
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
    }

    const summary = formatBatchQuoteSummary(batch, provider);
    setQuoteStatus({
      tone: summary.tone,
      title: summary.title,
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
            Stocks & ETFs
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
                title={`Manually fetch latest prices from ${activeQuoteConfig.meta.label} (uses 1 request per ticker)`}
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
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1.5 ${
            quoteStatus.tone === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300"
              : quoteStatus.tone === "warning"
                ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300"
                : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{quoteStatus.title}</span>
              {quoteStatus.missingKey && onGoToQuoteSettings && (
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
              onClick={() => setQuoteStatus(null)}
              aria-label="Dismiss quote status message"
              className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {quoteStatus.errors && quoteStatus.errors.length > 0 && (
            <ul className="space-y-0.5 text-[11px] opacity-90">
              {quoteStatus.errors.map((item) => (
                <li key={`${item.symbol}-${item.error}`}>
                  <span className="font-mono font-semibold">{item.symbol}</span>
                  : {item.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {securities.length === 0 ? (
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <LineChart className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Track shared Stocks & ETFs in one place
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tracked Stocks & ETFs
              </p>
              <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50 mt-0.5">
                {securities.length}
              </p>
            </div>
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mapped Holdings Value
              </p>
              <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50 mt-0.5 privacy-blur">
                {fmt(totalMappedValue)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mapped Account Holdings
              </p>
              <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50 mt-0.5">
                {totalMappedHoldingsCount}
              </p>
            </div>
          </div>

          {securities.length > 3 && (
            <div className="relative max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ticker or security name…"
                aria-label="Search stocks and ETFs"
                className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 text-xs bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          )}

          {filteredEntries.length === 0 ? (
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No stocks or ETFs match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="space-y-3">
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
