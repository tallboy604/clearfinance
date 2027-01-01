import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import type React from "react";
import { useMemo } from "react";
import type {
  FireAccount,
  FireActiveDateRange,
  FirePerson,
  FirePortfolioAsset,
  FireSecurity,
} from "../types/fire";
import { formatCurrency } from "../utils/defaults";
import {
  getPortfolioAssetTypeLabel,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
  UNALLOCATED_ASSET_CLASS_COLOR,
  UNSPECIFIED_GEOGRAPHY_COLOR,
} from "../utils/fireDefaults";
import {
  buildSecurityByIdMap,
  getOwnerDisplayName,
  getOwnerGroupKey,
  isAssetActiveOnDate,
  type PortfolioValuationPoint,
  resolveEffectiveAssetAllocations,
  UNALLOCATED_ASSET_CLASS_ID,
  UNSPECIFIED_GEOGRAPHY_ID,
} from "../utils/firePortfolio";
import { FireSidePanel } from "./FireSidePanel";
import { PersonBadge } from "./PersonBadge";

export type PortfolioOverviewDrilldown =
  | {
      kind: "point";
      pointId: string;
      colId?: string;
      colLabel?: string;
      dimension?: "assetClass" | "geography";
    }
  | {
      kind:
        | "assetClass"
        | "geography"
        | "accountType"
        | "institution"
        | "owner";
      key: string;
      label: string;
      /** Optional snapshot point; when omitted, uses current portfolio values as of summary.asOfDate */
      point?: PortfolioValuationPoint;
      dimension?: "assetClass" | "geography";
      colId?: string;
      colLabel?: string;
    }
  | {
      kind: "account";
      institution: string;
      accountKey: string;
      accountLabel: string;
      ownerId: string | null;
      jointOwnerIds?: string[];
      ownerLabel: string;
      assetIds: string[];
      point: PortfolioValuationPoint;
      dimension: "assetClass" | "geography";
      colId?: string;
      colLabel?: string;
    }
  | {
      kind: "asset";
      assetId: string;
      point: PortfolioValuationPoint;
      dimension: "assetClass" | "geography";
      colId?: string;
      colLabel?: string;
    };

interface FirePortfolioOverviewPanelProps {
  drilldown: PortfolioOverviewDrilldown | null;
  activeSeries: PortfolioValuationPoint[];
  assets: FirePortfolioAsset[];
  securities?: FireSecurity[];
  accounts: FireAccount[];
  people: FirePerson[];
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  asOfDate: string;
  currency: string;
  dimension: "assetClass" | "geography";
  onClose: () => void;
  onChangePoint: (point: PortfolioValuationPoint) => void;
  onEditAsset: (asset: FirePortfolioAsset) => void;
}

interface AssetMeta {
  ownerId: string | null;
  jointOwnerIds?: string[];
  ownerLabel: string;
  accountLabel: string;
  institution: string;
}

interface ContributionRow extends AssetMeta {
  asset: FirePortfolioAsset;
  assetTotal: number;
  amount: number;
  sharePct: number;
}

interface MixBarItem {
  id: string;
  name: string;
  color: string;
  amount: number;
  pct: number;
}

interface DrilldownViewModel {
  title: string;
  subtitle: string;
  stepControls?: {
    canPrev: boolean;
    canNext: boolean;
    onPrev: () => void;
    onNext: () => void;
    prevLabel?: string;
    nextLabel?: string;
  };
  summaryStrip: React.ReactNode;
  content: React.ReactNode;
}

const VALID_GEO_IDS = new Set<string>(STANDARD_GEOGRAPHIES.map((g) => g.id));
const VALID_CLASS_IDS = new Set<string>(
  STANDARD_ASSET_CLASSES.map((ac) => ac.id),
);

