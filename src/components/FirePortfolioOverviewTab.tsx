import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Landmark,
  Plus,
  Wallet,
} from "lucide-react";
import React from "react";
import type { FirePerson } from "../types/fire";
import {
  getPersonColor,
  JOINT_OWNER_COLOR,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
  UNALLOCATED_ASSET_CLASS_COLOR,
  UNSPECIFIED_GEOGRAPHY_COLOR,
} from "../utils/fireDefaults";
import {
  type PortfolioSummary,
  type PortfolioValuationPoint,
  UNALLOCATED_ASSET_CLASS_ID,
  UNSPECIFIED_GEOGRAPHY_ID,
} from "../utils/firePortfolio";
import type {
  AccountOwnerGroup,
  AllocationBucketEntry,
  InstitutionGroup,
  SelectedYearAssetRow,
} from "../utils/firePortfolioViewHelpers";
import type {
  FirePeopleAccountsSubTab,
  FirePortfolioSubTab,
} from "../utils/urlRouting";
import {
  AssetClassRatioChart,
  PortfolioBreakdownPieCard,
} from "./FirePortfolioCharts";
import type { PortfolioOverviewDrilldown } from "./FirePortfolioOverviewPanel";
import { PersonBadge } from "./PersonBadge";

type OverviewDimension = "assetClass" | "geography";
type SplitDisplayMode = "both" | "pct" | "amount";

interface SplitColumnDef {
  id: string;
  name: string;
  color: string;
}

export function PortfolioOverviewEmptyState({
  onAddFirstAsset,
}: {
  onAddFirstAsset: () => void;
}) {
  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
      <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
        <Wallet className="w-5 h-5" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          No portfolio assets recorded yet
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add your Canadian accounts (RRSP, TFSA, RESP, Non-Registered, Cash
          &amp; Savings, Term Deposits), classify asset &amp; optional geography
          mix, and capture dated valuations to track growth over time.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onAddFirstAsset}
          className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add First Asset
        </button>
      </div>
    </section>
  );
}

function PortfolioOverviewKpis({
  summary,
  totalGrowthAmount,
  totalGrowthPct,
  firstPointDate,
  fmt,
}: {
  summary: PortfolioSummary;
  totalGrowthAmount: number | null;
  totalGrowthPct: number | null;
  firstPointDate: string | undefined;
  fmt: (n: number) => string;
}) {
  const isPositive = totalGrowthAmount !== null && totalGrowthAmount >= 0;
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Total Portfolio
        </p>
        <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50 mt-0.5">
          {fmt(summary.totalBalance)}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
          {summary.asOfDate}
        </p>
      </div>

      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Change Since Start
        </p>
        {totalGrowthAmount !== null ? (
          <>
            <p
              className={`font-mono tabular-nums font-bold text-lg mt-0.5 inline-flex items-center gap-1 ${
                isPositive
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-600 dark:text-red-400"
              }`}
            >
              {isPositive ? (
                <ArrowUp className="w-4 h-4 shrink-0" />
              ) : (
                <ArrowDown className="w-4 h-4 shrink-0" />
              )}
              {fmt(Math.abs(totalGrowthAmount))}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {totalGrowthPct !== null
                ? `${totalGrowthPct >= 0 ? "+" : ""}${totalGrowthPct.toFixed(1)}% since ${firstPointDate}`
                : `Since ${firstPointDate}`}
            </p>
          </>
        ) : (
          <>
            <p className="font-mono tabular-nums font-bold text-lg text-slate-400 dark:text-slate-500 mt-0.5">
              —
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Capture another date to track change
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function PortfolioOverviewToolbar({
  hasGeographyAllocations,
  effectiveOverviewDimension,
  chartGranularity,
  fullTimelineCount,
  onSelectDimension,
  onSelectGranularity,
}: {
  hasGeographyAllocations: boolean;
  effectiveOverviewDimension: OverviewDimension;
  chartGranularity: "annual" | "all";
  fullTimelineCount: number;
  onSelectDimension: (dim: OverviewDimension) => void;
  onSelectGranularity: (g: "annual" | "all") => void;
}) {
  const activeCls =
    "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs";
  const idleCls =
    "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 tracking-tight">
        Allocation Over Time
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        {hasGeographyAllocations && (
          <fieldset
            aria-label="Allocation breakdown dimension"
            className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 m-0 border border-slate-200/80 dark:border-slate-800"
          >
            <button
              type="button"
              onClick={() => onSelectDimension("assetClass")}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                effectiveOverviewDimension === "assetClass"
                  ? activeCls
                  : idleCls
              }`}
            >
              Asset Class
            </button>
            <button
              type="button"
              onClick={() => onSelectDimension("geography")}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                effectiveOverviewDimension === "geography" ? activeCls : idleCls
              }`}
            >
              Geography
            </button>
          </fieldset>
        )}

        <fieldset
          aria-label="Timeline granularity"
          className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 m-0 border border-slate-200/80 dark:border-slate-800"
        >
          <button
            type="button"
            onClick={() => onSelectGranularity("annual")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              chartGranularity === "annual" ? activeCls : idleCls
            }`}
          >
            Annual
          </button>
          <button
            type="button"
            onClick={() => onSelectGranularity("all")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              chartGranularity === "all" ? activeCls : idleCls
            }`}
          >
            All Dates ({fullTimelineCount})
          </button>
        </fieldset>
      </div>
    </div>
  );
}

