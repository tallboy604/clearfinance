import {
  Building2,
  Eye,
  Info,
  Layers,
  Plus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { FirePortfolioAsset, FireSecurity } from "../types/fire";
import { HierarchyAssetCard } from "./FirePortfolioHierarchySections";

export function HierarchyHeaderBar({
  hasActiveNode,
  viewMode,
  onChangeViewMode,
  onGoToPeople,
  onOpenAddInstitution,
  onOpenAddAccount,
  onOpenAddAsset,
}: {
  hasActiveNode: boolean;
  viewMode: "account" | "security";
  onChangeViewMode: (next: "account" | "security") => void;
  onGoToPeople: () => void;
  onOpenAddInstitution: () => void;
  onOpenAddAccount: () => void;
  onOpenAddAsset: () => void;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Assets
          </h2>
          <fieldset
            aria-label="Asset grouping"
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900/60 p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode("account")}
              aria-pressed={viewMode === "account"}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                viewMode === "account"
                  ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Building2 className="w-3 h-3 shrink-0" />
              <span>By Account</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode("security")}
              aria-pressed={viewMode === "security"}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                viewMode === "security"
                  ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Layers className="w-3 h-3 shrink-0" />
              <span>By Stock / ETF</span>
            </button>
          </fieldset>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {viewMode === "security"
            ? "View shared Stocks & ETFs grouped across accounts alongside manual holdings."
            : "Select a financial institution to view and manage its accounts and assets."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 self-start lg:self-auto">
        <button
          type="button"
          onClick={onGoToPeople}
          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>People</span>
        </button>
        <button
          type="button"
          onClick={onOpenAddInstitution}
          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Add FI</span>
        </button>
        <button
          type="button"
          onClick={onOpenAddAccount}
          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <Wallet className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Add Account</span>
        </button>
        <button
          type="button"
          onClick={onOpenAddAsset}
          aria-label={hasActiveNode ? "Add Asset" : "Add Asset"}
          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Add Asset</span>
        </button>
      </div>
    </div>
  );
}

export function InstitutionDeleteNotice({
  notice,
  onDismiss,
}: {
  notice: { name: string; accountCount: number; assetCount: number };
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs text-amber-900 dark:text-amber-200"
    >
      <div className="flex items-start gap-2 min-w-0">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <span>
          <strong>{notice.name}</strong> cannot be removed because it contains{" "}
          {notice.accountCount} account(s) and {notice.assetCount} asset(s).
          Move or remove them first.
        </span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notice"
        className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function HierarchyEmptyState({
  onOpenAddInstitution,
  onOpenAddAccount,
}: {
  onOpenAddInstitution: () => void;
  onOpenAddAccount: () => void;
}) {
  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
      <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
        <Building2 className="w-5 h-5" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Start with your first Financial Institution
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add a bank or brokerage (like Wealthsimple, Questrade, or TD Bank),
          then nest your accounts and holdings underneath it.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenAddInstitution}
          className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add First Institution
        </button>
        <button
          type="button"
          onClick={onOpenAddAccount}
          className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Wallet className="w-3.5 h-3.5" />
          Add Account
        </button>
      </div>
    </section>
  );
}

export function HierarchyFilteredEmptyState({
  onlyHiddenByActiveFilter,
  inactiveCount,
  activeReferenceDate,
  hasCustomFilterOrDate,
  onShowInactive,
  onReset,
}: {
  onlyHiddenByActiveFilter: boolean;
  inactiveCount: number;
  activeReferenceDate: string;
  hasCustomFilterOrDate: boolean;
  onShowInactive: () => void;
  onReset: () => void;
}) {
  const message = onlyHiddenByActiveFilter
    ? `All ${inactiveCount} item${inactiveCount === 1 ? " is" : "s are"} inactive on ${activeReferenceDate}.`
    : "No institutions, accounts, or assets match your current filters.";
  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2.5">
      <p className="text-xs text-slate-500 dark:text-slate-400">{message}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onlyHiddenByActiveFilter && (
          <button
            type="button"
            onClick={onShowInactive}
            className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Show inactive items
          </button>
        )}
        {hasCustomFilterOrDate && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>
    </section>
  );
}

export function UnassignedAssetsPanel({
  assets,
  securityById,
  totalBalance,
  fmt,
  onOpenEditAsset,
  onDeleteAsset,
}: {
  assets: FirePortfolioAsset[];
  securityById?: ReadonlyMap<string, FireSecurity>;
  totalBalance: number;
  fmt: (val: number) => string;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
}) {
  return (
    <section
      role="tabpanel"
      aria-label="Unassigned assets"
      className="bg-white dark:bg-[#161D22] border border-amber-200 dark:border-amber-900/70 rounded-xl overflow-hidden shadow-xs"
    >
      <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/25 border-b border-amber-200/80 dark:border-amber-900/60">
        <h3 className="font-display font-semibold text-sm text-amber-900 dark:text-amber-200">
          Unassigned Assets ({assets.length})
        </h3>
        <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
          Click any asset below to assign it to an account.
        </p>
      </div>
      <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2">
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
    </section>
  );
}