function sumMatchingAllocationPct<T>(
  entries: ReadonlyArray<T>,
  validIds: Set<string>,
  getId: (entry: T) => string,
  getRawPct: (entry: T) => number,
  colId: string,
  unallocatedId: string,
): number {
  let allocated = 0;
  let match = 0;
  for (const entry of entries) {
    if (!validIds.has(getId(entry))) continue;
    const raw = getRawPct(entry);
    const clamped = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
    const effective = Math.min(clamped, Math.max(0, 100 - allocated));
    if (effective <= 0) continue;
    allocated += effective;
    if (getId(entry) === colId) match += effective;
  }
  return colId === unallocatedId ? Math.max(0, 100 - allocated) : match;
}

function getAssetAllocationPct(
  asset: FirePortfolioAsset,
  dimension: "assetClass" | "geography",
  colId: string,
  securityById?: ReadonlyMap<string, FireSecurity>,
): number {
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);
  if (dimension === "geography") {
    return sumMatchingAllocationPct(
      resolved.geographyAllocations ?? [],
      VALID_GEO_IDS,
      (g) => g.geographyId,
      (g) => g.percentage,
      colId,
      UNSPECIFIED_GEOGRAPHY_ID,
    );
  }
  return sumMatchingAllocationPct(
    resolved.allocations ?? [],
    VALID_CLASS_IDS,
    (ac) => ac.assetClassId,
    (ac) => ac.percentage,
    colId,
    UNALLOCATED_ASSET_CLASS_ID,
  );
}

function getDimensionMeta(
  dimension: "assetClass" | "geography",
  colId: string,
) {
  if (dimension === "geography") {
    if (colId === UNSPECIFIED_GEOGRAPHY_ID) {
      return { name: "Unspecified", color: UNSPECIFIED_GEOGRAPHY_COLOR };
    }
    const found = STANDARD_GEOGRAPHIES.find((g) => g.id === colId);
    return {
      name: found?.name ?? "Geography",
      color: found?.color ?? UNSPECIFIED_GEOGRAPHY_COLOR,
    };
  }
  if (colId === UNALLOCATED_ASSET_CLASS_ID) {
    return { name: "Unallocated", color: UNALLOCATED_ASSET_CLASS_COLOR };
  }
  const found = STANDARD_ASSET_CLASSES.find((ac) => ac.id === colId);
  return {
    name: found?.name ?? "Asset Class",
    color: found?.color ?? UNALLOCATED_ASSET_CLASS_COLOR,
  };
}

function buildPointMixItems(
  point: PortfolioValuationPoint,
  dim: "assetClass" | "geography",
): MixBarItem[] {
  if (dim === "geography") {
    const items: MixBarItem[] = STANDARD_GEOGRAPHIES.map((g) => ({
      id: g.id as string,
      name: g.name,
      color: g.color,
      amount: point.byGeography[g.id]?.amount ?? 0,
      pct: point.byGeography[g.id]?.pct ?? 0,
    }));
    if (point.unspecifiedGeoAmount > 0.5) {
      items.push({
        id: UNSPECIFIED_GEOGRAPHY_ID,
        name: "Unspecified",
        color: UNSPECIFIED_GEOGRAPHY_COLOR,
        amount: point.unspecifiedGeoAmount,
        pct: point.unspecifiedGeoPct,
      });
    }
    return items.filter((i) => i.amount > 0.5);
  }

  const items: MixBarItem[] = STANDARD_ASSET_CLASSES.map((ac) => ({
    id: ac.id as string,
    name: ac.name,
    color: ac.color,
    amount: point.byAssetClass[ac.id]?.amount ?? 0,
    pct: point.byAssetClass[ac.id]?.pct ?? 0,
  }));
  if (point.unallocatedAmount > 0.5) {
    items.push({
      id: UNALLOCATED_ASSET_CLASS_ID,
      name: "Unallocated",
      color: UNALLOCATED_ASSET_CLASS_COLOR,
      amount: point.unallocatedAmount,
      pct: point.unallocatedPct,
    });
  }
  return items.filter((i) => i.amount > 0.5);
}