function PortfolioBreakdownPies({
  summary,
  people,
  currency,
  onSelectDrilldown,
  onSelectSubTab,
  onGoToPeopleAccounts,
}: {
  summary: PortfolioSummary;
  people: FirePerson[];
  currency: string;
  onSelectDrilldown: (d: PortfolioOverviewDrilldown) => void;
  onSelectSubTab: (tab: FirePortfolioSubTab) => void;
  onGoToPeopleAccounts: (subTab?: FirePeopleAccountsSubTab) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
      <PortfolioBreakdownPieCard
        title="By Asset Class"
        className="xl:col-span-2"
        items={summary.byAssetClass.map((group) => ({
          key: group.key,
          label: group.label,
          total: group.total,
          pct: group.pct,
          color: group.color || "#4F46E5",
        }))}
        currency={currency}
        emptyText="Assign asset classes in Assets to see your mix."
        onSelectItem={(item) =>
          onSelectDrilldown({
            kind: "assetClass",
            key: item.key,
            label: item.label,
          })
        }
        headerRight={
          <button
            type="button"
            onClick={() => onSelectSubTab("assets")}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Manage
          </button>
        }
      />

      <PortfolioBreakdownPieCard
        title="By Geography"
        className="xl:col-span-2"
        items={
          summary.hasGeographyAllocations
            ? summary.byGeography.map((group) => ({
                key: group.key,
                label: group.label,
                total: group.total,
                pct: group.pct,
                color: group.color || UNSPECIFIED_GEOGRAPHY_COLOR,
              }))
            : []
        }
        currency={currency}
        emptyText="Optional: assign regional splits per asset."
        onSelectItem={(item) =>
          onSelectDrilldown({
            kind: "geography",
            key: item.key,
            label: item.label,
          })
        }
        headerRight={
          <button
            type="button"
            onClick={() => onSelectSubTab("assets")}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            {summary.hasGeographyAllocations ? "Manage" : "Add"}
          </button>
        }
      />

      <PortfolioBreakdownPieCard
        title="By Account Type"
        className="xl:col-span-2"
        items={summary.byType.map((group) => ({
          key: group.key,
          label: group.label,
          total: group.total,
          pct: group.pct,
          count: group.count,
        }))}
        currency={currency}
        palette="accountType"
        onSelectItem={(item) =>
          onSelectDrilldown({
            kind: "accountType",
            key: item.key,
            label: item.label,
          })
        }
      />

      <PortfolioBreakdownPieCard
        title="By Financial Institution"
        className="xl:col-span-3"
        items={summary.byInstitution.map((group) => ({
          key: group.key,
          label: group.label,
          total: group.total,
          pct: group.pct,
          count: group.count,
        }))}
        currency={currency}
        palette="institution"
        onSelectItem={(item) =>
          onSelectDrilldown({
            kind: "institution",
            key: item.key,
            label: item.label,
          })
        }
      />

      <PortfolioBreakdownPieCard
        title="By Account Owner"
        className="md:col-span-2 xl:col-span-3"
        items={summary.byOwner.map((group) => ({
          key: group.key,
          label: group.label,
          total: group.total,
          pct: group.pct,
          count: group.count,
          color:
            group.key === "__joint__" || group.key.startsWith("__joint__:")
              ? JOINT_OWNER_COLOR
              : getPersonColor(
                  people.find((p) => p.id === group.key),
                  people,
                ),
        }))}
        currency={currency}
        palette="owner"
        emptyText="Assign owners to accounts to see ownership breakdown."
        onSelectItem={(item) =>
          onSelectDrilldown({
            kind: "owner",
            key: item.key,
            label: item.label,
          })
        }
        headerRight={
          <button
            type="button"
            onClick={() => onGoToPeopleAccounts("people")}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Manage
          </button>
        }
      />
    </div>
  );
}

type SplitEmphasis = "fi" | "acct" | "asset" | "total";

function getSplitAmtClass(emphasis: SplitEmphasis, isUnalloc: boolean): string {
  if (emphasis === "total") {
    return isUnalloc
      ? "text-slate-700 dark:text-slate-200"
      : "text-slate-950 dark:text-white";
  }
  if (emphasis === "fi") {
    return "text-slate-900 dark:text-slate-100 font-semibold";
  }
  if (emphasis === "acct") {
    return "text-slate-800 dark:text-slate-200 font-medium";
  }
  return isUnalloc
    ? "text-slate-500 dark:text-slate-400"
    : "text-slate-900 dark:text-slate-100 font-medium";
}

function getSplitHoverClass(clickable: boolean, isTotal: boolean): string {
  if (!clickable) return "";
  return isTotal
    ? "cursor-pointer hover:bg-blue-100/80 dark:hover:bg-blue-900/50 transition-colors"
    : "cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/35 transition-colors";
}

