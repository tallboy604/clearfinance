import { Pencil, Plus, Trash2 } from "lucide-react";
import type {
  FireAccount,
  FirePerson,
  FirePortfolioAsset,
  FireSecurity,
} from "../types/fire";
import { formatCurrency } from "../utils/defaults";
import { STANDARD_ASSET_CLASSES } from "../utils/fireDefaults";
import {
  formatSecurityUnits,
  getOwnerDisplayName,
} from "../utils/firePortfolio";
import { HierarchyAssetCard } from "./FirePortfolioHierarchySections";
import { PersonBadge } from "./PersonBadge";

interface FireHierarchyBySecurityViewProps {
  securities: FireSecurity[];
  securityById: ReadonlyMap<string, FireSecurity>;
  visibleAssets: FirePortfolioAsset[];
  accounts: FireAccount[];
  people: FirePerson[];
  currency: string;
  totalBalance: number;
  isFiltered: boolean;
  onOpenAddAsset: (preset?: { securityId?: string }) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
}

interface SecurityHoldingGroup {
  security: FireSecurity;
  holdings: FirePortfolioAsset[];
  totalUnits: number;
  totalValue: number;
}

function buildSecurityHoldingGroups(
  securities: FireSecurity[],
  visibleAssets: FirePortfolioAsset[],
  isFiltered: boolean,
): {
  groups: SecurityHoldingGroup[];
  manualAssets: FirePortfolioAsset[];
} {
  const securityMap = new Map(securities.map((s) => [s.id, s]));
  const groupedAssets = new Map<string, FirePortfolioAsset[]>();
  const manualAssets: FirePortfolioAsset[] = [];

  for (const asset of visibleAssets) {
    if (asset.securityId && securityMap.has(asset.securityId)) {
      const list = groupedAssets.get(asset.securityId) ?? [];
      list.push(asset);
      groupedAssets.set(asset.securityId, list);
    } else {
      manualAssets.push(asset);
    }
  }

  const groups: SecurityHoldingGroup[] = [];
  for (const security of securities) {
    const holdings = groupedAssets.get(security.id) ?? [];
    if (isFiltered && holdings.length === 0) continue;
    const sortedHoldings = [...holdings].sort(
      (a, b) => b.value - a.value || a.name.localeCompare(b.name),
    );
    const totalUnits = sortedHoldings.reduce(
      (sum, asset) => sum + Math.max(0, asset.units ?? 0),
      0,
    );
    const totalValue = sortedHoldings.reduce(
      (sum, asset) => sum + Math.max(0, asset.value),
      0,
    );
    groups.push({
      security,
      holdings: sortedHoldings,
      totalUnits,
      totalValue,
    });
  }

  groups.sort(
    (a, b) =>
      b.totalValue - a.totalValue ||
      a.security.symbol.localeCompare(b.security.symbol),
  );

  manualAssets.sort(
    (a, b) => b.value - a.value || a.name.localeCompare(b.name),
  );

  return { groups, manualAssets };
}