function buildAssetSplitRows(
  asset: FirePortfolioAsset,
  assetTotal: number,
  splitDim: "assetClass" | "geography",
  securityById?: ReadonlyMap<string, FireSecurity>,
): MixBarItem[] {
  const defs =
    splitDim === "geography"
      ? [
          ...STANDARD_GEOGRAPHIES.map((g) => ({
            id: g.id as string,
            name: g.name,
            color: g.color,
          })),
          {
            id: UNSPECIFIED_GEOGRAPHY_ID,
            name: "Unspecified",
            color: UNSPECIFIED_GEOGRAPHY_COLOR,
          },
        ]
      : [
          ...STANDARD_ASSET_CLASSES.map((ac) => ({
            id: ac.id as string,
            name: ac.name,
            color: ac.color,
          })),
          {
            id: UNALLOCATED_ASSET_CLASS_ID,
            name: "Unallocated",
            color: UNALLOCATED_ASSET_CLASS_COLOR,
          },
        ];

  return defs
    .map((def) => {
      const pct = getAssetAllocationPct(asset, splitDim, def.id, securityById);
      return { ...def, pct, amount: assetTotal * (pct / 100) };
    })
    .filter((d) => d.pct > 0.05);
}

function OverviewAllocationSection({
  heading,
  items,
  fmt,
}: {
  heading: string;
  items: MixBarItem[];
  fmt: (n: number) => string;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
        {heading}
      </h3>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] divide-y divide-slate-100 dark:divide-slate-800/80">
        {items.map((item) => (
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
                {fmt(item.amount)}{" "}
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
  );
}

function OverviewContributionRowCard({
  row,
  showAllocPct,
  people,
  fmt,
  onEdit,
}: {
  row: ContributionRow;
  showAllocPct: boolean;
  people: FirePerson[];
  fmt: (n: number) => string;
  onEdit: (asset: FirePortfolioAsset) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl">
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
          onClick={() => onEdit(row.asset)}
          aria-label={`Edit ${row.asset.name}`}
          title={`Edit ${row.asset.name}`}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

interface BuildContext {
  assets: FirePortfolioAsset[];
  securityById: ReadonlyMap<string, FireSecurity>;
  activeSeries: PortfolioValuationPoint[];
  people: FirePerson[];
  asOfDate: string;
  defaultDimension: "assetClass" | "geography";
  fmt: (n: number) => string;
  getAssetMeta: (asset: FirePortfolioAsset) => AssetMeta;
  getAssetValue: (
    asset: FirePortfolioAsset,
    point?: PortfolioValuationPoint,
  ) => number;
  onChangePoint: (point: PortfolioValuationPoint) => void;
  onEdit: (asset: FirePortfolioAsset) => void;
}

function PointDeltaSummary({
  point,
  fmt,
}: {
  point: PortfolioValuationPoint;
  fmt: (n: number) => string;
}) {
  if (point.deltaAmount === null) return null;
  const isGain = point.deltaAmount >= 0;
  return (
    <div className="text-right">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        Change
      </p>
      <p
        className={`text-sm font-mono font-semibold tabular-nums inline-flex items-center gap-0.5 privacy-blur ${
          isGain
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-red-600 dark:text-red-400"
        }`}
      >
        {isGain ? (
          <ArrowUp className="w-3.5 h-3.5" />
        ) : (
          <ArrowDown className="w-3.5 h-3.5" />
        )}
        {fmt(Math.abs(point.deltaAmount))}
        {point.deltaPct !== null && (
          <span className="ml-1 text-xs">
            ({point.deltaPct >= 0 ? "+" : ""}
            {point.deltaPct.toFixed(1)}%)
          </span>
        )}
      </p>
    </div>
  );
}

function buildPointViewModel(
  drilldown: Extract<PortfolioOverviewDrilldown, { kind: "point" }>,
  activePointInfo: { point: PortfolioValuationPoint; idx: number },
  ctx: BuildContext,
): DrilldownViewModel {
  const { point, idx } = activePointInfo;
  const dim = drilldown.dimension ?? ctx.defaultDimension;
  const focusColId = drilldown.colId;
  const focusMeta = focusColId ? getDimensionMeta(dim, focusColId) : null;

  const title = focusMeta
    ? `${focusMeta.name} · ${point.year}`
    : `Portfolio · ${point.date}`;
  const subtitle = focusMeta
    ? `As of ${point.date} · ${dim === "geography" ? "Geography" : "Asset Class"} breakdown`
    : point.note
      ? `${point.year} snapshot · ${point.note}`
      : `${point.year} valuation snapshot`;

  const stepControls =
    ctx.activeSeries.length > 1 && !focusColId
      ? {
          canPrev: idx > 0,
          canNext: idx < ctx.activeSeries.length - 1,
          onPrev: () => ctx.onChangePoint(ctx.activeSeries[idx - 1]),
          onNext: () => ctx.onChangePoint(ctx.activeSeries[idx + 1]),
          prevLabel: "Previous snapshot",
          nextLabel: "Next snapshot",
        }
      : undefined;

  const mixItems = buildPointMixItems(point, dim);
  const rows: ContributionRow[] = ctx.assets
    .map((asset) => {
      const meta = ctx.getAssetMeta(asset);
      const assetTotal = ctx.getAssetValue(asset, point);
      const sharePct = focusColId
        ? getAssetAllocationPct(asset, dim, focusColId, ctx.securityById)
        : 100;
      const amount = focusColId ? assetTotal * (sharePct / 100) : assetTotal;
      return { asset, ...meta, assetTotal, amount, sharePct };
    })
    .filter((r) => r.amount > 0.5)
    .sort((a, b) => b.amount - a.amount);

  const focusTotal = focusColId
    ? rows.reduce((sum, r) => sum + r.amount, 0)
    : point.totalBalance;

  const summaryStrip = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {focusMeta ? `${focusMeta.name} Total` : "Total Portfolio"}
        </p>
        <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
          {ctx.fmt(focusTotal)}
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
              : "0.0%"}
          </p>
        </div>
      ) : (
        <PointDeltaSummary point={point} fmt={ctx.fmt} />
      )}
    </div>
  );

  const content = (
    <div className="space-y-4">
      {!focusColId && mixItems.length > 0 && (
        <OverviewAllocationSection
          heading={dim === "geography" ? "Geography Mix" : "Asset Class Mix"}
          items={mixItems}
          fmt={ctx.fmt}
        />
      )}

      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
          {focusMeta
            ? `Contributing Assets (${rows.length})`
            : `Assets (${rows.length})`}
        </h3>
        {rows.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No assets with balances on this date.
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map((row) => (
              <OverviewContributionRowCard
                key={row.asset.id}
                row={row}
                showAllocPct={Boolean(focusColId)}
                people={ctx.people}
                fmt={ctx.fmt}
                onEdit={ctx.onEdit}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );

  return { title, subtitle, stepControls, summaryStrip, content };
}

function buildAssetViewModel(
  drilldown: Extract<PortfolioOverviewDrilldown, { kind: "asset" }>,
  ctx: BuildContext,
): DrilldownViewModel | null {
  const asset = ctx.assets.find((a) => a.id === drilldown.assetId);
  if (!asset) return null;

  const meta = ctx.getAssetMeta(asset);
  const assetTotal = ctx.getAssetValue(asset, drilldown.point);
  const focusMeta = drilldown.colId
    ? getDimensionMeta(drilldown.dimension, drilldown.colId)
    : null;
  const focusPct = drilldown.colId
    ? getAssetAllocationPct(
        asset,
        drilldown.dimension,
        drilldown.colId,
        ctx.securityById,
      )
    : 100;
  const focusAmount = assetTotal * (focusPct / 100);

  const summaryStrip = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {focusMeta
            ? `${focusMeta.name} Share`
            : `${drilldown.point.year} Balance`}
        </p>
        <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
          {ctx.fmt(focusMeta ? focusAmount : assetTotal)}
        </p>
        {focusMeta && (
          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
            {focusPct.toFixed(1)}% of {ctx.fmt(assetTotal)} total asset value
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => ctx.onEdit(asset)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
      >
        <Pencil className="w-3.5 h-3.5" />
        Edit Asset
      </button>
    </div>
  );

  const classRows = buildAssetSplitRows(
    asset,
    assetTotal,
    "assetClass",
    ctx.securityById,
  );
  const geoRows = buildAssetSplitRows(
    asset,
    assetTotal,
    "geography",
    ctx.securityById,
  );

  const content = (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="space-y-0.5">
          <span className="text-slate-500 dark:text-slate-400">
            Account Type
          </span>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {getPortfolioAssetTypeLabel(asset.type)}
          </p>
        </div>
        <div className="space-y-0.5 text-right">
          <span className="text-slate-500 dark:text-slate-400 block">
            Owner
          </span>
          <PersonBadge
            personId={meta.ownerId}
            people={ctx.people}
            jointOwnerIds={meta.jointOwnerIds}
            iconClassName="w-3 h-3 shrink-0"
            className="text-xs font-medium px-2 py-0.5 rounded-md"
            showJointIcon
          >
            {meta.ownerLabel}
          </PersonBadge>
        </div>
      </div>

      <OverviewAllocationSection
        heading="Asset Class Allocation"
        items={classRows}
        fmt={ctx.fmt}
      />

      {geoRows.length > 0 && (
        <OverviewAllocationSection
          heading="Geography Allocation"
          items={geoRows}
          fmt={ctx.fmt}
        />
      )}
    </div>
  );

  return {
    title: asset.name,
    subtitle: `${meta.accountLabel} · ${drilldown.point.date}`,
    summaryStrip,
    content,
  };
}

function buildAccountViewModel(
  drilldown: Extract<PortfolioOverviewDrilldown, { kind: "account" }>,
  ctx: BuildContext,
): DrilldownViewModel {
  const focusMeta = drilldown.colId
    ? getDimensionMeta(drilldown.dimension, drilldown.colId)
    : null;
  const allowedIds = new Set(drilldown.assetIds);

  const accountAssets = ctx.assets.filter((a) => allowedIds.has(a.id));
  const rows: ContributionRow[] = accountAssets
    .map((asset) => {
      const meta = ctx.getAssetMeta(asset);
      const assetTotal = ctx.getAssetValue(asset, drilldown.point);
      const sharePct = drilldown.colId
        ? getAssetAllocationPct(
            asset,
            drilldown.dimension,
            drilldown.colId,
            ctx.securityById,
          )
        : 100;
      const amount = drilldown.colId
        ? assetTotal * (sharePct / 100)
        : assetTotal;
      return { asset, ...meta, assetTotal, amount, sharePct };
    })
    .filter((r) => r.amount > 0.5)
    .sort((a, b) => b.amount - a.amount);

  const groupTotal = rows.reduce((sum, r) => sum + r.amount, 0);
  const fullAccountTotal = accountAssets.reduce(
    (sum, a) => sum + ctx.getAssetValue(a, drilldown.point),
    0,
  );

  const summaryStrip = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {focusMeta
            ? `${focusMeta.name} Total`
            : `${drilldown.point.year} Account Balance`}
        </p>
        <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
          {ctx.fmt(groupTotal)}
        </p>
      </div>
      <div className="text-right">
        <PersonBadge
          personId={drilldown.ownerId}
          people={ctx.people}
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

  const content = (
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
          {rows.map((row) => (
            <OverviewContributionRowCard
              key={row.asset.id}
              row={row}
              showAllocPct={Boolean(drilldown.colId)}
              people={ctx.people}
              fmt={ctx.fmt}
              onEdit={ctx.onEdit}
            />
          ))}
        </div>
      )}
    </section>
  );

  return {
    title: focusMeta
      ? `${drilldown.accountLabel} · ${focusMeta.name}`
      : drilldown.accountLabel,
    subtitle: `${drilldown.institution} · ${drilldown.ownerLabel} · As of ${drilldown.point.date}`,
    summaryStrip,
    content,
  };
}

function matchGroupAsset(
  asset: FirePortfolioAsset,
  meta: AssetMeta,
  drilldown: Extract<
    PortfolioOverviewDrilldown,
    {
      kind:
        | "assetClass"
        | "geography"
        | "accountType"
        | "institution"
        | "owner";
    }
  >,
  dim: "assetClass" | "geography",
  people: FirePerson[],
  securityById: ReadonlyMap<string, FireSecurity>,
): { match: boolean; sharePct: number } {
  const { kind, key, colId } = drilldown;

  if (kind === "assetClass" || kind === "geography") {
    const sharePct = getAssetAllocationPct(asset, kind, key, securityById);
    return { match: sharePct > 0.05, sharePct };
  }
  if (kind === "accountType") {
    return { match: asset.type === key, sharePct: 100 };
  }
  if (kind === "institution") {
    const instMatch = meta.institution.toLowerCase() === key.toLowerCase();
    if (!instMatch || !colId) return { match: instMatch, sharePct: 100 };
    const sharePct = getAssetAllocationPct(asset, dim, colId, securityById);
    return { match: sharePct > 0.05, sharePct };
  }
  const ownerKey = getOwnerGroupKey(meta.ownerId, meta.jointOwnerIds, people);
  return { match: ownerKey === key, sharePct: 100 };
}

function buildGroupViewModel(
  drilldown: Extract<
    PortfolioOverviewDrilldown,
    {
      kind:
        | "assetClass"
        | "geography"
        | "accountType"
        | "institution"
        | "owner";
    }
  >,
  ctx: BuildContext,
): DrilldownViewModel {
  const { kind, label, point, colId } = drilldown;
  const dim = drilldown.dimension ?? ctx.defaultDimension;
  const focusMeta =
    colId && kind === "institution" ? getDimensionMeta(dim, colId) : null;
  const isAllocSplit =
    kind === "assetClass" || kind === "geography" || Boolean(focusMeta);

  const subtitleMap: Record<typeof kind, string> = {
    assetClass: "By Asset Class",
    geography: "By Geography",
    accountType: "By Account Type",
    institution: focusMeta
      ? `By Financial Institution · ${focusMeta.name}`
      : "By Financial Institution",
    owner: "By Account Owner",
  };

  const rows: ContributionRow[] = ctx.assets
    .map((asset): ContributionRow | null => {
      const meta = ctx.getAssetMeta(asset);
      const assetTotal = ctx.getAssetValue(asset, point);
      if (assetTotal <= 0.5) return null;

      const { match, sharePct } = matchGroupAsset(
        asset,
        meta,
        drilldown,
        dim,
        ctx.people,
        ctx.securityById,
      );
      if (!match) return null;

      const amount = isAllocSplit ? assetTotal * (sharePct / 100) : assetTotal;
      if (amount <= 0.5) return null;

      return { asset, ...meta, assetTotal, amount, sharePct };
    })
    .filter((r): r is ContributionRow => r !== null)
    .sort((a, b) => b.amount - a.amount);

  const totalPortfolio = point
    ? point.totalBalance
    : ctx.assets.reduce((sum, a) => sum + ctx.getAssetValue(a), 0);
  const groupTotal = rows.reduce((sum, r) => sum + r.amount, 0);
  const groupPct = totalPortfolio > 0 ? (groupTotal / totalPortfolio) * 100 : 0;

  const summaryStrip = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Total Value
        </p>
        <p className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 privacy-blur">
          {ctx.fmt(groupTotal)}
        </p>
      </div>
      <div className="text-right">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Share of Portfolio
        </p>
        <p className="text-sm font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
          {groupPct.toFixed(1)}% · {rows.length}{" "}
          {rows.length === 1 ? "asset" : "assets"}
        </p>
      </div>
    </div>
  );

  const content = (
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
          {rows.map((row) => (
            <OverviewContributionRowCard
              key={row.asset.id}
              row={row}
              showAllocPct={isAllocSplit}
              people={ctx.people}
              fmt={ctx.fmt}
              onEdit={ctx.onEdit}
            />
          ))}
        </div>
      )}
    </section>
  );

  return {
    title: focusMeta ? `${label} · ${focusMeta.name}` : label,
    subtitle: `${subtitleMap[kind]} · As of ${point ? point.date : ctx.asOfDate}`,
    summaryStrip,
    content,
  };
}