function SplitCellValue({
  isZero,
  zeroText,
  clickable,
  text,
  className,
  onClick,
}: {
  isZero: boolean;
  zeroText: string;
  clickable: boolean;
  text: string;
  className: string;
  onClick?: (e: React.MouseEvent) => void;
}) {
  if (isZero) {
    return (
      <span className="text-slate-400 dark:text-slate-500 font-normal">
        {zeroText}
      </span>
    );
  }
  if (clickable) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full text-right cursor-pointer focus:outline-none focus-visible:underline ${className}`}
      >
        {text}
      </button>
    );
  }
  return <span className={className}>{text}</span>;
}

function SplitCells({
  amount,
  pct,
  isUnalloc,
  emphasis,
  splitDisplayMode,
  fmtNum,
  onSelect,
}: {
  amount: number;
  pct: number;
  isUnalloc: boolean;
  emphasis: SplitEmphasis;
  splitDisplayMode: SplitDisplayMode;
  fmtNum: (n: number) => string;
  onSelect?: () => void;
}) {
  const isZero = isUnalloc ? amount <= 0.5 : amount <= 0.5 && pct <= 0.05;
  const amtClass = getSplitAmtClass(emphasis, isUnalloc);
  const clickable = !isZero && Boolean(onSelect);
  const handleClick = clickable
    ? (e: React.MouseEvent) => {
        e.stopPropagation();
        onSelect?.();
      }
    : undefined;
  const isTotal = emphasis === "total";
  const padY = isTotal ? "py-2" : "py-1";
  const borderCls = isTotal
    ? "border-l border-blue-200/60 dark:border-blue-900/50"
    : "border-l border-slate-200/70 dark:border-slate-800/80";
  const hoverCls = getSplitHoverClass(clickable, isTotal);
  const pctCls = isTotal
    ? "text-slate-600 dark:text-slate-300 font-medium"
    : "text-slate-500 dark:text-slate-400 font-normal";

  if (splitDisplayMode === "both") {
    return (
      <>
        <td
          className={`pl-2.5 pr-1.5 ${padY} text-right whitespace-nowrap ${borderCls} ${hoverCls} ${isTotal ? amtClass : ""}`}
        >
          <SplitCellValue
            isZero={isZero}
            zeroText="—"
            clickable={clickable}
            text={fmtNum(amount)}
            className={amtClass}
            onClick={handleClick}
          />
        </td>
        <td
          className={`pl-1.5 pr-2.5 ${padY} text-right whitespace-nowrap text-[10px] ${pctCls} ${hoverCls}`}
        >
          <SplitCellValue
            isZero={isZero}
            zeroText=""
            clickable={clickable}
            text={`${pct.toFixed(1)}%`}
            className=""
            onClick={handleClick}
          />
        </td>
      </>
    );
  }

  const text =
    splitDisplayMode === "pct" ? `${pct.toFixed(1)}%` : fmtNum(amount);
  return (
    <td
      className={`px-3 ${padY} text-right whitespace-nowrap ${borderCls} ${hoverCls} ${isTotal ? amtClass : ""}`}
    >
      <SplitCellValue
        isZero={isZero}
        zeroText="—"
        clickable={clickable}
        text={text}
        className={amtClass}
        onClick={handleClick}
      />
    </td>
  );
}

function AnnualTableHeader({
  tableColumns,
  tableHasRemainder,
  remainderLabel,
  remainderColor,
  splitDisplayMode,
  currency,
}: {
  tableColumns: ReadonlyArray<SplitColumnDef>;
  tableHasRemainder: boolean;
  remainderLabel: string;
  remainderColor: string;
  splitDisplayMode: SplitDisplayMode;
  currency: string;
}) {
  const isBoth = splitDisplayMode === "both";
  const colCls = isBoth
    ? "text-center min-w-[132px]"
    : "text-right min-w-[96px]";
  const alignCls = isBoth ? "justify-center" : "justify-end";

  return (
    <thead>
      <tr className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
        <th
          rowSpan={isBoth ? 2 : 1}
          className="bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-left align-middle whitespace-nowrap border-r border-slate-200 dark:border-slate-800 min-w-[180px]"
        >
          Asset
        </th>
        <th
          rowSpan={isBoth ? 2 : 1}
          className="bg-blue-100/75 dark:bg-blue-950/55 px-3 py-1.5 text-right align-middle whitespace-nowrap text-blue-950 dark:text-blue-100 border-r border-blue-200 dark:border-blue-800/80 min-w-[96px]"
        >
          Balance
        </th>

        {tableColumns.map((col) => (
          <th
            key={col.id}
            colSpan={isBoth ? 2 : 1}
            className={`px-3 py-1.5 whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80 ${colCls}`}
          >
            <span className={`inline-flex items-center gap-1.5 ${alignCls}`}>
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: col.color }}
              />
              <span>{col.name}</span>
            </span>
          </th>
        ))}

        {tableHasRemainder && (
          <th
            colSpan={isBoth ? 2 : 1}
            className={`px-3 py-1.5 whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80 ${colCls}`}
          >
            <span className={`inline-flex items-center gap-1.5 ${alignCls}`}>
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: remainderColor }}
              />
              <span>{remainderLabel}</span>
            </span>
          </th>
        )}
      </tr>

      {isBoth && (
        <tr className="bg-slate-50/50 dark:bg-slate-900/25 border-b border-slate-200 dark:border-slate-800 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {tableColumns.map((col) => (
            <React.Fragment key={`${col.id}-sub`}>
              <th className="pl-2.5 pr-1.5 py-0.5 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80">
                {currency}
              </th>
              <th className="pl-1.5 pr-2.5 py-0.5 text-right whitespace-nowrap">
                %
              </th>
            </React.Fragment>
          ))}
          {tableHasRemainder && (
            <>
              <th className="pl-2.5 pr-1.5 py-0.5 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80">
                {currency}
              </th>
              <th className="pl-1.5 pr-2.5 py-0.5 text-right whitespace-nowrap">
                %
              </th>
            </>
          )}
        </tr>
      )}
    </thead>
  );
}

function getBucketEntry(
  byGeo: Record<string, AllocationBucketEntry>,
  byClass: Record<string, AllocationBucketEntry>,
  colId: string,
  isGeoTable: boolean,
): AllocationBucketEntry {
  return (isGeoTable ? byGeo[colId] : byClass[colId]) ?? { amount: 0, pct: 0 };
}

function AnnualTableAssetRow({
  row,
  selectedAnnualPoint,
  tableColumns,
  tableHasRemainder,
  isGeoTable,
  remainderLabel,
  remColId,
  splitDisplayMode,
  fmtNum,
  onSelectDrilldown,
}: {
  row: SelectedYearAssetRow;
  selectedAnnualPoint: PortfolioValuationPoint;
  tableColumns: ReadonlyArray<SplitColumnDef>;
  tableHasRemainder: boolean;
  isGeoTable: boolean;
  remainderLabel: string;
  remColId: string;
  splitDisplayMode: SplitDisplayMode;
  fmtNum: (n: number) => string;
  onSelectDrilldown: (d: PortfolioOverviewDrilldown) => void;
}) {
  const activeDim: OverviewDimension = isGeoTable ? "geography" : "assetClass";
  const openAssetPanel = (colId?: string, colLabel?: string) =>
    onSelectDrilldown({
      kind: "asset",
      assetId: row.asset.id,
      point: selectedAnnualPoint,
      dimension: activeDim,
      colId,
      colLabel,
    });

  return (
    <tr className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/35">
      <td className="bg-white dark:bg-[#161D22] group-hover:bg-slate-50 dark:group-hover:bg-[#1B2329] pl-9 pr-3 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
        <button
          type="button"
          onClick={() => openAssetPanel()}
          className="w-full text-left cursor-pointer focus:outline-none focus-visible:underline text-slate-700 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
        >
          {row.asset.name}
        </button>
      </td>

      <td className="bg-blue-50/55 dark:bg-blue-950/25 group-hover:bg-blue-100/60 dark:group-hover:bg-blue-950/45 px-3 py-1 text-right whitespace-nowrap font-medium text-slate-900 dark:text-slate-100 border-r border-blue-200/90 dark:border-blue-800/70 transition-colors">
        <button
          type="button"
          onClick={() => openAssetPanel()}
          className="w-full text-right cursor-pointer focus:outline-none focus-visible:underline"
        >
          {row.value > 0 ? fmtNum(row.value) : "—"}
        </button>
      </td>

      {tableColumns.map((col) => {
        const entry = getBucketEntry(
          row.byGeo,
          row.byClass,
          col.id,
          isGeoTable,
        );
        return (
          <SplitCells
            key={`${row.asset.id}-${col.id}`}
            amount={entry.amount}
            pct={entry.pct}
            isUnalloc={false}
            emphasis="asset"
            splitDisplayMode={splitDisplayMode}
            fmtNum={fmtNum}
            onSelect={() => openAssetPanel(col.id, col.name)}
          />
        );
      })}

      {tableHasRemainder && (
        <SplitCells
          key={`${row.asset.id}-unalloc`}
          amount={isGeoTable ? row.unspecifiedGeoAmount : row.unallocatedAmount}
          pct={isGeoTable ? row.unspecifiedGeoPct : row.unallocatedPct}
          isUnalloc
          emphasis="asset"
          splitDisplayMode={splitDisplayMode}
          fmtNum={fmtNum}
          onSelect={() => openAssetPanel(remColId, remainderLabel)}
        />
      )}
    </tr>
  );
}

function AnnualTableAccountRow({
  institution,
  sub,
  isExpanded,
  people,
  selectedAnnualPoint,
  tableColumns,
  tableHasRemainder,
  isGeoTable,
  remainderLabel,
  remColId,
  splitDisplayMode,
  fmtNum,
  onToggleAccount,
  onSelectDrilldown,
}: {
  institution: string;
  sub: AccountOwnerGroup;
  isExpanded: boolean;
  people: FirePerson[];
  selectedAnnualPoint: PortfolioValuationPoint;
  tableColumns: ReadonlyArray<SplitColumnDef>;
  tableHasRemainder: boolean;
  isGeoTable: boolean;
  remainderLabel: string;
  remColId: string;
  splitDisplayMode: SplitDisplayMode;
  fmtNum: (n: number) => string;
  onToggleAccount: (key: string) => void;
  onSelectDrilldown: (d: PortfolioOverviewDrilldown) => void;
}) {
  const acctCompositeKey = `${institution}::${sub.key}`;
  const activeDim: OverviewDimension = isGeoTable ? "geography" : "assetClass";
  const openAccountPanel = (colId?: string, colLabel?: string) =>
    onSelectDrilldown({
      kind: "account",
      institution,
      accountKey: sub.key,
      accountLabel: sub.accountLabel,
      ownerId: sub.ownerId,
      jointOwnerIds: sub.jointOwnerIds,
      ownerLabel: sub.ownerLabel,
      assetIds: sub.rows.map((r) => r.asset.id),
      point: selectedAnnualPoint,
      dimension: activeDim,
      colId,
      colLabel,
    });

  return (
    <>
      <tr
        onClick={() => onToggleAccount(acctCompositeKey)}
        className="bg-slate-50/80 dark:bg-slate-800/30 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
      >
        <td className="bg-slate-50 dark:bg-[#192127] pl-4 pr-3 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleAccount(acctCompositeKey);
              }}
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${sub.accountLabel} assets`}
              className="p-0.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700/70 text-slate-400 dark:text-slate-500 shrink-0 cursor-pointer"
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {sub.accountLabel}
            </span>
            {sub.ownerLabel && (
              <>
                <span
                  aria-hidden="true"
                  className="hidden sm:inline text-[10px] text-slate-400 dark:text-slate-500"
                >
                  ·
                </span>
                <PersonBadge
                  personId={sub.ownerId}
                  people={people}
                  jointOwnerIds={sub.jointOwnerIds}
                  iconClassName="w-2.5 h-2.5 shrink-0"
                  className="text-[10px] font-medium p-1 sm:px-1.5 sm:py-0.5 rounded"
                  showJointIcon
                  hideLabelOnMobile
                  title={sub.ownerLabel}
                >
                  {sub.ownerLabel}
                </PersonBadge>
              </>
            )}
            {!isExpanded && sub.rows.length > 0 && (
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                ({sub.rows.length})
              </span>
            )}
          </div>
        </td>
        <td
          title={`Inspect ${sub.accountLabel} in ${selectedAnnualPoint.year}`}
          className="bg-blue-50/75 dark:bg-blue-950/35 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 px-3 py-1 text-right whitespace-nowrap font-medium text-slate-900 dark:text-slate-100 border-r border-blue-200/90 dark:border-blue-800/70 transition-colors"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openAccountPanel();
            }}
            className="w-full text-right cursor-pointer focus:outline-none focus-visible:underline"
          >
            {sub.total > 0 ? fmtNum(sub.total) : "—"}
          </button>
        </td>
        {tableColumns.map((col) => {
          const entry = getBucketEntry(
            sub.byGeo,
            sub.byClass,
            col.id,
            isGeoTable,
          );
          return (
            <SplitCells
              key={`${sub.key}-${col.id}`}
              amount={entry.amount}
              pct={entry.pct}
              isUnalloc={false}
              emphasis="acct"
              splitDisplayMode={splitDisplayMode}
              fmtNum={fmtNum}
              onSelect={() => openAccountPanel(col.id, col.name)}
            />
          );
        })}
        {tableHasRemainder && (
          <SplitCells
            key={`${sub.key}-unalloc`}
            amount={
              isGeoTable ? sub.unspecifiedGeoAmount : sub.unallocatedAmount
            }
            pct={isGeoTable ? sub.unspecifiedGeoPct : sub.unallocatedPct}
            isUnalloc
            emphasis="acct"
            splitDisplayMode={splitDisplayMode}
            fmtNum={fmtNum}
            onSelect={() => openAccountPanel(remColId, remainderLabel)}
          />
        )}
      </tr>

      {isExpanded &&
        sub.rows.map((row) => (
          <AnnualTableAssetRow
            key={row.asset.id}
            row={row}
            selectedAnnualPoint={selectedAnnualPoint}
            tableColumns={tableColumns}
            tableHasRemainder={tableHasRemainder}
            isGeoTable={isGeoTable}
            remainderLabel={remainderLabel}
            remColId={remColId}
            splitDisplayMode={splitDisplayMode}
            fmtNum={fmtNum}
            onSelectDrilldown={onSelectDrilldown}
          />
        ))}
    </>
  );
}

