import {
  Building2,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Wallet,
} from "lucide-react";
import type {
  FireAccount,
  FireAccountCategory,
  FirePerson,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FireSecurity,
} from "../types/fire";
import { maskAccountNumber } from "../utils/defaults";
import {
  FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS,
  STANDARD_ASSET_CLASSES,
} from "../utils/fireDefaults";
import {
  formatActiveDateRange,
  formatSecurityUnits,
  formatShortActiveStatusLabel,
  getAssetClassAllocationBreakdown,
  getGeographyAllocationBreakdown,
  getInstitutionKey,
  getOwnerDisplayName,
} from "../utils/firePortfolio";
import {
  getAccountCategoryLabel,
  getAccountSurfaceClasses,
  getAccountTaxLabel,
  getStatusDateToneClass,
  type HierarchyAccountNode,
  type HierarchyInstitutionNode,
  type HierarchyStatusFilter,
} from "../utils/firePortfolioHierarchy";
import { PersonBadge } from "./PersonBadge";

export const UNASSIGNED_KEY = "__UNASSIGNED__";

function AccountCategoryIcon({ category }: { category: FireAccountCategory }) {
  if (category === "investment") {
    return (
      <Landmark className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
    );
  }
  if (category === "cash") {
    return (
      <PiggyBank className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
    );
  }
  return (
    <Wallet className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
  );
}