function SecurityGroupCard({
  group,
  accountById,
  people,
  currency,
  totalBalance,
  onOpenAddAsset,
  onOpenEditAsset,
  onDeleteAsset,
}: {
  group: SecurityHoldingGroup;
  accountById: ReadonlyMap<string, FireAccount>;
  people: FirePerson[];
  currency: string;
  totalBalance: number;
  onOpenAddAsset: (preset?: { securityId?: string }) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
}) {
  const { security, holdings, totalUnits, totalValue } = group;
  const sharePct = totalBalance > 0 ? (totalValue / totalBalance) * 100 : 0;
  const allocItems = (security.allocations ?? [])
    .map((al) => {
      const def = STANDARD_ASSET_CLASSES.find((c) => c.id === al.assetClassId);
      return def
        ? {
            id: def.id,
            shortName: def.shortName,
            color: def.color,
            pct: al.percentage,
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/35 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold text-xs tracking-wide px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/70">
              {security.symbol}
            </span>
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
              {security.name}
            </h3>
            <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              {formatCurrency(security.unitPrice, currency, {
                wholeDollars: false,
              })}{" "}
              / unit
            </span>
          </div>
          {allocItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-[10.5px] text-slate-500 dark:text-slate-400">
              {allocItems.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.shortName}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {item.pct}%
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <div className="text-left sm:text-right">
            <p className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-slate-50 leading-tight">
              {formatCurrency(totalValue, currency, { wholeDollars: true })}
              {totalBalance > 0 && (
                <span className="ml-1.5 text-[10px] font-normal text-slate-400 dark:text-slate-500">
                  ({sharePct.toFixed(1)}%)
                </span>
              )}
            </p>
            <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              {formatSecurityUnits(totalUnits)} units · {holdings.length}{" "}
              {holdings.length === 1 ? "account" : "accounts"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAddAsset({ securityId: security.id })}
            className="min-h-[28px] px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-blue-700 dark:text-blue-300 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3 shrink-0" />
            <span>Map Asset</span>
          </button>
        </div>
      </div>

      {holdings.length === 0 ? (
        <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
          <span>No assets mapped to {security.symbol} yet.</span>
          <button
            type="button"
            onClick={() => onOpenAddAsset({ securityId: security.id })}
            className="text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
          >
            + Map to an account
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {holdings.map((asset) => {
            const account = asset.accountId
              ? accountById.get(asset.accountId)
              : undefined;
            const ownerName = getOwnerDisplayName(
              asset.ownerId,
              people,
              asset.ownerId === null ? asset.jointOwnerIds : undefined,
            );
            return (
              <div
                key={asset.id}
                className="group px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenEditAsset(asset)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {asset.name}
                    </span>
                    <PersonBadge
                      personId={asset.ownerId ?? null}
                      people={people}
                      jointOwnerIds={
                        asset.ownerId === null ? asset.jointOwnerIds : undefined
                      }
                      iconClassName="w-3 h-3 shrink-0"
                      className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                      showJointIcon
                    >
                      {ownerName}
                    </PersonBadge>
                    {asset.overrideSecurityAllocations && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400">
                        Custom alloc
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {account
                      ? `${account.institution} · ${account.name}`
                      : `${asset.institution || "Unassigned account"}`}
                  </p>
                </button>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-50 leading-tight">
                      {formatCurrency(asset.value, currency, {
                        wholeDollars: true,
                      })}
                    </p>
                    <p className="font-mono tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight">
                      {formatSecurityUnits(asset.units)} units
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenEditAsset(asset)}
                      aria-label={`Edit ${asset.name}`}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAsset(asset.id)}
                      aria-label={`Delete ${asset.name}`}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function FireHierarchyBySecurityView({
  securities,
  securityById,
  visibleAssets,
  accounts,
  people,
  currency,
  totalBalance,
  isFiltered,
  onOpenAddAsset,
  onOpenEditAsset,
  onDeleteAsset,
}: FireHierarchyBySecurityViewProps) {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const fmtWhole = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });
  const { groups, manualAssets } = buildSecurityHoldingGroups(
    securities,
    visibleAssets,
    isFiltered,
  );

  if (groups.length === 0 && manualAssets.length === 0) {
    return (
      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          No Stocks, ETFs, or Assets match the current view
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add a Stock / ETF or create an asset linked to one from your accounts.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <SecurityGroupCard
          key={group.security.id}
          group={group}
          accountById={accountById}
          people={people}
          currency={currency}
          totalBalance={totalBalance}
          onOpenAddAsset={onOpenAddAsset}
          onOpenEditAsset={onOpenEditAsset}
          onDeleteAsset={onDeleteAsset}
        />
      ))}

      {manualAssets.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/35 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Manual & Unlinked Assets ({manualAssets.length})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Assets valued directly by dollar amount without a linked Stock
                or ETF.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100">
              {fmtWhole(
                manualAssets.reduce((sum, a) => sum + Math.max(0, a.value), 0),
              )}
            </span>
          </div>
          <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2">
            {manualAssets.map((asset) => (
              <HierarchyAssetCard
                key={asset.id}
                asset={asset}
                securityById={securityById}
                totalBalance={totalBalance}
                fmt={fmtWhole}
                onOpenEditAsset={onOpenEditAsset}
                onDeleteAsset={onDeleteAsset}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