function AnnualTableFiSection({
  fiGroup,
  isFiCollapsed,
  expandedOverviewAccounts,
  people,
  selectedAnnualPoint,
  tableColumns,
  tableHasRemainder,
  isGeoTable,
  remainderLabel,
  remColId,
  splitDisplayMode,
  fmtNum,
  onToggleFi,
  onToggleAccount,
  onSelectDrilldown,
}: {
  fiGroup: InstitutionGroup;
  isFiCollapsed: boolean;
  expandedOverviewAccounts: Set<string>;
  people: FirePerson[];
  selectedAnnualPoint: PortfolioValuationPoint;
  tableColumns: ReadonlyArray<SplitColumnDef>;
  tableHasRemainder: boolean;
  isGeoTable: boolean;
  remainderLabel: string;
  remColId: string;
  splitDisplayMode: SplitDisplayMode;
  fmtNum: (n: number) => string;
  onToggleFi: (institution: string) => void;
  onToggleAccount: (key: string) => void;
  onSelectDrilldown: (d: PortfolioOverviewDrilldown) => void;
}) {
  const activeDim: OverviewDimension = isGeoTable ? "geography" : "assetClass";

  return (
    <>
      <tr
        onClick={() => onToggleFi(fiGroup.institution)}
        className="bg-slate-100/80 dark:bg-slate-800/65 hover:bg-slate-200/70 dark:hover:bg-slate-800/85 font-semibold cursor-pointer transition-colors"
      >
        <td className="bg-slate-100 dark:bg-[#1E272E] px-2.5 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
          <div className="inline-flex items-center gap-1 text-slate-900 dark:text-slate-50">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFi(fiGroup.institution);
              }}
              aria-expanded={!isFiCollapsed}
              aria-label={`${isFiCollapsed ? "Expand" : "Collapse"} ${fiGroup.institution}`}
              className="p-0.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700/70 text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer"
            >
              {isFiCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            <Landmark className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>{fiGroup.institution}</span>
            {isFiCollapsed && (
              <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                ({fiGroup.subgroups.length})
              </span>
            )}
          </div>
        </td>
        <td
          title={`Inspect ${fiGroup.institution} in ${selectedAnnualPoint.year}`}
          className="bg-blue-100/55 dark:bg-blue-950/45 hover:bg-blue-200/70 dark:hover:bg-blue-900/55 px-3 py-1 text-right whitespace-nowrap font-semibold text-slate-950 dark:text-white border-r border-blue-200/90 dark:border-blue-800/70 transition-colors"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectDrilldown({
                kind: "institution",
                key: fiGroup.institution,
                label: fiGroup.institution,
                point: selectedAnnualPoint,
              });
            }}
            className="w-full text-right cursor-pointer focus:outline-none focus-visible:underline"
          >
            {fiGroup.total > 0 ? fmtNum(fiGroup.total) : "—"}
          </button>
        </td>
        {tableColumns.map((col) => {
          const entry = getBucketEntry(
            fiGroup.byGeo,
            fiGroup.byClass,
            col.id,
            isGeoTable,
          );
          return (
            <SplitCells
              key={`${fiGroup.institution}-${col.id}`}
              amount={entry.amount}
              pct={entry.pct}
              isUnalloc={false}
              emphasis="fi"
              splitDisplayMode={splitDisplayMode}
              fmtNum={fmtNum}
              onSelect={() =>
                onSelectDrilldown({
                  kind: "institution",
                  key: fiGroup.institution,
                  label: fiGroup.institution,
                  point: selectedAnnualPoint,
                  dimension: activeDim,
                  colId: col.id,
                  colLabel: col.name,
                })
              }
            />
          );
        })}
        {tableHasRemainder && (
          <SplitCells
            key={`${fiGroup.institution}-unalloc`}
            amount={
              isGeoTable
                ? fiGroup.unspecifiedGeoAmount
                : fiGroup.unallocatedAmount
            }
            pct={
              isGeoTable ? fiGroup.unspecifiedGeoPct : fiGroup.unallocatedPct
            }
            isUnalloc
            emphasis="fi"
            splitDisplayMode={splitDisplayMode}
            fmtNum={fmtNum}
            onSelect={() =>
              onSelectDrilldown({
                kind: "institution",
                key: fiGroup.institution,
                label: fiGroup.institution,
                point: selectedAnnualPoint,
                dimension: activeDim,
                colId: remColId,
                colLabel: remainderLabel,
              })
            }
          />
        )}
      </tr>

      {!isFiCollapsed &&
        fiGroup.subgroups.map((sub) => (
          <AnnualTableAccountRow
            key={`${fiGroup.institution}::${sub.key}`}
            institution={fiGroup.institution}
            sub={sub}
            isExpanded={expandedOverviewAccounts.has(
              `${fiGroup.institution}::${sub.key}`,
            )}
            people={people}
            selectedAnnualPoint={selectedAnnualPoint}
            tableColumns={tableColumns}
            tableHasRemainder={tableHasRemainder}
            isGeoTable={isGeoTable}
            remainderLabel={remainderLabel}
            remColId={remColId}
            splitDisplayMode={splitDisplayMode}
            fmtNum={fmtNum}
            onToggleAccount={onToggleAccount}
            onSelectDrilldown={onSelectDrilldown}
          />
        ))}
    </>
  );
}