export function HierarchyAssetCard({
  asset,
  securityById,
  totalBalance,
  fmt,
  onOpenEditAsset,
  onDeleteAsset,
}: {
  asset: FirePortfolioAsset;
  securityById?: ReadonlyMap<string, FireSecurity>;
  totalBalance: number;
  fmt: (val: number) => string;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
}) {
  const linkedSecurity = asset.securityId
    ? (securityById?.get(asset.securityId) ?? null)
    : null;
  const sharePct =
    totalBalance > 0 ? (Math.max(0, asset.value) / totalBalance) * 100 : 0;
  const allocBreakdown = getAssetClassAllocationBreakdown(
    asset,
    STANDARD_ASSET_CLASSES,
    securityById,
  );
  const geoBreakdown = getGeographyAllocationBreakdown(asset, securityById);

  return (
    <div className="group relative flex flex-col justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-[#161D22] border border-slate-200/90 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-600/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-xs transition-all min-w-0">
      <button
        type="button"
        onClick={() => onOpenEditAsset(asset)}
        aria-label={`Edit asset ${asset.name}`}
        className="absolute inset-0 z-0 cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      />
      <div className="relative flex items-start justify-between gap-1.5 min-w-0 pointer-events-none">
        <p
          title={asset.name}
          className="font-semibold text-xs text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 min-h-[2rem] min-w-0 flex-1"
        >
          {asset.name}
        </p>
        <div className="relative z-10 pointer-events-auto flex items-center gap-0.5 -mr-1 -mt-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenEditAsset(asset);
            }}
            aria-label={`Edit ${asset.name}`}
            title={`Edit ${asset.name}`}
            className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteAsset(asset.id);
            }}
            aria-label={`Delete ${asset.name}`}
            title={`Delete ${asset.name}`}
            className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="relative pointer-events-none space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80 min-w-0">
        <div className="flex items-baseline justify-between gap-1.5">
          <p className="font-mono tabular-nums font-bold text-xs sm:text-[13px] text-slate-900 dark:text-slate-50 truncate leading-tight">
            {fmt(asset.value)}
          </p>
          <p className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 shrink-0 leading-tight">
            {sharePct.toFixed(1)}%
          </p>
        </div>
        {linkedSecurity && (
          <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums leading-tight min-w-0">
            <span className="font-semibold text-blue-600 dark:text-blue-400 truncate">
              {linkedSecurity.symbol}
            </span>
            <span className="text-slate-500 dark:text-slate-400 shrink-0 truncate">
              {formatSecurityUnits(asset.units)} ×{" "}
              {linkedSecurity.unitPrice.toFixed(2)}
            </span>
          </div>
        )}

        <div className="space-y-1">
          {allocBreakdown.items.length === 0 ? (
            <p className="text-[10px] text-amber-600 dark:text-amber-400 leading-tight truncate">
              Unclassified (click to assign)
            </p>
          ) : (
            <>
              <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
                {allocBreakdown.items.map((item) => (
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
              <div className="flex flex-col gap-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                {allocBreakdown.items.map((item) => (
                  <div
                    key={item.assetClassId}
                    className="flex items-center justify-between gap-1 min-w-0"
                  >
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-slate-600 dark:text-slate-300">
                        {item.shortName}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {item.percentage}%
                    </span>
                  </div>
                ))}
                {allocBreakdown.unallocatedPct > 0.01 && (
                  <span className="text-amber-600 dark:text-amber-400 font-mono tabular-nums truncate">
                    {allocBreakdown.unallocatedPct.toFixed(0)}% unallocated
                  </span>
                )}
              </div>
            </>
          )}

          {geoBreakdown.items.length > 0 && (
            <div className="pt-1 mt-1 border-t border-slate-100/90 dark:border-slate-800/70 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                {geoBreakdown.items.map((g, idx) => (
                  <span
                    key={g.geographyId}
                    className="inline-flex items-center gap-0.5 whitespace-nowrap"
                  >
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className="text-slate-300 dark:text-slate-600 mr-0.5"
                      >
                        ·
                      </span>
                    )}
                    <span>{g.shortName}</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {g.percentage}%
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function HierarchyFilterBar({
  isFilterExpanded,
  filterSummary,
  statusFilter,
  activeReferenceDate,
  todayIso,
  searchQuery,
  filterOwner,
  filterType,
  people,
  totalInactiveCount,
  hasCustomFilterOrDate,
  activeAccountCount,
  allActiveAccountsExpanded,
  instCount,
  visibleAccountCount,
  visibleAssetCount,
  onToggleExpanded,
  onChangeStatus,
  onChangeAsOfDate,
  onChangeSearch,
  onChangeOwner,
  onChangeType,
  onReset,
  onToggleExpandAccounts,
}: {
  isFilterExpanded: boolean;
  filterSummary: string;
  statusFilter: HierarchyStatusFilter;
  activeReferenceDate: string;
  todayIso: string;
  searchQuery: string;
  filterOwner: string;
  filterType: "__ALL__" | FirePortfolioAssetType;
  people: FirePerson[];
  totalInactiveCount: number;
  hasCustomFilterOrDate: boolean;
  activeAccountCount: number;
  allActiveAccountsExpanded: boolean;
  instCount: number;
  visibleAccountCount: number;
  visibleAssetCount: number;
  onToggleExpanded: () => void;
  onChangeStatus: (next: HierarchyStatusFilter) => void;
  onChangeAsOfDate: (next: string) => void;
  onChangeSearch: (next: string) => void;
  onChangeOwner: (next: string) => void;
  onChangeType: (next: "__ALL__" | FirePortfolioAssetType) => void;
  onReset: () => void;
  onToggleExpandAccounts: () => void;
}) {
  return (
    <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={isFilterExpanded}
          className="inline-flex items-center gap-2 text-left group cursor-pointer min-w-0"
        >
          <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0">
            Filters
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-[180px] sm:max-w-md">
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

        <div className="flex items-center gap-2.5 text-xs">
          {totalInactiveCount > 0 && statusFilter !== "inactive" && (
            <button
              type="button"
              onClick={() =>
                onChangeStatus(statusFilter === "active" ? "all" : "active")
              }
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              {statusFilter === "active" ? (
                <>
                  <Eye className="w-3 h-3 text-slate-500" />
                  <span>Show inactive ({totalInactiveCount})</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3 h-3 text-slate-500" />
                  <span>Hide inactive ({totalInactiveCount})</span>
                </>
              )}
            </button>
          )}
          {hasCustomFilterOrDate && (
            <button
              type="button"
              onClick={onReset}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          {activeAccountCount > 0 && (
            <button
              type="button"
              onClick={onToggleExpandAccounts}
              className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              {allActiveAccountsExpanded
                ? "Collapse accounts"
                : "Expand accounts"}
            </button>
          )}
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700">
            |
          </span>
          <span className="hidden sm:inline font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {instCount} FI · {visibleAccountCount} acct · {visibleAssetCount}{" "}
            asset
          </span>
        </div>
      </div>

      {isFilterExpanded && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onChangeSearch(e.target.value)}
                placeholder="Search FIs, accounts, assets…"
                aria-label="Filter institutions, accounts, and assets"
                className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
            <select
              aria-label="Filter by owner"
              value={filterOwner}
              onChange={(e) => onChangeOwner(e.target.value)}
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="__ALL__">All owners</option>
              <option value="__JOINT__">Joint</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name ||
                    (p.role === "primary" ? "Primary Planner" : p.role)}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by asset type"
              value={filterType}
              onChange={(e) =>
                onChangeType(
                  e.target.value as "__ALL__" | FirePortfolioAssetType,
                )
              }
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="__ALL__">All asset types</option>
              {FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 items-end">
            <div>
              <label
                htmlFor="hierarchy-status-filter"
                className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                Active Status
              </label>
              <select
                id="hierarchy-status-filter"
                aria-label="Filter by active status"
                value={statusFilter}
                onChange={(e) =>
                  onChangeStatus(e.target.value as HierarchyStatusFilter)
                }
                className="w-full min-h-[34px] px-2.5 py-1 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                <option value="active">Active on date</option>
                <option value="all">All (incl. inactive)</option>
                <option value="inactive">Inactive / upcoming only</option>
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="hierarchy-as-of-date"
                  className="text-[10px] font-medium text-slate-500 dark:text-slate-400"
                >
                  Check Active As Of
                </label>
                {activeReferenceDate !== todayIso && (
                  <button
                    type="button"
                    onClick={() => onChangeAsOfDate(todayIso)}
                    className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Today
                  </button>
                )}
              </div>
              <input
                id="hierarchy-as-of-date"
                type="date"
                value={activeReferenceDate}
                onChange={(e) => onChangeAsOfDate(e.target.value || todayIso)}
                className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MobileInstitutionTab({
  node,
  isSelected,
  totalBalance,
  fmt,
  onSelect,
}: {
  node: HierarchyInstitutionNode;
  isSelected: boolean;
  totalBalance: number;
  fmt: (val: number) => string;
  onSelect: () => void;
}) {
  const instSharePct =
    totalBalance > 0 ? (node.totalValue / totalBalance) * 100 : 0;
  const isInstInactive = node.instStatus !== "active";

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isSelected}
      onClick={onSelect}
      className={`shrink-0 min-w-[152px] max-w-[200px] text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
        isSelected
          ? "border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 shadow-xs"
          : isInstInactive
            ? "border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-[#161D22] opacity-75"
            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800/40"
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <p
          className={`text-xs font-semibold truncate ${
            isSelected
              ? "text-blue-700 dark:text-blue-300"
              : "text-slate-900 dark:text-slate-100"
          }`}
        >
          {node.institution}
        </p>
        {node.instStatus === "inactive" && (
          <span className="text-[9.5px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded px-1 py-0.5 leading-none shrink-0">
            Closed
          </span>
        )}
      </div>
      <p className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-50 mt-0.5">
        {fmt(node.totalValue)}
      </p>
      <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
        {node.accountNodes.length} acct · {node.totalAssetCount} asset
        {totalBalance > 0 ? ` · ${instSharePct.toFixed(0)}%` : ""}
      </p>
    </button>
  );
}

export function MobileInstitutionSwitcher({
  hierarchyNodes,
  unassignedCount,
  showingUnassigned,
  activeInstitution,
  totalBalance,
  fmt,
  onSelectKey,
  onOpenAddInstitution,
}: {
  hierarchyNodes: HierarchyInstitutionNode[];
  unassignedCount: number;
  showingUnassigned: boolean;
  activeInstitution: string | null;
  totalBalance: number;
  fmt: (val: number) => string;
  onSelectKey: (key: string) => void;
  onOpenAddInstitution: () => void;
}) {
  return (
    <div className="lg:hidden space-y-1.5">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Institutions ({hierarchyNodes.length})
        </span>
        <button
          type="button"
          onClick={onOpenAddInstitution}
          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          Add FI
        </button>
      </div>
      <div
        role="tablist"
        aria-label="Choose financial institution"
        className="flex items-stretch gap-2 overflow-x-auto pb-1 thin-scrollbar"
      >
        {hierarchyNodes.map((node) => (
          <MobileInstitutionTab
            key={node.institution}
            node={node}
            isSelected={
              !showingUnassigned && activeInstitution === node.institution
            }
            totalBalance={totalBalance}
            fmt={fmt}
            onSelect={() => onSelectKey(getInstitutionKey(node.institution))}
          />
        ))}
        {unassignedCount > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={showingUnassigned}
            onClick={() => onSelectKey(UNASSIGNED_KEY)}
            className={`shrink-0 min-w-[140px] text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
              showingUnassigned
                ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40 shadow-xs"
                : "border-amber-200 dark:border-amber-900/70 bg-amber-50/40 dark:bg-[#161D22]"
            }`}
          >
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 truncate">
              Unassigned
            </p>
            <p className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
              {unassignedCount} asset{unassignedCount === 1 ? "" : "s"}
            </p>
          </button>
        )}
      </div>
    </div>
  );
}

function DesktopInstitutionRow({
  node,
  isSelected,
  totalBalance,
  fmt,
  onSelect,
}: {
  node: HierarchyInstitutionNode;
  isSelected: boolean;
  totalBalance: number;
  fmt: (val: number) => string;
  onSelect: () => void;
}) {
  const instSharePct =
    totalBalance > 0 ? (node.totalValue / totalBalance) * 100 : 0;
  const isInstInactive = node.instStatus !== "active";
  const instDateLabel = node.instRange
    ? formatShortActiveStatusLabel(
        node.instStatus,
        node.instRange.activeFrom,
        node.instRange.activeTo,
      )
    : null;
  const statusShort =
    node.instStatus === "inactive"
      ? "Closed"
      : node.instStatus === "upcoming"
        ? "Soon"
        : "";

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isSelected}
      onClick={onSelect}
      className={`w-full text-left px-3.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
        isSelected
          ? "bg-blue-50/80 dark:bg-blue-950/35 border-l-blue-600"
          : "border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40"
      } ${isInstInactive && !isSelected ? "opacity-70" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold truncate ${
            isSelected
              ? "text-blue-700 dark:text-blue-300"
              : "text-slate-900 dark:text-slate-100"
          }`}
        >
          {node.institution}
        </span>
        {instDateLabel && statusShort && (
          <span
            className={`text-[10px] font-mono tabular-nums shrink-0 ${getStatusDateToneClass(node.instStatus)}`}
          >
            {statusShort}
          </span>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 mt-0.5">
        <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50">
          {fmt(node.totalValue)}
        </span>
        {totalBalance > 0 && (
          <span className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
            {instSharePct.toFixed(1)}%
          </span>
        )}
      </div>
      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
        {node.accountNodes.length} acct · {node.totalAssetCount} asset
      </p>
    </button>
  );
}

export function DesktopInstitutionSidebar({
  hierarchyNodes,
  unassignedCount,
  showingUnassigned,
  activeInstitution,
  totalBalance,
  fmt,
  onSelectKey,
  onOpenAddInstitution,
}: {
  hierarchyNodes: HierarchyInstitutionNode[];
  unassignedCount: number;
  showingUnassigned: boolean;
  activeInstitution: string | null;
  totalBalance: number;
  fmt: (val: number) => string;
  onSelectKey: (key: string) => void;
  onOpenAddInstitution: () => void;
}) {
  return (
    <aside
      aria-label="Financial institutions"
      className="hidden lg:flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs lg:sticky lg:top-4 max-h-[calc(100vh-8rem)]"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Institutions ({hierarchyNodes.length})
        </h3>
        <button
          type="button"
          onClick={onOpenAddInstitution}
          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          Add
        </button>
      </div>
      <div
        role="tablist"
        aria-orientation="vertical"
        aria-label="Select financial institution"
        className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scrollbar"
      >
        {hierarchyNodes.map((node) => (
          <DesktopInstitutionRow
            key={node.institution}
            node={node}
            isSelected={
              !showingUnassigned && activeInstitution === node.institution
            }
            totalBalance={totalBalance}
            fmt={fmt}
            onSelect={() => onSelectKey(getInstitutionKey(node.institution))}
          />
        ))}
        {unassignedCount > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={showingUnassigned}
            onClick={() => onSelectKey(UNASSIGNED_KEY)}
            className={`w-full text-left px-3.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
              showingUnassigned
                ? "bg-amber-50 dark:bg-amber-950/35 border-l-amber-500"
                : "border-l-transparent bg-amber-50/30 dark:bg-amber-950/15 hover:bg-amber-50/70 dark:hover:bg-amber-950/30"
            }`}
          >
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
              Unassigned Assets
            </p>
            <p className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
              {unassignedCount} asset{unassignedCount === 1 ? "" : "s"} need
              account
            </p>
          </button>
        )}
      </div>
    </aside>
  );
}

function HierarchyAccountCard({
  accountNode,
  people,
  securityById,
  totalBalance,
  isCollapsed,
  isNumberRevealed,
  fmt,
  onToggleCollapse,
  onToggleRevealNumber,
  onOpenAddAsset,
  onOpenEditAccount,
  onAttemptDeleteAccount,
  onOpenEditAsset,
  onDeleteAsset,
}: {
  accountNode: HierarchyAccountNode;
  people: FirePerson[];
  securityById?: ReadonlyMap<string, FireSecurity>;
  totalBalance: number;
  isCollapsed: boolean;
  isNumberRevealed: boolean;
  fmt: (val: number) => string;
  onToggleCollapse: () => void;
  onToggleRevealNumber: () => void;
  onOpenAddAsset: (preset?: {
    institution?: string;
    accountId?: string;
  }) => void;
  onOpenEditAccount: (acct: FireAccount) => void;
  onAttemptDeleteAccount: (id: string) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
}) {
  const { account, assets, totalAssetCount, totalValue, activeStatus } =
    accountNode;
  const ownerName = getOwnerDisplayName(
    account.ownerId ?? null,
    people,
    account.ownerId ? undefined : account.jointOwnerIds,
  );
  const taxLabel = getAccountTaxLabel(account.taxType);
  const categoryLabel = getAccountCategoryLabel(account.category);
  const acctSharePct = totalBalance > 0 ? (totalValue / totalBalance) * 100 : 0;
  const ownDateLabel = formatActiveDateRange(
    account.activeFrom,
    account.activeTo,
  );
  const acctDateLabel = !activeStatus.isActive
    ? `${activeStatus.source === "institution" ? "FI " : ""}${
        formatShortActiveStatusLabel(
          activeStatus.status,
          activeStatus.activeFrom,
          activeStatus.activeTo,
        ) ?? ""
      }`
    : ownDateLabel;
  const surface = getAccountSurfaceClasses(activeStatus.isActive);

  return (
    <div className={`${surface.container} overflow-hidden transition-opacity`}>
      <div
        className={`px-3 py-2 flex items-center justify-between gap-2 ${surface.header}`}
      >
        <div className="relative min-w-0 flex-1 flex items-center gap-2 text-left group">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!isCollapsed}
            aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${account.name}`}
            className="absolute inset-0 z-0 cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
          <span className="relative pointer-events-none text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0">
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
          <span
            className={`relative pointer-events-none w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${surface.iconBadge}`}
          >
            <AccountCategoryIcon category={account.category} />
          </span>
          <div className="relative pointer-events-none min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
              <span
                className={`font-semibold text-xs sm:text-[13px] truncate ${
                  activeStatus.status === "inactive"
                    ? "text-slate-600 dark:text-slate-300"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                {account.name}
              </span>
              {activeStatus.status === "inactive" && (
                <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded px-1.5 py-0.5 leading-none shrink-0">
                  Closed
                </span>
              )}
              <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                {taxLabel}
              </span>
              {acctDateLabel && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-mono tabular-nums ${getStatusDateToneClass(activeStatus.status)}`}
                >
                  <Calendar className="w-2.5 h-2.5 shrink-0" />
                  {acctDateLabel}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
              <PersonBadge
                personId={account.ownerId ?? null}
                people={people}
                jointOwnerIds={
                  account.ownerId ? undefined : account.jointOwnerIds
                }
                iconClassName="w-3 h-3 shrink-0"
                className="text-[10.5px] font-medium px-1.5 py-0.5 rounded"
                showJointIcon
              >
                {ownerName}
              </PersonBadge>
              <span aria-hidden="true">·</span>
              <span>{categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {totalAssetCount} asset{totalAssetCount === 1 ? "" : "s"}
              </span>
              {account.accountNumber && (
                <AccountNumberRevealChip
                  accountName={account.name}
                  accountNumber={account.accountNumber}
                  isRevealed={isNumberRevealed}
                  onToggle={onToggleRevealNumber}
                />
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="text-right mr-1">
            <p className="font-mono tabular-nums font-semibold text-xs text-slate-900 dark:text-slate-100 leading-tight">
              {fmt(totalValue)}
            </p>
            {totalBalance > 0 && (
              <p className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 leading-tight">
                {acctSharePct.toFixed(1)}%
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenAddAsset({
                institution: account.institution,
                accountId: account.id,
              })
            }
            title={`Add asset to ${account.name}`}
            className="min-h-[26px] px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-blue-700 dark:text-blue-300 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3 shrink-0" />
            <span className="hidden md:inline">Asset</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenEditAccount(account)}
            aria-label={`Edit ${account.name}`}
            title={`Edit ${account.name}`}
            className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAttemptDeleteAccount(account.id)}
            aria-label={`Delete ${account.name}`}
            title={`Delete ${account.name}`}
            className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-2.5">
          {assets.length === 0 ? (
            <div className="px-2 py-2 border border-dashed border-slate-300/70 dark:border-slate-700 rounded-lg flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>No assets recorded in this account yet.</span>
              <button
                type="button"
                onClick={() =>
                  onOpenAddAsset({
                    institution: account.institution,
                    accountId: account.id,
                  })
                }
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline whitespace-nowrap cursor-pointer"
              >
                + Add Asset
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2">
              {assets.map((asset) => (
                <HierarchyAssetCard
                  key={asset.id}
                  asset={asset}
                  securityById={securityById}
                  totalBalance={totalBalance}
                  fmt={fmt}
                  onOpenEditAsset={onOpenEditAsset}
                  onDeleteAsset={onDeleteAsset}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AccountNumberRevealChip({
  accountName,
  accountNumber,
  isRevealed,
  onToggle,
}: {
  accountName: string;
  accountNumber: string;
  isRevealed: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <span aria-hidden="true">·</span>
      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
        <span>
          {isRevealed ? accountNumber : maskAccountNumber(accountNumber)}
        </span>
        <button
          type="button"
          aria-label={
            isRevealed
              ? `Hide account number for ${accountName}`
              : `Show account number for ${accountName}`
          }
          title={
            isRevealed ? "Mask account number" : "Show full account number"
          }
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          className="relative z-10 pointer-events-auto inline-flex items-center justify-center p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
        >
          {isRevealed ? (
            <EyeOff className="w-3 h-3" />
          ) : (
            <Eye className="w-3 h-3" />
          )}
        </button>
      </span>
    </>
  );
}

export function ActiveInstitutionPanel({
  activeNode,
  hierarchyNodes,
  activeInstIndex,
  people,
  securityById,
  totalBalance,
  collapsedAccounts,
  revealedAccountNumbers,
  fmt,
  onSelectInstKey,
  onToggleAccount,
  onToggleRevealAccountNumber,
  onOpenAddAccount,
  onOpenEditInstitution,
  onAttemptDeleteInstitution,
  onOpenAddAsset,
  onOpenEditAccount,
  onAttemptDeleteAccount,
  onOpenEditAsset,
  onDeleteAsset,
}: {
  activeNode: HierarchyInstitutionNode;
  hierarchyNodes: HierarchyInstitutionNode[];
  activeInstIndex: number;
  people: FirePerson[];
  securityById?: ReadonlyMap<string, FireSecurity>;
  totalBalance: number;
  collapsedAccounts: Set<string>;
  revealedAccountNumbers: Set<string>;
  fmt: (val: number) => string;
  onSelectInstKey: (key: string) => void;
  onToggleAccount: (accountId: string) => void;
  onToggleRevealAccountNumber: (accountId: string) => void;
  onOpenAddAccount: (instName: string) => void;
  onOpenEditInstitution: (instName: string) => void;
  onAttemptDeleteInstitution: (instName: string) => void;
  onOpenAddAsset: (preset?: {
    institution?: string;
    accountId?: string;
  }) => void;
  onOpenEditAccount: (acct: FireAccount) => void;
  onAttemptDeleteAccount: (id: string) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
}) {
  const instSharePct =
    totalBalance > 0 ? (activeNode.totalValue / totalBalance) * 100 : 0;
  const canDeleteInst =
    activeNode.totalAccountCount === 0 && activeNode.totalAssetCount === 0;
  const instDateLabel = activeNode.instRange
    ? formatShortActiveStatusLabel(
        activeNode.instStatus,
        activeNode.instRange.activeFrom,
        activeNode.instRange.activeTo,
      )
    : null;

  return (
    <div
      key={activeNode.institution}
      role="tabpanel"
      aria-label={`${activeNode.institution} accounts and assets`}
      className="space-y-3"
    >
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0 flex items-center gap-2.5">
          {hierarchyNodes.length > 1 && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] shrink-0">
              <button
                type="button"
                disabled={activeInstIndex <= 0}
                onClick={() => {
                  if (activeInstIndex > 0) {
                    onSelectInstKey(
                      getInstitutionKey(
                        hierarchyNodes[activeInstIndex - 1].institution,
                      ),
                    );
                  }
                }}
                aria-label="Previous financial institution"
                className="w-7 h-7 flex items-center justify-center rounded-l-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={activeInstIndex >= hierarchyNodes.length - 1}
                onClick={() => {
                  if (activeInstIndex < hierarchyNodes.length - 1) {
                    onSelectInstKey(
                      getInstitutionKey(
                        hierarchyNodes[activeInstIndex + 1].institution,
                      ),
                    );
                  }
                }}
                aria-label="Next financial institution"
                className="w-7 h-7 flex items-center justify-center rounded-r-lg border-l border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
          <span className="w-8 h-8 rounded-lg bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate">
                {activeNode.institution}
              </h3>
              {activeNode.instStatus === "inactive" && (
                <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded px-1.5 py-0.5 leading-none shrink-0">
                  Closed
                </span>
              )}
              {instDateLabel && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-mono tabular-nums ${getStatusDateToneClass(activeNode.instStatus)}`}
                >
                  <Calendar className="w-2.5 h-2.5 shrink-0" />
                  {instDateLabel}
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
              {activeNode.totalAccountCount} account
              {activeNode.totalAccountCount === 1 ? "" : "s"} ·{" "}
              {activeNode.totalAssetCount} asset
              {activeNode.totalAssetCount === 1 ? "" : "s"}
              <span className="sm:hidden">
                {" · "}
                {fmt(activeNode.totalValue)}
                {totalBalance > 0 ? ` (${instSharePct.toFixed(1)}%)` : ""}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <div className="text-right hidden sm:block mr-1">
            <p className="font-mono tabular-nums font-bold text-base text-slate-900 dark:text-slate-50 leading-tight">
              {fmt(activeNode.totalValue)}
            </p>
            {totalBalance > 0 && (
              <p className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 leading-tight">
                {instSharePct.toFixed(1)}% of portfolio
              </p>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenAddAccount(activeNode.institution)}
              title={`Add account at ${activeNode.institution}`}
              className="min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span>Account</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenEditInstitution(activeNode.institution)}
              aria-label={`Edit ${activeNode.institution}`}
              title={`Edit ${activeNode.institution}`}
              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-disabled={!canDeleteInst}
              onClick={() => onAttemptDeleteInstitution(activeNode.institution)}
              aria-label={`Delete ${activeNode.institution}`}
              title={
                canDeleteInst
                  ? `Delete ${activeNode.institution}`
                  : "Move or remove linked accounts and assets before deleting"
              }
              className={`min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg transition-colors ${
                canDeleteInst
                  ? "text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  : "text-slate-300 dark:text-slate-700 cursor-not-allowed"
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {activeNode.accountNodes.length === 0 ? (
          <div className="py-6 px-3 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No accounts under {activeNode.institution} yet.
            </p>
            <button
              type="button"
              onClick={() => onOpenAddAccount(activeNode.institution)}
              className="min-h-[32px] px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Account
            </button>
          </div>
        ) : (
          activeNode.accountNodes.map((accountNode) => (
            <HierarchyAccountCard
              key={accountNode.account.id}
              accountNode={accountNode}
              people={people}
              securityById={securityById}
              totalBalance={totalBalance}
              isCollapsed={collapsedAccounts.has(accountNode.account.id)}
              isNumberRevealed={revealedAccountNumbers.has(
                accountNode.account.id,
              )}
              fmt={fmt}
              onToggleCollapse={() => onToggleAccount(accountNode.account.id)}
              onToggleRevealNumber={() =>
                onToggleRevealAccountNumber(accountNode.account.id)
              }
              onOpenAddAsset={onOpenAddAsset}
              onOpenEditAccount={onOpenEditAccount}
              onAttemptDeleteAccount={onAttemptDeleteAccount}
              onOpenEditAsset={onOpenEditAsset}
              onDeleteAsset={onDeleteAsset}
            />
          ))
        )}
      </div>
    </div>
  );
}