export function FirePortfolioOverviewPanel({
  drilldown,
  activeSeries,
  assets,
  securities,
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
  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });

  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );
  const securityById = useMemo(
    () => buildSecurityByIdMap(securities),
    [securities],
  );

  const getAssetMeta = (asset: FirePortfolioAsset) => {
    const acct = asset.accountId ? accountById.get(asset.accountId) : undefined;
    const resolvedOwnerId = acct
      ? (acct.ownerId ?? null)
      : (asset.ownerId ?? null);
    const resolvedJointOwnerIds =
      resolvedOwnerId === null
        ? acct
          ? acct.jointOwnerIds
          : asset.jointOwnerIds
        : undefined;
    const ownerLabel = getOwnerDisplayName(
      resolvedOwnerId,
      people,
      resolvedJointOwnerIds,
    );
    const inst =
      (acct?.institution ?? asset.institution).trim() || "Unspecified";
    const acctName = acct?.name ?? getPortfolioAssetTypeLabel(asset.type);
    return {
      ownerId: resolvedOwnerId,
      jointOwnerIds: resolvedJointOwnerIds,
      ownerLabel,
      accountLabel: `${inst} · ${acctName}`,
      institution: inst,
    };
  };

  const getAssetValue = (
    asset: FirePortfolioAsset,
    point?: PortfolioValuationPoint,
  ): number => {
    if (point) {
      return Math.max(0, point.assetValues[asset.id] ?? 0);
    }
    const enforceActive =
      accountById.size > 0 || Boolean(institutionActiveRanges);
    const isActive =
      !enforceActive ||
      isAssetActiveOnDate(
        asset,
        asOfDate,
        accountById,
        institutionActiveRanges,
      );
    return isActive && Number.isFinite(asset.value)
      ? Math.max(0, asset.value)
      : 0;
  };

  const activePointInfo = useMemo(() => {
    if (drilldown?.kind !== "point") return null;
    const idx = activeSeries.findIndex((p) => p.id === drilldown.pointId);
    const point = idx >= 0 ? activeSeries[idx] : null;
    return point ? { point, idx } : null;
  }, [activeSeries, drilldown]);

  if (!drilldown) return null;

  const ctx: BuildContext = {
    assets,
    securityById,
    activeSeries,
    people,
    asOfDate,
    defaultDimension: dimension,
    fmt,
    getAssetMeta,
    getAssetValue,
    onChangePoint,
    onEdit: (asset) => {
      onClose();
      onEditAsset(asset);
    },
  };

  let viewModel: DrilldownViewModel | null = null;
  if (drilldown.kind === "point") {
    viewModel = activePointInfo
      ? buildPointViewModel(drilldown, activePointInfo, ctx)
      : null;
  } else if (drilldown.kind === "asset") {
    viewModel = buildAssetViewModel(drilldown, ctx);
  } else if (drilldown.kind === "account") {
    viewModel = buildAccountViewModel(drilldown, ctx);
  } else {
    viewModel = buildGroupViewModel(drilldown, ctx);
  }

  if (!viewModel) return null;

  return (
    <FireSidePanel
      open
      titleId="portfolio-overview-drilldown-title"
      title={viewModel.title}
      subtitle={viewModel.subtitle}
      onClose={onClose}
      closeLabel="Close portfolio breakdown"
      stepControls={viewModel.stepControls}
      summaryStrip={viewModel.summaryStrip}
    >
      {viewModel.content}
    </FireSidePanel>
  );
}