function AnnualTableFooterRow({
  selectedAnnualPoint,
  tableColumns,
  tableHasRemainder,
  isGeoTable,
  remainderLabel,
  remColId,
  splitDisplayMode,
  fmtNum,
  onSelectDrilldown,
}: {
  selectedAnnualPoint: PortfolioValuationPoint;
  tableColumns: ReadonlyArray<SplitColumnDef>;
  tableHasRemainder: boolean;
  isGeoTable: boolean;
  remainderLabel: string;
  remColId: string;
  splitDisplayMode: SplitDisplayMode;
  fmtNum: (n: number) => string;
  onSelectDrilldown: (d: PortfolioOverviewDrilldown) => void;
}) {
  const dimension: OverviewDimension = isGeoTable ? "geography" : "assetClass";
  const openPoint = (colId?: string, colLabel?: string) =>
    onSelectDrilldown({
      kind: "point",
      pointId: selectedAnnualPoint.id,
      dimension,
      colId,
      colLabel,
    });

  return (
    <tfoot>
      <tr className="bg-blue-50/80 dark:bg-blue-950/40 border-t-2 border-blue-200 dark:border-blue-800/80 font-mono tabular-nums font-semibold">
        <td className="bg-[#EFF6FF] dark:bg-[#132030] hover:bg-blue-100/90 dark:hover:bg-blue-900/50 px-3 py-2 text-left whitespace-nowrap border-r border-blue-200 dark:border-blue-800/80 font-sans font-bold text-slate-950 dark:text-white transition-colors">
          <button
            type="button"
            onClick={() => openPoint()}
            className="w-full text-left cursor-pointer focus:outline-none focus-visible:underline"
          >
            <span>Total ({selectedAnnualPoint.year})</span>
            <span className="ml-1.5 text-[10px] font-normal text-slate-500 dark:text-slate-400">
              {selectedAnnualPoint.date}
            </span>
          </button>
        </td>

        <td className="bg-blue-100/90 dark:bg-blue-900/50 hover:bg-blue-200/80 dark:hover:bg-blue-900/70 px-3 py-2 text-right whitespace-nowrap font-bold text-blue-950 dark:text-white border-r border-blue-200 dark:border-blue-800/80 transition-colors">
          <button
            type="button"
            onClick={() => openPoint()}
            className="w-full text-right cursor-pointer focus:outline-none focus-visible:underline"
          >
            {fmtNum(selectedAnnualPoint.totalBalance)}
          </button>
        </td>

        {tableColumns.map((col) => {
          const entry = (isGeoTable
            ? selectedAnnualPoint.byGeography[col.id]
            : selectedAnnualPoint.byAssetClass[col.id]) ?? {
            amount: 0,
            pct: 0,
          };
          return (
            <SplitCells
              key={`total-${col.id}`}
              amount={entry.amount}
              pct={entry.pct}
              isUnalloc={false}
              emphasis="total"
              splitDisplayMode={splitDisplayMode}
              fmtNum={fmtNum}
              onSelect={() => openPoint(col.id, col.name)}
            />
          );
        })}

        {tableHasRemainder && (
          <SplitCells
            key="total-unalloc"
            amount={
              isGeoTable
                ? selectedAnnualPoint.unspecifiedGeoAmount
                : selectedAnnualPoint.unallocatedAmount
            }
            pct={
              isGeoTable
                ? selectedAnnualPoint.unspecifiedGeoPct
                : selectedAnnualPoint.unallocatedPct
            }
            isUnalloc
            emphasis="total"
            splitDisplayMode={splitDisplayMode}
            fmtNum={fmtNum}
            onSelect={() => openPoint(remColId, remainderLabel)}
          />
        )}
      </tr>
    </tfoot>
  );
}

