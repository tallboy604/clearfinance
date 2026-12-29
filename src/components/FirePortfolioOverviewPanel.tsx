import React, { useMemo } from 'react';
import { ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import { FireAccount, FireActiveDateRange, FirePerson, FirePortfolioAsset } from '../types/fire';
import { formatCurrency } from '../utils/defaults';
import {
  getPortfolioAssetTypeLabel,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
  UNALLOCATED_ASSET_CLASS_COLOR,
  UNSPECIFIED_GEOGRAPHY_COLOR,
} from '../utils/fireDefaults';
import {
  getOwnerDisplayName,
  getOwnerGroupKey,
  isAssetActiveOnDate,
  PortfolioValuationPoint,
  UNALLOCATED_ASSET_CLASS_ID,
  UNSPECIFIED_GEOGRAPHY_ID,
} from '../utils/firePortfolio';
import { FireSidePanel } from './FireSidePanel';
import { PersonBadge } from './PersonBadge';

export type PortfolioOverviewDrilldown =
  | {
      kind: 'point';
      pointId: string;
      colId?: string;
      colLabel?: string;
      dimension?: 'assetClass' | 'geography';
    }
  | {
      kind: 'assetClass' | 'geography' | 'accountType' | 'institution' | 'owner';
      key: string;
      label: string;
      /** Optional snapshot point; when omitted, uses current portfolio values as of summary.asOfDate */
      point?: PortfolioValuationPoint;
      dimension?: 'assetClass' | 'geography';
      colId?: string;
      colLabel?: string;
    }
  | {
      kind: 'account';
      institution: string;
      accountKey: string;
      accountLabel: string;
      ownerId: string | null;
      jointOwnerIds?: string[];
      ownerLabel: string;
      assetIds: string[];
      point: PortfolioValuationPoint;
      dimension: 'assetClass' | 'geography';
      colId?: string;
      colLabel?: string;
    }
  | {
      kind: 'asset';
      assetId: string;
      point: PortfolioValuationPoint;
      dimension: 'assetClass' | 'geography';
      colId?: string;
      colLabel?: string;
    };

interface FirePortfolioOverviewPanelProps {
  drilldown: PortfolioOverviewDrilldown | null;
  activeSeries: PortfolioValuationPoint[];
  assets: FirePortfolioAsset[];
  accounts: FireAccount[];
  people: FirePerson[];
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  asOfDate: string;
  currency: string;
  dimension: 'assetClass' | 'geography';
  onClose: () => void;
  onChangePoint: (point: PortfolioValuationPoint) => void;
  onEditAsset: (asset: FirePortfolioAsset) => void;
}

interface ContributionRow {
  asset: FirePortfolioAsset;
  ownerId: string | null;
  jointOwnerIds?: string[] | undefined;
  ownerLabel: string;
  accountLabel: string;
  institution: string;
  assetTotal: number;
  amount: number;
  sharePct: number;
}

function getAssetAllocationPct(
  asset: FirePortfolioAsset,
  dimension: 'assetClass' | 'geography',
  colId: string
): number {
  if (dimension === 'geography') {
    const validIds = new Set<string>(STANDARD_GEOGRAPHIES.map((g) => g.id));
    let allocated = 0;
    let match = 0;
    for (const geo of asset.geographyAllocations ?? []) {
      if (!validIds.has(geo.geographyId)) continue;
      const pct = Number.isFinite(geo.percentage)
        ? Math.max(0, Math.min(100, geo.percentage))
        : 0;
      if (pct <= 0) continue;
      const effective = Math.min(pct, Math.max(0, 100 - allocated));
      if (effective <= 0) continue;
      allocated += effective;
      if (geo.geographyId === colId) match += effective;
    }
    return colId === UNSPECIFIED_GEOGRAPHY_ID ? Math.max(0, 100 - allocated) : match;
  }

  const validIds = new Set<string>(STANDARD_ASSET_CLASSES.map((ac) => ac.id));
  let allocated = 0;
  let match = 0;
  for (const alloc of asset.allocations ?? []) {
    if (!validIds.has(alloc.assetClassId)) continue;
    const pct = Number.isFinite(alloc.percentage)
      ? Math.max(0, Math.min(100, alloc.percentage))
      : 0;
    if (pct <= 0) continue;
    const effective = Math.min(pct, Math.max(0, 100 - allocated));
    if (effective <= 0) continue;
    allocated += effective;
    if (alloc.assetClassId === colId) match += effective;
  }
  return colId === UNALLOCATED_ASSET_CLASS_ID ? Math.max(0, 100 - allocated) : match;
}

function getDimensionMeta(dimension: 'assetClass' | 'geography', colId: string) {
  if (dimension === 'geography') {
    if (colId === UNSPECIFIED_GEOGRAPHY_ID) {
      return { name: 'Unspecified', color: UNSPECIFIED_GEOGRAPHY_COLOR };
    }
    const found = STANDARD_GEOGRAPHIES.find((g) => g.id === colId);
    return { name: found?.name ?? 'Geography', color: found?.color ?? UNSPECIFIED_GEOGRAPHY_COLOR };
  }
  if (colId === UNALLOCATED_ASSET_CLASS_ID) {
    return { name: 'Unallocated', color: UNALLOCATED_ASSET_CLASS_COLOR };
  }
  const found = STANDARD_ASSET_CLASSES.find((ac) => ac.id === colId);
  return { name: found?.name ?? 'Asset Class', color: found?.color ?? UNALLOCATED_ASSET_CLASS_COLOR };
}

export function FirePortfolioOverviewPanel({
  drilldown,
  activeSeries,
  assets,
  accounts,
  people,
  institutionActiveRanges,
  asOfDate,
  currency,
  dimension,
  onClose,
  onChangePoint,
  onEditAsset,
}: FirePortfolioOverviewPanelProps) {
  const fmt = (n: number) => formatCurrency(n, currency, { wholeDollars: true });

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const getAssetMeta = (asset: FirePortfolioAsset) => {
    const acct = asset.accountId ? accountById.get(asset.accountId) : undefined;
    const resolvedOwnerId = acct ? acct.ownerId ?? null : asset.ownerId ?? null;
    const resolvedJointOwnerIds =
      resolvedOwnerId === null
        ? acct
          ? acct.jointOwnerIds
          : asset.jointOwnerIds
        : undefined;
    const ownerLabel = getOwnerDisplayName(resolvedOwnerId, people, resolvedJointOwnerIds);
    const inst = (acct?.institution ?? asset.institution).trim() || 'Unspecified';
    const acctName = acct?.name ?? getPortfolioAssetTypeLabel(asset.type);
    return {
      ownerId: resolvedOwnerId,
      jointOwnerIds: resolvedJointOwnerIds,
      ownerLabel,
      accountLabel: `${inst} · ${acctName}`,
      institution: inst,
    };
  };

  const getAssetValue = (asset: FirePortfolioAsset, point?: PortfolioValuationPoint): number => {
    if (point) {
      return Math.max(0, point.assetValues[asset.id] ?? 0);
    }
    const enforceActive = accountById.size > 0 || Boolean(institutionActiveRanges);
    const isActive =
      !enforceActive || isAssetActiveOnDate(asset, asOfDate, accountById, institutionActiveRanges);
    return isActive && Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0;
  };

  const activePointInfo = useMemo(() => {
    if (!drilldown || drilldown.kind !== 'point') return null;
    const idx = activeSeries.findIndex((p) => p.id === drilldown.pointId);
    const point = idx >= 0 ? activeSeries[idx] : null;
    return point ? { point, idx } : null;
  }, [activeSeries, drilldown]);

  if (!drilldown) return null;

  const renderAssetRow = (row: ContributionRow, showAllocPct: boolean) => (
    <div
      key={row.asset.id}
      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl"
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
          {row.asset.name}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate">{row.accountLabel}</span>
          <PersonBadge
            personId={row.ownerId}
            people={people}
            jointOwnerIds={row.jointOwnerIds}
            iconClassName="w-2.5 h-2.5 shrink-0"
            className="text-[10px] font-medium px-1.5 py-0.5 rounded"
            showJointIcon
          >
            {row.ownerLabel}
          </PersonBadge>
          {showAllocPct && Math.abs(row.sharePct - 100) > 0.05 && (
            <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
              {row.sharePct.toFixed(1)}% of {fmt(row.assetTotal)}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <p className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 privacy-blur">
            {fmt(row.amount)}
          </p>
          {!showAllocPct && row.assetTotal > 0 && row.sharePct < 99.95 && (
            <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {row.sharePct.toFixed(1)}%
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onEditAsset(row.asset);
          }}
          aria-label={`Edit ${row.asset.name}`}
          title={`Edit ${row.asset.name}`}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  // Build view data per drilldown kind
  let title = '';
  let subtitle = '';
  let stepControls:
    | {
        canPrev: boolean;
        canNext: boolean;
        onPrev: () => void;
        onNext: () => void;
        prevLabel?: string;
        nextLabel?: string;
      }
    | undefined;
  let summaryStrip: React.ReactNode = null;
  let content: React.ReactNode = null;

  if (drilldown.kind === 'point') {
    if (!activePointInfo) return null;
    const { point, idx } = activePointInfo;
    const dim = drilldown.dimension ?? dimension;
    const focusColId = drilldown.colId;
    const focusMeta = focusColId ? getDimensionMeta(dim, focusColId) : null;

    title = focusMeta ? `${focusMeta.name} · ${point.year}` : `Portfolio · ${point.date}`;
    subtitle = focusMeta
      ? `As of ${point.date} · ${dim === 'geography' ? 'Geography' : 'Asset Class'} breakdown`
      : point.note
        ? `${point.year} snapshot · ${point.note}`
        : `${point.year} valuation snapshot`;

    if (activeSeries.length > 1 && !focusColId) {
      stepControls = {
        canPrev: idx > 0,
        canNext: idx < activeSeries.length - 1,
        onPrev: () => onChangePoint(activeSeries[idx - 1]),
        onNext: () => onChangePoint(activeSeries[idx + 1]),
        prevLabel: 'Previous snapshot',
        nextLabel: 'Next snapshot',
      };
    }

    const mixItems =
      dim === 'geography'
        ? [
            ...STANDARD_GEOGRAPHIES.map((g) => ({
              id: g.id as string,
              name: g.name,
              color: g.color,
              amount: point.byGeography[g.id]?.amount ?? 0,
              pct: point.byGeography[g.id]?.pct ?? 0,
            })),
            ...(point.unspecifiedGeoAmount > 0.5
              ? [
                  {
                    id: UNSPECIFIED_GEOGRAPHY_ID,
                    name: 'Unspecified',
                    color: UNSPECIFIED_GEOGRAPHY_COLOR,
                    amount: point.unspecifiedGeoAmount,
                    pct: point.unspecifiedGeoPct,
                  },
                ]
              : []),
          ].filter((i) => i.amount > 0.5)
        : [
            ...STANDARD_ASSET_CLASSES.map((ac) => ({
              id: ac.id as string,
              name: ac.name,
              color: ac.color,
              amount: point.byAssetClass[ac.id]?.amount ?? 0,
              pct: point.byAssetClass[ac.id]?.pct ?? 0,
            })),
            ...(point.unallocatedAmount > 0.5
              ? [
                  {
                    id: UNALLOCATED_ASSET_CLASS_ID,
                    name: 'Unallocated',
                    color: UNALLOCATED_ASSET_CLASS_COLOR,
                    amount: point.unallocatedAmount,
                    pct: point.unallocatedPct,
                  },
                ]
              : []),
          ].filter((i) => i.amount > 0.5);

    const rows: ContributionRow[] = assets
      .map((asset) => {
        const meta = getAssetMeta(asset);
        const assetTotal = getAssetValue(asset, point);
        const sharePct = focusColId ? getAssetAllocationPct(asset, dim, focusColId) : 100;
        const amount = focusColId ? assetTotal * (sharePct / 100) : assetTotal;
        return { asset, ...meta, assetTotal, amount, sharePct };
      })
      .filter((r) => r.amount > 0.5)
      .sort((a, b) => b.amount - a.amount);

    const focusTotal = focusColId
      ? rows.reduce((sum, r) => sum + r.amount, 0)
      : point.totalBalance;

    summaryStrip = (
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {focusMeta ? `${focusMeta.name} Total` : 'Total Portfolio'}
          </p>
          <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
            {fmt(focusTotal)}
          </p>
        </div>
        {focusMeta ? (
          <div className="text-right">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Share of Portfolio
            </p>
            <p className="text-sm font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
              {point.totalBalance > 0
                ? `${((focusTotal / point.totalBalance) * 100).toFixed(1)}%`
                : '0.0%'}
            </p>
          </div>
        ) : (
          point.deltaAmount !== null && (
            <div className="text-right">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Change
              </p>
              <p
                className={`text-sm font-mono font-semibold tabular-nums inline-flex items-center gap-0.5 privacy-blur ${
                  point.deltaAmount >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {point.deltaAmount >= 0 ? (
                  <ArrowUp className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5" />
                )}
                {fmt(Math.abs(point.deltaAmount))}
                {point.deltaPct !== null && (
                  <span className="ml-1 text-xs">
                    ({point.deltaPct >= 0 ? '+' : ''}
                    {point.deltaPct.toFixed(1)}%)
                  </span>
                )}
              </p>
            </div>
          )
        )}
      </div>
    );

    content = (
      <div className="space-y-4">
        {!focusColId && mixItems.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              {dim === 'geography' ? 'Geography Mix' : 'Asset Class Mix'}
            </h3>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] divide-y divide-slate-100 dark:divide-slate-800/80">
              {mixItems.map((item) => (
                <div key={item.id} className="px-3.5 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200 min-w-0 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap privacy-blur">
                      {fmt(item.amount)}{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        ({item.pct.toFixed(1)}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(0, item.pct))}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
            {focusMeta ? `Contributing Assets (${rows.length})` : `Assets (${rows.length})`}
          </h3>
          {rows.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              No assets with balances on this date.
            </p>
          ) : (
            <div className="space-y-2">
              {rows.map((row) => renderAssetRow(row, Boolean(focusColId)))}
            </div>
          )}
        </section>
      </div>
    );
  } else if (drilldown.kind === 'asset') {
    const asset = assets.find((a) => a.id === drilldown.assetId);
    if (!asset) return null;
    const meta = getAssetMeta(asset);
    const assetTotal = getAssetValue(asset, drilldown.point);
    const dim = drilldown.dimension;
    const focusMeta = drilldown.colId ? getDimensionMeta(dim, drilldown.colId) : null;
    const focusPct = drilldown.colId ? getAssetAllocationPct(asset, dim, drilldown.colId) : 100;
    const focusAmount = assetTotal * (focusPct / 100);

    title = asset.name;
    subtitle = `${meta.accountLabel} · ${drilldown.point.date}`;

    summaryStrip = (
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {focusMeta ? `${focusMeta.name} Share` : `${drilldown.point.year} Balance`}
          </p>
          <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
            {fmt(focusMeta ? focusAmount : assetTotal)}
          </p>
          {focusMeta && (
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
              {focusPct.toFixed(1)}% of {fmt(assetTotal)} total asset value
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onEditAsset(asset);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit Asset
        </button>
      </div>
    );

    const buildSplitRows = (splitDim: 'assetClass' | 'geography') => {
      const defs =
        splitDim === 'geography'
          ? [
              ...STANDARD_GEOGRAPHIES.map((g) => ({ id: g.id as string, name: g.name, color: g.color })),
              { id: UNSPECIFIED_GEOGRAPHY_ID, name: 'Unspecified', color: UNSPECIFIED_GEOGRAPHY_COLOR },
            ]
          : [
              ...STANDARD_ASSET_CLASSES.map((ac) => ({ id: ac.id as string, name: ac.name, color: ac.color })),
              { id: UNALLOCATED_ASSET_CLASS_ID, name: 'Unallocated', color: UNALLOCATED_ASSET_CLASS_COLOR },
            ];
      return defs
        .map((def) => {
          const pct = getAssetAllocationPct(asset, splitDim, def.id);
          return { ...def, pct, amount: assetTotal * (pct / 100) };
        })
        .filter((d) => d.pct > 0.05);
    };

    const classRows = buildSplitRows('assetClass');
    const geoRows = buildSplitRows('geography');

    content = (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <span className="text-slate-500 dark:text-slate-400">Account Type</span>
            <p className="font-medium text-slate-900 dark:text-slate-100">
              {getPortfolioAssetTypeLabel(asset.type)}
            </p>
          </div>
          <div className="space-y-0.5 text-right">
            <span className="text-slate-500 dark:text-slate-400 block">Owner</span>
            <PersonBadge
              personId={meta.ownerId}
              people={people}
              jointOwnerIds={meta.jointOwnerIds}
              iconClassName="w-3 h-3 shrink-0"
              className="text-xs font-medium px-2 py-0.5 rounded-md"
              showJointIcon
            >
              {meta.ownerLabel}
            </PersonBadge>
          </div>
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
            Asset Class Allocation
          </h3>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] divide-y divide-slate-100 dark:divide-slate-800/80">
            {classRows.map((row) => (
              <div key={row.id} className="px-3.5 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: row.color }} />
                    <span>{row.name}</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 privacy-blur">
                    {fmt(row.amount)}{' '}
                    <span className="text-slate-500 dark:text-slate-400">({row.pct.toFixed(1)}%)</span>
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.min(100, row.pct)}%`, backgroundColor: row.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {geoRows.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              Geography Allocation
            </h3>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] divide-y divide-slate-100 dark:divide-slate-800/80">
              {geoRows.map((row) => (
                <div key={row.id} className="px-3.5 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: row.color }} />
                      <span>{row.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 privacy-blur">
                      {fmt(row.amount)}{' '}
                      <span className="text-slate-500 dark:text-slate-400">({row.pct.toFixed(1)}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, row.pct)}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  } else if (drilldown.kind === 'account') {
    const dim = drilldown.dimension;
    const focusMeta = drilldown.colId ? getDimensionMeta(dim, drilldown.colId) : null;
    const allowedIds = new Set(drilldown.assetIds);

    title = focusMeta
      ? `${drilldown.accountLabel} · ${focusMeta.name}`
      : drilldown.accountLabel;
    subtitle = `${drilldown.institution} · ${drilldown.ownerLabel} · As of ${drilldown.point.date}`;

    const rows: ContributionRow[] = assets
      .filter((a) => allowedIds.has(a.id))
      .map((asset) => {
        const meta = getAssetMeta(asset);
        const assetTotal = getAssetValue(asset, drilldown.point);
        const sharePct = drilldown.colId ? getAssetAllocationPct(asset, dim, drilldown.colId) : 100;
        const amount = drilldown.colId ? assetTotal * (sharePct / 100) : assetTotal;
        return { asset, ...meta, assetTotal, amount, sharePct };
      })
      .filter((r) => r.amount > 0.5)
      .sort((a, b) => b.amount - a.amount);

    const groupTotal = rows.reduce((sum, r) => sum + r.amount, 0);
    const fullAccountTotal = assets
      .filter((a) => allowedIds.has(a.id))
      .reduce((sum, a) => sum + getAssetValue(a, drilldown.point), 0);

    summaryStrip = (
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {focusMeta ? `${focusMeta.name} Total` : `${drilldown.point.year} Account Balance`}
          </p>
          <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
            {fmt(groupTotal)}
          </p>
        </div>
        <div className="text-right">
          <PersonBadge
            personId={drilldown.ownerId}
            people={people}
            jointOwnerIds={drilldown.jointOwnerIds}
            iconClassName="w-3 h-3 shrink-0"
            className="text-xs font-medium px-2 py-0.5 rounded-md"
            showJointIcon
          >
            {drilldown.ownerLabel}
          </PersonBadge>
          {focusMeta && fullAccountTotal > 0 && (
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
              {((groupTotal / fullAccountTotal) * 100).toFixed(1)}% of account
            </p>
          )}
        </div>
      </div>
    );

    content = (
      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
          Assets ({rows.length})
        </h3>
        {rows.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No matching assets with balances in {drilldown.point.year}.
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map((row) => renderAssetRow(row, Boolean(drilldown.colId)))}
          </div>
        )}
      </section>
    );
  } else {
    // assetClass | geography | accountType | institution | owner
    const { kind, key, label, point, colId } = drilldown;
    const dim = drilldown.dimension ?? dimension;
    const focusMeta =
      colId && kind === 'institution' ? getDimensionMeta(dim, colId) : null;
    const isAllocSplit =
      kind === 'assetClass' || kind === 'geography' || Boolean(focusMeta);

    const subtitleMap: Record<typeof kind, string> = {
      assetClass: 'By Asset Class',
      geography: 'By Geography',
      accountType: 'By Account Type',
      institution: focusMeta ? `By Financial Institution · ${focusMeta.name}` : 'By Financial Institution',
      owner: 'By Account Owner',
    };

    title = focusMeta ? `${label} · ${focusMeta.name}` : label;
    subtitle = `${subtitleMap[kind]} · As of ${point ? point.date : asOfDate}`;

    const rows: ContributionRow[] = assets
      .map((asset): ContributionRow | null => {
        const meta = getAssetMeta(asset);
        const assetTotal = getAssetValue(asset, point);
        if (assetTotal <= 0.5) return null;

        let match = false;
        let sharePct = 100;

        if (kind === 'assetClass') {
          sharePct = getAssetAllocationPct(asset, 'assetClass', key);
          match = sharePct > 0.05;
        } else if (kind === 'geography') {
          sharePct = getAssetAllocationPct(asset, 'geography', key);
          match = sharePct > 0.05;
        } else if (kind === 'accountType') {
          match = asset.type === key;
        } else if (kind === 'institution') {
          match = meta.institution.toLowerCase() === key.toLowerCase();
          if (match && colId) {
            sharePct = getAssetAllocationPct(asset, dim, colId);
            match = sharePct > 0.05;
          }
        } else if (kind === 'owner') {
          const ownerKey = getOwnerGroupKey(meta.ownerId, meta.jointOwnerIds, people);
          match = ownerKey === key;
        }

        if (!match) return null;
        const amount = isAllocSplit ? assetTotal * (sharePct / 100) : assetTotal;
        if (amount <= 0.5) return null;

        return { asset, ...meta, assetTotal, amount, sharePct };
      })
      .filter((r): r is ContributionRow => r !== null)
      .sort((a, b) => b.amount - a.amount);

    const totalPortfolio = point
      ? point.totalBalance
      : assets.reduce((sum, a) => sum + getAssetValue(a), 0);
    const groupTotal = rows.reduce((sum, r) => sum + r.amount, 0);
    const groupPct = totalPortfolio > 0 ? (groupTotal / totalPortfolio) * 100 : 0;

    summaryStrip = (
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Total Value
          </p>
          <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
            {fmt(groupTotal)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Share of Portfolio
          </p>
          <p className="text-sm font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
            {groupPct.toFixed(1)}% · {rows.length} {rows.length === 1 ? 'asset' : 'assets'}
          </p>
        </div>
      </div>
    );

    content = (
      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
          Contributing Assets ({rows.length})
        </h3>
        {rows.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No assets match this selection.
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map((row) => renderAssetRow(row, isAllocSplit))}
          </div>
        )}
      </section>
    );
  }

  return (
    <FireSidePanel
      open
      titleId="portfolio-overview-drilldown-title"
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      closeLabel="Close portfolio breakdown"
      stepControls={stepControls}
      summaryStrip={summaryStrip}
    >
      {content}
    </FireSidePanel>
  );
}