function AnnualSplitHeaderControls({
  hasGeographyAllocations,
  isGeoTable,
  splitDisplayMode,
  hasGroups,
  areAllOverviewAccountsExpanded,
  onSelectDimension,
  onSelectSplitDisplayMode,
  onToggleAllOverviewRows,
}: {
  hasGeographyAllocations: boolean;
  isGeoTable: boolean;
  splitDisplayMode: SplitDisplayMode;
  hasGroups: boolean;
  areAllOverviewAccountsExpanded: boolean;
  onSelectDimension: (dim: OverviewDimension) => void;
  onSelectSplitDisplayMode: (mode: SplitDisplayMode) => void;
  onToggleAllOverviewRows: () => void;
}) {
  const activeCls =
    "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs";
  const idleCls =
    "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200";
  const labels: Record<SplitDisplayMode, string> = {
    both: "$ + %",
    pct: "%",
    amount: "$",
  };

  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      {hasGeographyAllocations && (
        <fieldset
          aria-label="Annual table split dimension"
          className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 m-0 border border-slate-200/80 dark:border-slate-800"
        >
          <button
            type="button"
            onClick={() => onSelectDimension("assetClass")}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              !isGeoTable ? activeCls : idleCls
            }`}
          >
            Class
          </button>
          <button
            type="button"
            onClick={() => onSelectDimension("geography")}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              isGeoTable ? activeCls : idleCls
            }`}
          >
            Geography
          </button>
        </fieldset>
      )}

      <fieldset
        aria-label="Allocation display format"
        className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 m-0 border border-slate-200/80 dark:border-slate-800"
      >
        {(["both", "pct", "amount"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onSelectSplitDisplayMode(m)}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              splitDisplayMode === m ? activeCls : idleCls
            }`}
          >
            {labels[m]}
          </button>
        ))}
      </fieldset>

      {hasGroups && (
        <button
          type="button"
          onClick={onToggleAllOverviewRows}
          className="min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          {areAllOverviewAccountsExpanded ? (
            <>
              <ChevronRight className="w-3 h-3" />
              Collapse accounts
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" />
              Expand all
            </>
          )}
        </button>
      )}
    </div>
  );
}

function AnnualSplitYearBar({
  annualSeries,
  selectedAnnualPoint,
  fmt,
  onSelectAnnualYear,
}: {
  annualSeries: PortfolioValuationPoint[];
  selectedAnnualPoint: PortfolioValuationPoint;
  fmt: (n: number) => string;
  onSelectAnnualYear: (year: number) => void;
}) {
  const deltaAmount = selectedAnnualPoint.deltaAmount;
  const deltaPositive = deltaAmount !== null && deltaAmount >= 0;

  return (
    <div className="px-4 py-1.5 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
      <div
        role="tablist"
        aria-label="Annual snapshot year"
        className="flex items-center gap-1 overflow-x-auto pb-0.5 md:pb-0"
      >
        {annualSeries.map((pt) => {
          const isActive = pt.year === selectedAnnualPoint.year;
          return (
            <button
              key={pt.year}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectAnnualYear(pt.year)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              }`}
            >
              {pt.year}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums shrink-0">
        <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
          As of {selectedAnnualPoint.date}
        </span>
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {fmt(selectedAnnualPoint.totalBalance)}
        </span>
        {deltaAmount !== null && (
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
              deltaPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {deltaPositive ? (
              <ArrowUp className="w-3 h-3 shrink-0" />
            ) : (
              <ArrowDown className="w-3 h-3 shrink-0" />
            )}
            {fmt(Math.abs(deltaAmount))}
            {selectedAnnualPoint.deltaPct !== null && (
              <span className="ml-0.5">
                ({selectedAnnualPoint.deltaPct >= 0 ? "+" : ""}
                {selectedAnnualPoint.deltaPct.toFixed(1)}%)
              </span>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

function AnnualSplitTable({
  annualSeries,
  selectedAnnualPoint,
  groupedSelectedYearAssetRows,
  hasGeographyAllocations,
  effectiveOverviewDimension,
  hasUnallocatedInSelectedYear,
  hasUnspecifiedGeoInSelectedYear,
  splitDisplayMode,
  areAllOverviewAccountsExpanded,
  collapsedOverviewFis,
  expandedOverviewAccounts,
  people,
  currency,
  fmt,
  fmtNum,
  onSelectDimension,
  onSelectSplitDisplayMode,
  onSelectAnnualYear,
  onToggleAllOverviewRows,
  onToggleFi,
  onToggleAccount,
  onSelectDrilldown,
}: {
  annualSeries: PortfolioValuationPoint[];
  selectedAnnualPoint: PortfolioValuationPoint | null;
  groupedSelectedYearAssetRows: InstitutionGroup[];
  hasGeographyAllocations: boolean;
  effectiveOverviewDimension: OverviewDimension;
  hasUnallocatedInSelectedYear: boolean;
  hasUnspecifiedGeoInSelectedYear: boolean;
  splitDisplayMode: SplitDisplayMode;
  areAllOverviewAccountsExpanded: boolean;
  collapsedOverviewFis: Set<string>;
  expandedOverviewAccounts: Set<string>;
  people: FirePerson[];
  currency: string;
  fmt: (n: number) => string;
  fmtNum: (n: number) => string;
  onSelectDimension: (dim: OverviewDimension) => void;
  onSelectSplitDisplayMode: (mode: SplitDisplayMode) => void;
  onSelectAnnualYear: (year: number) => void;
  onToggleAllOverviewRows: () => void;
  onToggleFi: (institution: string) => void;
  onToggleAccount: (key: string) => void;
  onSelectDrilldown: (d: PortfolioOverviewDrilldown) => void;
}) {
  const isGeoTable = effectiveOverviewDimension === "geography";
  const tableColumns = isGeoTable
    ? STANDARD_GEOGRAPHIES
    : STANDARD_ASSET_CLASSES;
  const tableHasRemainder = isGeoTable
    ? hasUnspecifiedGeoInSelectedYear
    : hasUnallocatedInSelectedYear;
  const remainderLabel = isGeoTable ? "Unspecified" : "Unallocated";
  const remainderColor = isGeoTable
    ? UNSPECIFIED_GEOGRAPHY_COLOR
    : UNALLOCATED_ASSET_CLASS_COLOR;
  const remColId = isGeoTable
    ? UNSPECIFIED_GEOGRAPHY_ID
    : UNALLOCATED_ASSET_CLASS_ID;
  const emptyColSpan =
    2 +
    (tableColumns.length + (tableHasRemainder ? 1 : 0)) *
      (splitDisplayMode === "both" ? 2 : 1);

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {isGeoTable
              ? "Annual Assets & Geography Split"
              : "Annual Assets & Asset Class Split"}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Values in whole {currency}. Click any balance or split cell to
            inspect.{" "}
            {isGeoTable
              ? "Geography allocations apply current regional ratios to each year's balance."
              : "Asset class allocations apply current ratios to each year's balance."}
          </p>
        </div>

        <AnnualSplitHeaderControls
          hasGeographyAllocations={hasGeographyAllocations}
          isGeoTable={isGeoTable}
          splitDisplayMode={splitDisplayMode}
          hasGroups={groupedSelectedYearAssetRows.length > 0}
          areAllOverviewAccountsExpanded={areAllOverviewAccountsExpanded}
          onSelectDimension={onSelectDimension}
          onSelectSplitDisplayMode={onSelectSplitDisplayMode}
          onToggleAllOverviewRows={onToggleAllOverviewRows}
        />
      </div>

      {annualSeries.length === 0 || !selectedAnnualPoint ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No annual valuation snapshots recorded yet.
        </div>
      ) : (
        <>
          <AnnualSplitYearBar
            annualSeries={annualSeries}
            selectedAnnualPoint={selectedAnnualPoint}
            fmt={fmt}
            onSelectAnnualYear={onSelectAnnualYear}
          />

          <div
            role="tabpanel"
            aria-label={`${selectedAnnualPoint.year} assets by ${
              isGeoTable ? "geography" : "asset class"
            }`}
            className="overflow-x-auto"
          >
            <table className="w-full text-xs border-collapse">
              <AnnualTableHeader
                tableColumns={tableColumns}
                tableHasRemainder={tableHasRemainder}
                remainderLabel={remainderLabel}
                remainderColor={remainderColor}
                splitDisplayMode={splitDisplayMode}
                currency={currency}
              />

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {groupedSelectedYearAssetRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={emptyColSpan}
                      className="px-3 py-4 text-center font-sans text-xs text-slate-400 dark:text-slate-500"
                    >
                      No assets tracked yet.
                    </td>
                  </tr>
                ) : (
                  groupedSelectedYearAssetRows.map((fiGroup) => (
                    <AnnualTableFiSection
                      key={fiGroup.institution}
                      fiGroup={fiGroup}
                      isFiCollapsed={collapsedOverviewFis.has(
                        fiGroup.institution,
                      )}
                      expandedOverviewAccounts={expandedOverviewAccounts}
                      people={people}
                      selectedAnnualPoint={selectedAnnualPoint}
                      tableColumns={tableColumns}
                      tableHasRemainder={tableHasRemainder}
                      isGeoTable={isGeoTable}
                      remainderLabel={remainderLabel}
                      remColId={remColId}
                      splitDisplayMode={splitDisplayMode}
                      fmtNum={fmtNum}
                      onToggleFi={onToggleFi}
                      onToggleAccount={onToggleAccount}
                      onSelectDrilldown={onSelectDrilldown}
                    />
                  ))
                )}
              </tbody>

              <AnnualTableFooterRow
                selectedAnnualPoint={selectedAnnualPoint}
                tableColumns={tableColumns}
                tableHasRemainder={tableHasRemainder}
                isGeoTable={isGeoTable}
                remainderLabel={remainderLabel}
                remColId={remColId}
                splitDisplayMode={splitDisplayMode}
                fmtNum={fmtNum}
                onSelectDrilldown={onSelectDrilldown}
              />
            </table>
          </div>
        </>
      )}
    </section>
  );
}

interface FirePortfolioOverviewTabProps {
  summary: PortfolioSummary;
  totalGrowthAmount: number | null;
  totalGrowthPct: number | null;
  firstPoint: PortfolioValuationPoint | null;
  activeSeries: PortfolioValuationPoint[];
  fullTimelineCount: number;
  annualSeries: PortfolioValuationPoint[];
  selectedAnnualPoint: PortfolioValuationPoint | null;
  groupedSelectedYearAssetRows: InstitutionGroup[];
  effectiveOverviewDimension: OverviewDimension;
  chartGranularity: "annual" | "all";
  splitDisplayMode: SplitDisplayMode;
  hasUnallocatedInSelectedYear: boolean;
  hasUnspecifiedGeoInSelectedYear: boolean;
  areAllOverviewAccountsExpanded: boolean;
  collapsedOverviewFis: Set<string>;
  expandedOverviewAccounts: Set<string>;
  people: FirePerson[];
  currency: string;
  fmt: (n: number) => string;
  fmtNum: (n: number) => string;
  onSelectDimension: (dim: OverviewDimension) => void;
  onSelectGranularity: (g: "annual" | "all") => void;
  onSelectSplitDisplayMode: (mode: SplitDisplayMode) => void;
  onSelectAnnualYear: (year: number) => void;
  onToggleAllOverviewRows: () => void;
  onToggleFi: (institution: string) => void;
  onToggleAccount: (key: string) => void;
  onSelectDrilldown: (d: PortfolioOverviewDrilldown) => void;
  onSelectSubTab: (tab: FirePortfolioSubTab) => void;
  onGoToPeopleAccounts: (subTab?: FirePeopleAccountsSubTab) => void;
}

export function FirePortfolioOverviewTab({
  summary,
  totalGrowthAmount,
  totalGrowthPct,
  firstPoint,
  activeSeries,
  fullTimelineCount,
  annualSeries,
  selectedAnnualPoint,
  groupedSelectedYearAssetRows,
  effectiveOverviewDimension,
  chartGranularity,
  splitDisplayMode,
  hasUnallocatedInSelectedYear,
  hasUnspecifiedGeoInSelectedYear,
  areAllOverviewAccountsExpanded,
  collapsedOverviewFis,
  expandedOverviewAccounts,
  people,
  currency,
  fmt,
  fmtNum,
  onSelectDimension,
  onSelectGranularity,
  onSelectSplitDisplayMode,
  onSelectAnnualYear,
  onToggleAllOverviewRows,
  onToggleFi,
  onToggleAccount,
  onSelectDrilldown,
  onSelectSubTab,
  onGoToPeopleAccounts,
}: FirePortfolioOverviewTabProps) {
  return (
    <div className="space-y-4">
      <PortfolioOverviewKpis
        summary={summary}
        totalGrowthAmount={totalGrowthAmount}
        totalGrowthPct={totalGrowthPct}
        firstPointDate={firstPoint?.date}
        fmt={fmt}
      />

      <PortfolioOverviewToolbar
        hasGeographyAllocations={summary.hasGeographyAllocations}
        effectiveOverviewDimension={effectiveOverviewDimension}
        chartGranularity={chartGranularity}
        fullTimelineCount={fullTimelineCount}
        onSelectDimension={onSelectDimension}
        onSelectGranularity={onSelectGranularity}
      />

      <AssetClassRatioChart
        points={activeSeries}
        assetClasses={STANDARD_ASSET_CLASSES}
        granularity={chartGranularity}
        currency={currency}
        mode={effectiveOverviewDimension}
        onSelectPoint={(pt) =>
          onSelectDrilldown({
            kind: "point",
            pointId: pt.id,
            dimension: effectiveOverviewDimension,
          })
        }
      />

      <PortfolioBreakdownPies
        summary={summary}
        people={people}
        currency={currency}
        onSelectDrilldown={onSelectDrilldown}
        onSelectSubTab={onSelectSubTab}
        onGoToPeopleAccounts={onGoToPeopleAccounts}
      />

      <AnnualSplitTable
        annualSeries={annualSeries}
        selectedAnnualPoint={selectedAnnualPoint}
        groupedSelectedYearAssetRows={groupedSelectedYearAssetRows}
        hasGeographyAllocations={summary.hasGeographyAllocations}
        effectiveOverviewDimension={effectiveOverviewDimension}
        hasUnallocatedInSelectedYear={hasUnallocatedInSelectedYear}
        hasUnspecifiedGeoInSelectedYear={hasUnspecifiedGeoInSelectedYear}
        splitDisplayMode={splitDisplayMode}
        areAllOverviewAccountsExpanded={areAllOverviewAccountsExpanded}
        collapsedOverviewFis={collapsedOverviewFis}
        expandedOverviewAccounts={expandedOverviewAccounts}
        people={people}
        currency={currency}
        fmt={fmt}
        fmtNum={fmtNum}
        onSelectDimension={onSelectDimension}
        onSelectSplitDisplayMode={onSelectSplitDisplayMode}
        onSelectAnnualYear={onSelectAnnualYear}
        onToggleAllOverviewRows={onToggleAllOverviewRows}
        onToggleFi={onToggleFi}
        onToggleAccount={onToggleAccount}
        onSelectDrilldown={onSelectDrilldown}
      />
    </div>
  );
}
