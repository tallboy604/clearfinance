import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type React from "react";
import { useState } from "react";
import type {
  FireAccount,
  FireActiveDateRange,
  FirePerson,
  FirePortfolioAsset,
  FirePortfolioValuation,
  FireSecurity,
} from "../types/fire";
import { getPortfolioAssetTypeLabel } from "../utils/fireDefaults";
import {
  computeSecurityHoldingValue,
  formatSecurityUnits,
  getEffectiveAccountActiveStatus,
  type PortfolioValuationPoint,
} from "../utils/firePortfolio";
import {
  computeDraftAssetResolvedValue,
  type PendingDeleteSnapshot,
  resolveAssetOwnerInfo,
  resolveInactiveHint,
  type SnapshotListStat,
  type ValAccountGroup,
  type ValAssetRow,
  type ValFiGroup,
  type ValFormAssetsInfo,
  type ValViewAssetsInfo,
} from "../utils/firePortfolioViewHelpers";
import { NumericInput } from "./NumericInput";
import { PersonBadge } from "./PersonBadge";

function getDeltaToneClass(amount: number, soft = false): string {
  if (amount > 0) {
    return soft
      ? "text-emerald-600/90 dark:text-emerald-400/90"
      : "text-emerald-600 dark:text-emerald-400";
  }
  return soft
    ? "text-red-600/90 dark:text-red-400/90"
    : "text-red-600 dark:text-red-400";
}

function ValViewDeltaCell({
  diff,
  diffPct,
  fmtNum,
  soft = false,
  amountClassName,
  pctClassName,
}: {
  diff: number | null;
  diffPct: number | null;
  fmtNum: (n: number) => string;
  soft?: boolean;
  amountClassName: string;
  pctClassName: string;
}) {
  if (diff === null || Math.abs(diff) < 0.5) {
    return (
      <span className="text-slate-400 dark:text-slate-500 font-normal">—</span>
    );
  }
  return (
    <div className={`leading-tight ${getDeltaToneClass(diff, soft)}`}>
      <div className={amountClassName}>
        {diff > 0 ? "+" : "-"}
        {fmtNum(Math.abs(diff))}
      </div>
      {diffPct !== null && (
        <div className={pctClassName}>
          {diffPct >= 0 ? "+" : ""}
          {diffPct.toFixed(1)}%
        </div>
      )}
    </div>
  );
}

function MobileSnapshotDelta({
  pt,
  fmt,
}: {
  pt: PortfolioValuationPoint;
  fmt: (n: number) => string;
}) {
  if (pt.deltaAmount === null) {
    return (
      <span className="font-mono tabular-nums text-[9.5px] leading-tight shrink-0 text-slate-400 dark:text-slate-500">
        Base
      </span>
    );
  }
  const colorCls =
    pt.deltaAmount >= 0
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-red-600 dark:text-red-400";
  const label =
    pt.deltaPct !== null
      ? `${pt.deltaPct >= 0 ? "+" : ""}${pt.deltaPct.toFixed(1)}%`
      : `${pt.deltaAmount >= 0 ? "+" : "-"}${fmt(Math.abs(pt.deltaAmount))}`;
  return (
    <span
      className={`font-mono tabular-nums text-[9.5px] leading-tight shrink-0 ${colorCls}`}
    >
      {label}
    </span>
  );
}

function DesktopSnapshotDelta({
  pt,
  fmt,
}: {
  pt: PortfolioValuationPoint;
  fmt: (n: number) => string;
}) {
  if (pt.deltaAmount === null) {
    return (
      <span className="text-[10px] text-slate-400 dark:text-slate-500">
        Baseline
      </span>
    );
  }
  const isPos = pt.deltaAmount >= 0;
  return (
    <span
      className={`font-mono tabular-nums text-[10px] font-medium inline-flex items-center gap-0.5 ${
        isPos
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-red-600 dark:text-red-400"
      }`}
    >
      {isPos ? (
        <ArrowUp className="w-2.5 h-2.5 shrink-0" />
      ) : (
        <ArrowDown className="w-2.5 h-2.5 shrink-0" />
      )}
      {pt.deltaPct !== null
        ? `${pt.deltaPct >= 0 ? "+" : ""}${pt.deltaPct.toFixed(1)}%`
        : fmt(Math.abs(pt.deltaAmount))}
    </span>
  );
}

function SnapshotListItem({
  pt,
  isSelected,
  isLatest,
  snapStats,
  variant,
  fmt,
  onSelect,
}: {
  pt: PortfolioValuationPoint;
  isSelected: boolean;
  isLatest: boolean;
  snapStats: SnapshotListStat;
  variant: "mobile" | "desktop";
  fmt: (n: number) => string;
  onSelect: (id: string) => void;
}) {
  const assetWord = snapStats.assetCount === 1 ? "asset" : "assets";
  if (variant === "mobile") {
    return (
      <button
        type="button"
        role="tab"
        aria-selected={isSelected}
        onClick={() => onSelect(pt.id)}
        className={`shrink-0 min-w-[138px] text-left rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer ${
          isSelected
            ? "border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 shadow-xs"
            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800/40"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={`font-mono tabular-nums text-[11px] font-semibold leading-tight ${
              isSelected
                ? "text-blue-700 dark:text-blue-300"
                : "text-slate-900 dark:text-slate-100"
            }`}
          >
            {pt.date}
          </span>
          {isLatest && (
            <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400 leading-tight">
              Latest
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between gap-1.5 mt-0.5">
          <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-50 leading-tight">
            {fmt(pt.totalBalance)}
          </span>
          <MobileSnapshotDelta pt={pt} fmt={fmt} />
        </div>
        <div className="flex items-center justify-between gap-2 mt-0.5 text-[9.5px] leading-tight">
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            {snapStats.assetCount} {assetWord}
          </span>
          {snapStats.staleCount > 0 && (
            <span className="inline-flex items-center gap-0.5 font-medium text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
              <Clock className="w-2.5 h-2.5 shrink-0" />
              {snapStats.staleCount} out of date
            </span>
          )}
        </div>
      </button>
    );
  }

  const valWord = snapStats.staleCount === 1 ? "valuation" : "valuations";
  return (
    <button
      type="button"
      role="tab"
      aria-selected={isSelected}
      onClick={() => onSelect(pt.id)}
      className={`w-full text-left px-3.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
        isSelected
          ? "bg-blue-50/80 dark:bg-blue-950/35 border-l-blue-600"
          : "border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-mono tabular-nums text-xs font-semibold inline-flex items-center gap-1.5 ${
            isSelected
              ? "text-blue-700 dark:text-blue-300"
              : "text-slate-900 dark:text-slate-100"
          }`}
        >
          {pt.date}
        </span>
        {isLatest && (
          <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
            Latest
          </span>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 mt-0.5">
        <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50">
          {fmt(pt.totalBalance)}
        </span>
        <DesktopSnapshotDelta pt={pt} fmt={fmt} />
      </div>
      <div className="flex items-center justify-between gap-2 mt-1 text-[11px] leading-tight">
        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
          {snapStats.assetCount} {assetWord}
        </span>
        {snapStats.staleCount > 0 && (
          <span
            className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400 tabular-nums shrink-0"
            title={`${snapStats.staleCount} out of date ${valWord}`}
          >
            <Clock className="w-3 h-3 shrink-0" />
            {snapStats.staleCount} out of date
          </span>
        )}
      </div>
      {pt.note && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
          {pt.note}
        </p>
      )}
    </button>
  );
}

function SnapshotSwitcherMobile({
  valuationsCount,
  valuationPanelMode,
  draftValDate,
  draftValuationTotal,
  reversedTimeline,
  selectedValuationPointId,
  snapshotListStatsById,
  fmt,
  onSelectSnapshot,
}: {
  valuationsCount: number;
  valuationPanelMode: "view" | "add";
  draftValDate: string;
  draftValuationTotal: number;
  reversedTimeline: PortfolioValuationPoint[];
  selectedValuationPointId: string | null;
  snapshotListStatsById: Map<string, SnapshotListStat>;
  fmt: (n: number) => string;
  onSelectSnapshot: (id: string) => void;
}) {
  return (
    <div className="lg:hidden space-y-1">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Snapshots ({valuationsCount})
        </span>
      </div>
      <div
        role="tablist"
        aria-label="Choose valuation snapshot"
        className="flex items-stretch gap-1.5 overflow-x-auto pb-1 thin-scrollbar"
      >
        {valuationPanelMode === "add" && (
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="shrink-0 min-w-[122px] text-left rounded-lg border border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 px-2.5 py-1.5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-mono tabular-nums text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                {draftValDate || "New"}
              </span>
              <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400">
                Draft
              </span>
            </div>
            <p className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-50 leading-tight mt-0.5">
              {fmt(draftValuationTotal)}
            </p>
          </button>
        )}
        {reversedTimeline.map((pt, revIdx) => (
          <SnapshotListItem
            key={pt.id}
            pt={pt}
            variant="mobile"
            isSelected={
              valuationPanelMode !== "add" && selectedValuationPointId === pt.id
            }
            isLatest={revIdx === 0}
            snapStats={
              snapshotListStatsById.get(pt.id) ?? {
                assetCount: pt.recordedAssetCount,
                staleCount: 0,
              }
            }
            fmt={fmt}
            onSelect={onSelectSnapshot}
          />
        ))}
      </div>
    </div>
  );
}

function SnapshotSidebarDesktop({
  valuationsCount,
  valuationPanelMode,
  draftValDate,
  draftValNote,
  draftValuationTotal,
  reversedTimeline,
  selectedValuationPointId,
  snapshotListStatsById,
  fmt,
  onOpenCapture,
  onSelectSnapshot,
}: {
  valuationsCount: number;
  valuationPanelMode: "view" | "add";
  draftValDate: string;
  draftValNote: string;
  draftValuationTotal: number;
  reversedTimeline: PortfolioValuationPoint[];
  selectedValuationPointId: string | null;
  snapshotListStatsById: Map<string, SnapshotListStat>;
  fmt: (n: number) => string;
  onOpenCapture: () => void;
  onSelectSnapshot: (id: string) => void;
}) {
  return (
    <aside
      aria-label="Valuation snapshots"
      className="hidden lg:flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs lg:sticky lg:top-4 max-h-[calc(100vh-8rem)]"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Snapshots ({valuationsCount})
        </h3>
        <button
          type="button"
          onClick={onOpenCapture}
          disabled={valuationPanelMode === "add"}
          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-45 cursor-pointer inline-flex items-center gap-0.5"
        >
          <Plus className="w-3 h-3" />
          New
        </button>
      </div>

      <div
        role="tablist"
        aria-orientation="vertical"
        aria-label="Saved valuation snapshots"
        className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scrollbar"
      >
        {valuationPanelMode === "add" && (
          <div
            role="tab"
            tabIndex={0}
            aria-selected={true}
            className="px-3.5 py-2.5 bg-blue-50/80 dark:bg-blue-950/35 border-l-2 border-l-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-300">
                {draftValDate || "New snapshot"}
              </span>
              <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                Draft
              </span>
            </div>
            <p className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
              {fmt(draftValuationTotal)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {draftValNote.trim() || "Unsaved new valuation"}
            </p>
          </div>
        )}

        {reversedTimeline.map((pt, revIdx) => (
          <SnapshotListItem
            key={pt.id}
            pt={pt}
            variant="desktop"
            isSelected={
              valuationPanelMode !== "add" && selectedValuationPointId === pt.id
            }
            isLatest={revIdx === 0}
            snapStats={
              snapshotListStatsById.get(pt.id) ?? {
                assetCount: pt.recordedAssetCount,
                staleCount: 0,
              }
            }
            fmt={fmt}
            onSelect={onSelectSnapshot}
          />
        ))}
      </div>
    </aside>
  );
}

function computeNewValuationRowMetrics(params: {
  asset: FirePortfolioAsset;
  linkedSecurity: FireSecurity | null;
  draftValuationPriorSnapshot: FirePortfolioValuation | null;
  draftAmountStr: string;
  draftSecurityPriceStr: string;
  draftUnitsStr: string;
}) {
  const {
    asset,
    linkedSecurity,
    draftValuationPriorSnapshot,
    draftAmountStr,
    draftSecurityPriceStr,
    draftUnitsStr,
  } = params;
  const priorVal = draftValuationPriorSnapshot
    ? Math.max(0, draftValuationPriorSnapshot.values[asset.id] ?? 0)
    : null;

  let currentVal = 0;
  let effectiveUnitPrice = 0;
  if (linkedSecurity) {
    const rawUnits = Number(draftUnitsStr);
    const units = Number.isFinite(rawUnits) ? Math.max(0, rawUnits) : 0;
    const rawPrice = Number(draftSecurityPriceStr);
    effectiveUnitPrice = Number.isFinite(rawPrice)
      ? Math.max(0, rawPrice)
      : Math.max(0, linkedSecurity.unitPrice);
    currentVal = computeSecurityHoldingValue(units, effectiveUnitPrice);
  } else {
    const parsedDraft = Number(draftAmountStr);
    currentVal = Number.isFinite(parsedDraft) ? Math.max(0, parsedDraft) : 0;
  }

  return {
    priorVal,
    currentVal,
    effectiveUnitPrice,
    diff: priorVal !== null ? currentVal - priorVal : null,
  };
}

function NewValuationDeltaCell({
  diff,
  fmtNum,
}: {
  diff: number | null;
  fmtNum: (n: number) => string;
}) {
  return (
    <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap text-[10.5px] sm:text-[11px]">
      {diff === null || Math.abs(diff) < 0.5 ? (
        <span className="text-slate-400 dark:text-slate-500">—</span>
      ) : (
        <span className={getDeltaToneClass(diff)}>
          {diff > 0 ? "+" : "-"}
          {fmtNum(Math.abs(diff))}
        </span>
      )}
    </td>
  );
}

function NewValuationBalanceInputCell({
  asset,
  linkedSecurity,
  draftAmountStr,
  draftUnitsStr,
  currentVal,
  effectiveUnitPrice,
  fmtNum,
  onChangeAmount,
  onChangeUnits,
}: {
  asset: FirePortfolioAsset;
  linkedSecurity: FireSecurity | null;
  draftAmountStr: string;
  draftUnitsStr: string;
  currentVal: number;
  effectiveUnitPrice: number;
  fmtNum: (n: number) => string;
  onChangeAmount: (assetId: string, val: string) => void;
  onChangeUnits: (assetId: string, val: string) => void;
}) {
  if (!linkedSecurity) {
    return (
      <NumericInput
        value={draftAmountStr.trim() === "" ? null : Number(draftAmountStr)}
        min={0}
        step={1}
        allowEmpty
        onEmpty={() => onChangeAmount(asset.id, "")}
        onChange={(n) => onChangeAmount(asset.id, String(Math.round(n)))}
        ariaLabel={`${asset.name} balance`}
        placeholder="0"
        className="w-24 sm:w-36"
        inputClassName="min-h-[30px] sm:min-h-[34px] px-2 sm:px-2.5 py-0.5 sm:py-1 text-right"
      />
    );
  }

  return (
    <div className="inline-flex flex-col items-end gap-0.5">
      <div className="inline-flex items-center gap-1.5">
        <NumericInput
          value={draftUnitsStr.trim() === "" ? null : Number(draftUnitsStr)}
          min={0}
          step="any"
          allowEmpty
          onEmpty={() => onChangeUnits(asset.id, "")}
          onChange={(n) => onChangeUnits(asset.id, String(n))}
          ariaLabel={`${asset.name} shares or units`}
          placeholder="0"
          className="w-20 sm:w-28"
          inputClassName="min-h-[30px] sm:min-h-[34px] px-2 sm:px-2.5 py-0.5 sm:py-1 text-right"
        />
        <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
          units
        </span>
      </div>
      <span className="font-mono tabular-nums text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
        = {fmtNum(currentVal)}{" "}
        <span className="font-normal text-slate-400 dark:text-slate-500">
          (@ {effectiveUnitPrice.toFixed(2)})
        </span>
      </span>
    </div>
  );
}

function NewValuationAssetRow({
  asset,
  linkedSecurity,
  refDate,
  accountById,
  institutionActiveRanges,
  people,
  draftValuationPriorSnapshot,
  draftAmountStr,
  draftSecurityPriceStr,
  draftUnitsStr,
  fmtNum,
  onChangeAmount,
  onChangeUnits,
}: {
  asset: FirePortfolioAsset;
  linkedSecurity: FireSecurity | null;
  refDate: string;
  accountById: Map<string, FireAccount>;
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
  people: FirePerson[];
  draftValuationPriorSnapshot: FirePortfolioValuation | null;
  draftAmountStr: string;
  draftSecurityPriceStr: string;
  draftUnitsStr: string;
  fmtNum: (n: number) => string;
  onChangeAmount: (assetId: string, val: string) => void;
  onChangeUnits: (assetId: string, val: string) => void;
}) {
  const linkedAcct = asset.accountId
    ? accountById.get(asset.accountId)
    : undefined;
  const activeStatus = linkedAcct
    ? getEffectiveAccountActiveStatus(
        linkedAcct,
        refDate,
        institutionActiveRanges,
      )
    : null;
  const inactiveHint = resolveInactiveHint(activeStatus);
  const { ownerId, jointOwnerIds, ownerLabel } = resolveAssetOwnerInfo(
    asset,
    linkedAcct,
    people,
  );
  const { priorVal, currentVal, effectiveUnitPrice, diff } =
    computeNewValuationRowMetrics({
      asset,
      linkedSecurity,
      draftValuationPriorSnapshot,
      draftAmountStr,
      draftSecurityPriceStr,
      draftUnitsStr,
    });
  const typeLabel = getPortfolioAssetTypeLabel(asset.type);

  return (
    <tr
      className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/25 ${
        inactiveHint ? "opacity-75" : ""
      }`}
    >
      <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0">
        <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
          {asset.name}
        </div>
        <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5">
          <span>{asset.institution}</span>
          {linkedSecurity && (
            <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
              · {linkedSecurity.symbol}
            </span>
          )}
          <span className="sm:hidden">· {typeLabel}</span>
          {ownerLabel && (
            <span className="md:hidden inline-flex items-center">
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
            </span>
          )}
          {inactiveHint && (
            <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
              · {inactiveHint}
            </span>
          )}
        </div>
      </td>
      <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
        {typeLabel}
      </td>
      <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
        <PersonBadge
          personId={ownerId}
          people={people}
          jointOwnerIds={jointOwnerIds}
          iconClassName="w-3 h-3 shrink-0"
          className="text-[11px] font-medium px-1.5 py-0.5 rounded-md"
          showJointIcon
        >
          {ownerLabel}
        </PersonBadge>
      </td>
      {draftValuationPriorSnapshot && (
        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
          {priorVal && priorVal > 0 ? fmtNum(priorVal) : "—"}
        </td>
      )}
      <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right">
        <NewValuationBalanceInputCell
          asset={asset}
          linkedSecurity={linkedSecurity}
          draftAmountStr={draftAmountStr}
          draftUnitsStr={draftUnitsStr}
          currentVal={currentVal}
          effectiveUnitPrice={effectiveUnitPrice}
          fmtNum={fmtNum}
          onChangeAmount={onChangeAmount}
          onChangeUnits={onChangeUnits}
        />
      </td>
      {draftValuationPriorSnapshot && (
        <NewValuationDeltaCell diff={diff} fmtNum={fmtNum} />
      )}
    </tr>
  );
}

function DraftSecurityPricesSection({
  currency,
  referencedSecurities,
  assetsToShow,
  draftSecurityPrices,
  draftAssetUnits,
  draftValAmounts,
  securityById,
  draftValuationPriorSnapshot,
  fmt,
  onChangeSecurityPrice,
}: {
  currency: string;
  referencedSecurities: FireSecurity[];
  assetsToShow: FirePortfolioAsset[];
  draftSecurityPrices: Record<string, string>;
  draftAssetUnits: Record<string, string>;
  draftValAmounts: Record<string, string>;
  securityById: ReadonlyMap<string, FireSecurity>;
  draftValuationPriorSnapshot: FirePortfolioValuation | null;
  fmt: (n: number) => string;
  onChangeSecurityPrice: (secId: string, val: string) => void;
}) {
  if (referencedSecurities.length === 0) return null;

  return (
    <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-3 space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Shared Stock & ETF Prices ({currency})
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Update price once per Stock/ETF below — all mapped account holdings
            recompute automatically.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {referencedSecurities.map((sec) => {
          const linkedAssets = assetsToShow.filter(
            (a) => a.securityId === sec.id,
          );
          const groupTotal = linkedAssets.reduce(
            (sum, asset) =>
              sum +
              computeDraftAssetResolvedValue(
                asset,
                draftValAmounts,
                draftSecurityPrices,
                draftAssetUnits,
                securityById,
              ),
            0,
          );
          const priorPrice =
            draftValuationPriorSnapshot?.securityPrices?.[sec.id];
          const priceStr = draftSecurityPrices[sec.id] ?? "";
          return (
            <div
              key={sec.id}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] px-2.5 py-2 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-xs text-blue-700 dark:text-blue-300">
                      {sec.symbol}
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      {linkedAssets.length}{" "}
                      {linkedAssets.length === 1 ? "acct" : "accts"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {sec.name}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                  {fmt(groupTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  {priorPrice !== undefined
                    ? `Prior: ${priorPrice.toFixed(2)}`
                    : "Price / unit"}
                </span>
                <NumericInput
                  value={priceStr.trim() === "" ? null : Number(priceStr)}
                  min={0}
                  step={0.01}
                  allowEmpty
                  onEmpty={() => onChangeSecurityPrice(sec.id, "")}
                  onChange={(n) => onChangeSecurityPrice(sec.id, String(n))}
                  ariaLabel={`${sec.symbol} unit price`}
                  placeholder="0.00"
                  className="w-24"
                  inputClassName="min-h-[28px] px-2 py-0.5 text-right text-xs"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function collectReferencedSecurities(
  assets: FirePortfolioAsset[],
  securityById: ReadonlyMap<string, FireSecurity>,
): FireSecurity[] {
  const seenIds = new Set<string>();
  const out: FireSecurity[] = [];
  for (const asset of assets) {
    if (!asset.securityId || seenIds.has(asset.securityId)) continue;
    const sec = securityById.get(asset.securityId);
    if (sec) {
      seenIds.add(sec.id);
      out.push(sec);
    }
  }
  out.sort((a, b) => a.symbol.localeCompare(b.symbol));
  return out;
}

function NewValuationForm({
  currency,
  totalAssetsCount,
  draftValDateId,
  draftValNoteId,
  draftValDate,
  draftValNote,
  draftValAmounts,
  draftSecurityPrices,
  draftAssetUnits,
  securityById,
  duplicateDateValuation,
  valFormAssetsInfo,
  showInactiveAssetsInValForm,
  draftValuationPriorSnapshot,
  draftValuationTotal,
  draftValuationPrevTotal,
  accountById,
  institutionActiveRanges,
  people,
  fmt,
  fmtNum,
  onChangeDate,
  onChangeNote,
  onChangeAmount,
  onChangeSecurityPrice,
  onChangeAssetUnits,
  onToggleShowInactive,
  onCancel,
  onSubmit,
}: {
  currency: string;
  totalAssetsCount: number;
  draftValDateId: string;
  draftValNoteId: string;
  draftValDate: string;
  draftValNote: string;
  draftValAmounts: Record<string, string>;
  draftSecurityPrices: Record<string, string>;
  draftAssetUnits: Record<string, string>;
  securityById: ReadonlyMap<string, FireSecurity>;
  duplicateDateValuation: FirePortfolioValuation | null;
  valFormAssetsInfo: ValFormAssetsInfo;
  showInactiveAssetsInValForm: boolean;
  draftValuationPriorSnapshot: FirePortfolioValuation | null;
  draftValuationTotal: number;
  draftValuationPrevTotal: number | null;
  accountById: Map<string, FireAccount>;
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
  people: FirePerson[];
  fmt: (n: number) => string;
  fmtNum: (n: number) => string;
  onChangeDate: (val: string) => void;
  onChangeNote: (val: string) => void;
  onChangeAmount: (assetId: string, val: string) => void;
  onChangeSecurityPrice: (secId: string, val: string) => void;
  onChangeAssetUnits: (assetId: string, val: string) => void;
  onToggleShowInactive: () => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const totalDelta =
    draftValuationPrevTotal !== null
      ? draftValuationTotal - draftValuationPrevTotal
      : null;

  const referencedSecurities = collectReferencedSecurities(
    valFormAssetsInfo.assetsToShow,
    securityById,
  );

  return (
    <form onSubmit={onSubmit}>
      <div className="px-3 py-2 sm:px-4 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
            New Valuation
          </h3>
          <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Update shared Stock & ETF prices and enter balances or share counts
            as of the selected date ({currency}).
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[28px] sm:min-h-[32px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          Cancel
        </button>
      </div>

      <div className="p-2.5 sm:p-4 space-y-2.5 sm:space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <div className="min-w-0">
            <label
              htmlFor={draftValDateId}
              className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
            >
              Date
            </label>
            <input
              id={draftValDateId}
              type="date"
              required
              value={draftValDate}
              onChange={(e) => onChangeDate(e.target.value)}
              className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
          <div className="min-w-0">
            <label
              htmlFor={draftValNoteId}
              className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
            >
              Note (optional)
            </label>
            <input
              id={draftValNoteId}
              type="text"
              value={draftValNote}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="e.g., Year-end"
              className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
        </div>

        {duplicateDateValuation && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Another valuation already exists on {draftValDate}. Consider
              switching to that snapshot or picking a different date.
            </span>
          </div>
        )}

        {valFormAssetsInfo.hiddenCount > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              {showInactiveAssetsInValForm
                ? `Showing all ${totalAssetsCount} assets (including ${valFormAssetsInfo.hiddenCount} inactive on ${valFormAssetsInfo.refDate}).`
                : `Showing ${valFormAssetsInfo.activeCount} of ${totalAssetsCount} assets active on ${valFormAssetsInfo.refDate}.`}
            </span>
            <button
              type="button"
              onClick={onToggleShowInactive}
              className="font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              {showInactiveAssetsInValForm ? "Active only" : "Show all"}
            </button>
          </div>
        )}

        <DraftSecurityPricesSection
          currency={currency}
          referencedSecurities={referencedSecurities}
          assetsToShow={valFormAssetsInfo.assetsToShow}
          draftSecurityPrices={draftSecurityPrices}
          draftAssetUnits={draftAssetUnits}
          draftValAmounts={draftValAmounts}
          securityById={securityById}
          draftValuationPriorSnapshot={draftValuationPriorSnapshot}
          fmt={fmt}
          onChangeSecurityPrice={onChangeSecurityPrice}
        />

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 text-[10.5px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-left">
                  Asset
                </th>
                <th className="px-3 py-2 text-left hidden sm:table-cell">
                  Type
                </th>
                <th className="px-3 py-2 text-left hidden md:table-cell">
                  Owner
                </th>
                {draftValuationPriorSnapshot && (
                  <th className="px-3 py-2 text-right hidden sm:table-cell whitespace-nowrap">
                    Prior ({draftValuationPriorSnapshot.date})
                  </th>
                )}
                <th className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right whitespace-nowrap">
                  Balance / Units ({currency})
                </th>
                {draftValuationPriorSnapshot && (
                  <th className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right whitespace-nowrap">
                    <span className="sm:hidden">Δ</span>
                    <span className="hidden sm:inline">Change</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {valFormAssetsInfo.assetsToShow.map((asset) => {
                const linkedSecurity = asset.securityId
                  ? (securityById.get(asset.securityId) ?? null)
                  : null;
                return (
                  <NewValuationAssetRow
                    key={asset.id}
                    asset={asset}
                    linkedSecurity={linkedSecurity}
                    refDate={valFormAssetsInfo.refDate}
                    accountById={accountById}
                    institutionActiveRanges={institutionActiveRanges}
                    people={people}
                    draftValuationPriorSnapshot={draftValuationPriorSnapshot}
                    draftAmountStr={draftValAmounts[asset.id] ?? ""}
                    draftSecurityPriceStr={
                      linkedSecurity
                        ? (draftSecurityPrices[linkedSecurity.id] ?? "")
                        : ""
                    }
                    draftUnitsStr={draftAssetUnits[asset.id] ?? ""}
                    fmtNum={fmtNum}
                    onChangeAmount={onChangeAmount}
                    onChangeUnits={onChangeAssetUnits}
                  />
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 dark:bg-slate-900/70 border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
                <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-slate-900 dark:text-slate-100">
                  <span className="sm:hidden">Total</span>
                  <span className="hidden sm:inline">Total Portfolio</span>
                </td>
                <td className="hidden sm:table-cell" />
                <td className="hidden md:table-cell" />
                {draftValuationPriorSnapshot && (
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                    {draftValuationPrevTotal !== null
                      ? fmt(draftValuationPrevTotal)
                      : "—"}
                  </td>
                )}
                <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-right font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-slate-50 whitespace-nowrap">
                  {fmt(draftValuationTotal)}
                </td>
                {draftValuationPriorSnapshot && (
                  <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-right font-mono tabular-nums text-[10.5px] sm:text-[11px] whitespace-nowrap">
                    {totalDelta === null ? (
                      "—"
                    ) : (
                      <span
                        className={
                          totalDelta >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        }
                      >
                        {totalDelta >= 0 ? "+" : "-"}
                        {fmt(Math.abs(totalDelta))}
                      </span>
                    )}
                  </td>
                )}
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="flex items-center justify-end gap-1.5 sm:gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[32px] sm:min-h-[36px] px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!draftValDate}
            className="min-h-[32px] sm:min-h-[36px] px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
          >
            Save Valuation
          </button>
        </div>
      </div>
    </form>
  );
}

function SnapshotNoteEditor({
  selectedValuationPoint,
  selectedValuationRaw,
  isEditing,
  inlineNoteDraft,
  onStartEdit,
  onChangeDraft,
  onCancel,
  onCommit,
}: {
  selectedValuationPoint: PortfolioValuationPoint;
  selectedValuationRaw: FirePortfolioValuation;
  isEditing: boolean;
  inlineNoteDraft: string;
  onStartEdit: (val: FirePortfolioValuation) => void;
  onChangeDraft: (val: string) => void;
  onCancel: () => void;
  onCommit: (valId: string) => void;
}) {
  if (isEditing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCommit(selectedValuationRaw.id);
        }}
        className="mt-1 flex items-center gap-1 max-w-sm"
      >
        <input
          type="text"
          autoFocus
          value={inlineNoteDraft}
          onChange={(e) => onChangeDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onCancel();
            }
          }}
          placeholder="Snapshot note (e.g., Year-end)"
          aria-label="Snapshot note"
          className="min-w-0 flex-1 min-h-[26px] bg-white dark:bg-[#1B2329] border border-blue-500 rounded-md px-2 py-0.5 text-[11px] sm:text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />
        <button
          type="submit"
          aria-label="Save snapshot note"
          className="w-6 h-6 rounded-md bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel snapshot note edit"
          className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </form>
    );
  }

  return (
    <div className="mt-0.5 flex items-center gap-1 min-w-0">
      {selectedValuationPoint.note ? (
        <>
          <p className="text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400 truncate leading-tight">
            {selectedValuationPoint.note}
          </p>
          <button
            type="button"
            onClick={() => onStartEdit(selectedValuationRaw)}
            aria-label="Edit snapshot note"
            title="Edit note"
            className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-0.5 rounded transition-colors cursor-pointer shrink-0"
          >
            <Pencil className="w-3 h-3" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => onStartEdit(selectedValuationRaw)}
          className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors"
        >
          <Pencil className="w-2.5 h-2.5 shrink-0" />
          <span>Add note</span>
        </button>
      )}
    </div>
  );
}

function CompareSnapshotSelect({
  id,
  compareSelectValue,
  compareCandidates,
  prevValuationPointId,
  className,
  onChangeCompare,
}: {
  id?: string;
  compareSelectValue: string;
  compareCandidates: PortfolioValuationPoint[];
  prevValuationPointId: string | null;
  className: string;
  onChangeCompare: (id: string | null) => void;
}) {
  return (
    <select
      id={id}
      aria-label="Compare to snapshot"
      value={compareSelectValue}
      onChange={(e) => {
        const next = e.target.value;
        onChangeCompare(
          prevValuationPointId && next === prevValuationPointId ? null : next,
        );
      }}
      className={className}
    >
      <option value="__none__">None</option>
      {compareCandidates.map((cand) => (
        <option key={cand.id} value={cand.id}>
          {cand.date}
          {prevValuationPointId === cand.id ? " (Prior)" : ""}
        </option>
      ))}
    </select>
  );
}

function SnapshotDetailHeader({
  fullTimeline,
  selectedValuationIndex,
  selectedValuationPoint,
  selectedValuationRaw,
  editingInlineNoteValId,
  inlineNoteDraft,
  compareSelectValue,
  compareCandidates,
  prevValuationPointId,
  onSelectSnapshot,
  onStartInlineNoteEdit,
  onChangeInlineNoteDraft,
  onCancelInlineNoteEdit,
  onCommitInlineNoteEdit,
  onChangeCompare,
  onRequestDelete,
}: {
  fullTimeline: PortfolioValuationPoint[];
  selectedValuationIndex: number;
  selectedValuationPoint: PortfolioValuationPoint;
  selectedValuationRaw: FirePortfolioValuation;
  editingInlineNoteValId: string | null;
  inlineNoteDraft: string;
  compareSelectValue: string;
  compareCandidates: PortfolioValuationPoint[];
  prevValuationPointId: string | null;
  onSelectSnapshot: (id: string) => void;
  onStartInlineNoteEdit: (val: FirePortfolioValuation) => void;
  onChangeInlineNoteDraft: (val: string) => void;
  onCancelInlineNoteEdit: () => void;
  onCommitInlineNoteEdit: (valId: string) => void;
  onChangeCompare: (id: string | null) => void;
  onRequestDelete: (target: PendingDeleteSnapshot) => void;
}) {
  const isLatest = selectedValuationIndex === fullTimeline.length - 1;

  return (
    <>
      <div className="px-2.5 py-2 sm:px-4 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 shrink-0">
            <button
              type="button"
              disabled={selectedValuationIndex <= 0}
              onClick={() => {
                if (selectedValuationIndex > 0) {
                  onSelectSnapshot(fullTimeline[selectedValuationIndex - 1].id);
                }
              }}
              aria-label="Previous snapshot"
              title="Older snapshot"
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-l-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              disabled={isLatest}
              onClick={() => {
                if (!isLatest) {
                  onSelectSnapshot(fullTimeline[selectedValuationIndex + 1].id);
                }
              }}
              aria-label="Next snapshot"
              title="Newer snapshot"
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-r-lg border-l border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-x-1.5 sm:gap-x-2 min-w-0">
              <Calendar className="hidden sm:block w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <h3 className="font-mono tabular-nums font-bold text-xs sm:text-base text-slate-900 dark:text-slate-50 truncate">
                {selectedValuationPoint.date}
              </h3>
              {isLatest && (
                <span className="text-[10px] sm:text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                  Latest
                </span>
              )}
              <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums shrink-0">
                ({selectedValuationIndex + 1} of {fullTimeline.length})
              </span>
            </div>
            <SnapshotNoteEditor
              selectedValuationPoint={selectedValuationPoint}
              selectedValuationRaw={selectedValuationRaw}
              isEditing={editingInlineNoteValId === selectedValuationRaw.id}
              inlineNoteDraft={inlineNoteDraft}
              onStartEdit={onStartInlineNoteEdit}
              onChangeDraft={onChangeInlineNoteDraft}
              onCancel={onCancelInlineNoteEdit}
              onCommit={onCommitInlineNoteEdit}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {fullTimeline.length > 1 && (
            <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <label
                htmlFor="desktop-compare-snapshot-select"
                className="whitespace-nowrap"
              >
                Compare to
              </label>
              <CompareSnapshotSelect
                id="desktop-compare-snapshot-select"
                compareSelectValue={compareSelectValue}
                compareCandidates={compareCandidates}
                prevValuationPointId={prevValuationPointId}
                className="min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] px-2 py-0.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                onChangeCompare={onChangeCompare}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              onRequestDelete({
                id: selectedValuationRaw.id,
                date: selectedValuationPoint.date,
                assetCount: selectedValuationPoint.recordedAssetCount,
                totalBalance: selectedValuationPoint.totalBalance,
              })
            }
            aria-label={`Delete valuation ${selectedValuationPoint.date}`}
            title="Delete snapshot"
            className="min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {fullTimeline.length > 1 && (
        <div className="sm:hidden px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/25 flex items-center justify-between gap-2">
          <label
            htmlFor="mobile-compare-snapshot-select"
            className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
          >
            Compare to
          </label>
          <CompareSnapshotSelect
            id="mobile-compare-snapshot-select"
            compareSelectValue={compareSelectValue}
            compareCandidates={compareCandidates}
            prevValuationPointId={prevValuationPointId}
            className="min-h-[28px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] px-2 py-0.5 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
            onChangeCompare={onChangeCompare}
          />
        </div>
      )}
    </>
  );
}

function SnapshotSummaryStrip({
  selectedValuationPoint,
  compareValuationPoint,
  compareValuationId,
  isComparingToPrior,
  selectedCompareDeltaAmount,
  selectedCompareDeltaPct,
  totalAssetsCount,
  fmt,
}: {
  selectedValuationPoint: PortfolioValuationPoint;
  compareValuationPoint: PortfolioValuationPoint | null;
  compareValuationId: string | null;
  isComparingToPrior: boolean;
  selectedCompareDeltaAmount: number | null;
  selectedCompareDeltaPct: number | null;
  totalAssetsCount: number;
  fmt: (n: number) => string;
}) {
  const mobileCompareLabel = !compareValuationPoint
    ? "Compare"
    : isComparingToPrior
      ? "vs Prior"
      : `vs ${compareValuationPoint.date.slice(5)}`;
  const isPos =
    selectedCompareDeltaAmount !== null && selectedCompareDeltaAmount >= 0;

  return (
    <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/25">
      <div className="px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
        <p className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          <span className="sm:hidden">Total</span>
          <span className="hidden sm:inline">Total Portfolio</span>
        </p>
        <p className="font-mono tabular-nums font-bold text-sm sm:text-lg text-slate-900 dark:text-slate-50 mt-0.5 truncate leading-tight">
          {fmt(selectedValuationPoint.totalBalance)}
        </p>
      </div>

      <div className="px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
        <p className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          <span className="sm:hidden">{mobileCompareLabel}</span>
          <span className="hidden sm:inline">
            {compareValuationPoint
              ? `Change vs ${compareValuationPoint.date}`
              : "Change vs Prior"}
          </span>
        </p>
        {selectedCompareDeltaAmount === null ? (
          <p className="text-[11px] sm:text-sm font-medium text-slate-400 dark:text-slate-500 mt-0.5 sm:mt-1 truncate leading-tight">
            {compareValuationId === "__none__" ? (
              "None"
            ) : (
              <>
                Baseline<span className="hidden sm:inline"> snapshot</span>
              </>
            )}
          </p>
        ) : (
          <div
            className={`font-mono tabular-nums font-bold text-xs sm:text-base mt-0.5 leading-tight flex flex-col sm:flex-row sm:items-center sm:gap-1 ${
              isPos
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            <span className="inline-flex items-center gap-0.5 sm:gap-1 truncate">
              {isPos ? (
                <ArrowUp className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
              ) : (
                <ArrowDown className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
              )}
              {fmt(Math.abs(selectedCompareDeltaAmount))}
            </span>
            {selectedCompareDeltaPct !== null && (
              <span className="text-[10px] sm:text-xs font-semibold">
                ({selectedCompareDeltaPct >= 0 ? "+" : ""}
                {selectedCompareDeltaPct.toFixed(1)}%)
              </span>
            )}
          </div>
        )}
      </div>

      <div className="px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
        <p className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          <span className="sm:hidden">Assets</span>
          <span className="hidden sm:inline">Assets Recorded</span>
        </p>
        <p className="font-mono tabular-nums font-bold text-sm sm:text-lg text-slate-900 dark:text-slate-50 mt-0.5 leading-tight truncate">
          {selectedValuationPoint.recordedAssetCount}
          <span className="text-[10.5px] sm:text-xs font-normal text-slate-400 dark:text-slate-500 ml-0.5 sm:ml-1">
            / {totalAssetsCount}
          </span>
        </p>
      </div>
    </div>
  );
}

function ValViewBanners({
  valViewAssetsInfo,
  showInactiveAssetsInValView,
  totalAssetsCount,
  valViewStaleCount,
  valViewOutOfRangeCount,
  snapshotDate,
  onToggleShowInactive,
}: {
  valViewAssetsInfo: ValViewAssetsInfo;
  showInactiveAssetsInValView: boolean;
  totalAssetsCount: number;
  valViewStaleCount: number;
  valViewOutOfRangeCount: number;
  snapshotDate: string;
  onToggleShowInactive: () => void;
}) {
  return (
    <>
      {valViewAssetsInfo.hiddenCount > 0 && (
        <div className="px-2.5 py-1 sm:px-4 sm:py-1.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate">
            {showInactiveAssetsInValView
              ? `Showing all ${totalAssetsCount} (${valViewAssetsInfo.hiddenCount} inactive).`
              : `Hiding ${valViewAssetsInfo.hiddenCount} inactive asset${valViewAssetsInfo.hiddenCount === 1 ? "" : "s"}.`}
          </span>
          <button
            type="button"
            onClick={onToggleShowInactive}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer shrink-0"
          >
            {showInactiveAssetsInValView ? "Hide inactive" : "Show all"}
          </button>
        </div>
      )}

      {valViewStaleCount > 0 && (
        <div className="px-2.5 py-1.5 sm:px-4 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-[10.5px] sm:text-[11px] text-slate-600 dark:text-slate-300">
          <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <span className="font-semibold text-amber-700 dark:text-amber-300">
              {valViewStaleCount}{" "}
              {valViewStaleCount === 1 ? "asset balance" : "asset balances"}
            </span>{" "}
            {valViewStaleCount === 1 ? "is" : "are"} not current for{" "}
            <span className="font-mono tabular-nums font-medium">
              {snapshotDate}
            </span>
            .
          </span>
        </div>
      )}

      {valViewOutOfRangeCount > 0 && (
        <div className="px-2.5 py-1.5 sm:px-4 bg-rose-50/60 dark:bg-rose-950/25 border-b border-rose-200/80 dark:border-rose-900/60 flex items-center gap-2 text-[10.5px] sm:text-[11px] text-rose-800 dark:text-rose-200">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>
            <span className="font-semibold">
              {valViewOutOfRangeCount}{" "}
              {valViewOutOfRangeCount === 1 ? "valuation" : "valuations"}
            </span>{" "}
            {valViewOutOfRangeCount === 1 ? "falls" : "fall"} outside the parent
            account&apos;s active period on{" "}
            <span className="font-mono tabular-nums font-medium">
              {snapshotDate}
            </span>{" "}
            and {valViewOutOfRangeCount === 1 ? "is" : "are"} ignored in totals.
            Expand the account below to remove{" "}
            {valViewOutOfRangeCount === 1 ? "it" : "them"}.
          </span>
        </div>
      )}
    </>
  );
}

function ValViewInlineBalanceEditor({
  row,
  inlineAssetAmount,
  fmtNum,
  onChangeInlineAmount,
  onCommitInlineEdit,
  onCancelInlineEdit,
}: {
  row: ValAssetRow;
  inlineAssetAmount: string;
  fmtNum: (n: number) => string;
  onChangeInlineAmount: (val: string) => void;
  onCommitInlineEdit: (assetId: string) => void;
  onCancelInlineEdit: () => void;
}) {
  const isLinked = Boolean(row.security);
  const snapPrice = row.snapshotUnitPrice ?? row.security?.unitPrice ?? 0;
  const rawUnits = Number(inlineAssetAmount);
  const previewVal =
    isLinked && Number.isFinite(rawUnits)
      ? computeSecurityHoldingValue(Math.max(0, rawUnits), snapPrice)
      : null;

  return (
    <div className="inline-flex flex-col items-end gap-0.5">
      <div className="inline-flex items-center justify-end gap-1">
        <NumericInput
          value={
            inlineAssetAmount.trim() === "" ? null : Number(inlineAssetAmount)
          }
          min={0}
          step={isLinked ? "any" : 1}
          autoFocus
          allowEmpty
          onEmpty={() => onChangeInlineAmount("")}
          onChange={(n) =>
            onChangeInlineAmount(isLinked ? String(n) : String(Math.round(n)))
          }
          ariaLabel={
            isLinked
              ? `Edit units for ${row.asset.name}`
              : `Edit balance for ${row.asset.name}`
          }
          className="w-20 sm:w-28"
          inputClassName="min-h-[26px] border-blue-500 rounded-md px-1.5 py-0.5 text-[11.5px] sm:text-xs text-right"
        />
        <button
          type="button"
          onClick={() => onCommitInlineEdit(row.asset.id)}
          aria-label={`Save balance for ${row.asset.name}`}
          className="w-6 h-6 rounded-md bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Check className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onCancelInlineEdit}
          aria-label={`Cancel editing balance for ${row.asset.name}`}
          className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      {isLinked && previewVal !== null && (
        <span className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          units × {snapPrice.toFixed(2)} = {fmtNum(previewVal)}
        </span>
      )}
    </div>
  );
}

function ValViewStaticBalanceDisplay({
  row,
  selectedValuationRawId,
  fmtNum,
  onStartInlineEdit,
  onDeleteAssetValue,
}: {
  row: ValAssetRow;
  selectedValuationRawId: string;
  fmtNum: (n: number) => string;
  onStartInlineEdit: (row: ValAssetRow) => void;
  onDeleteAssetValue: (valuationId: string, assetId: string) => void;
}) {
  if (row.isOutOfRangeRecorded) {
    const outVal = row.outOfRangeRecordedVal;
    return (
      <>
        <span
          title="Recorded value falls outside account active range and is ignored"
          className="font-medium text-[11.5px] sm:text-xs leading-tight text-slate-400 dark:text-slate-500 line-through"
        >
          {outVal !== null && outVal > 0 ? fmtNum(outVal) : "0"}
        </span>
        <button
          type="button"
          onClick={() =>
            onDeleteAssetValue(selectedValuationRawId, row.asset.id)
          }
          aria-label={`Delete out-of-range valuation for ${row.asset.name}`}
          title="Delete out-of-range valuation"
          className="w-4 h-4 flex items-center justify-center text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 rounded transition-colors cursor-pointer shrink-0"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </>
    );
  }

  return (
    <>
      <span className="font-medium text-[11.5px] sm:text-xs leading-tight text-slate-700 dark:text-slate-200">
        {row.val > 0 ? fmtNum(row.val) : "—"}
      </span>
      <button
        type="button"
        onClick={() => onStartInlineEdit(row)}
        aria-label={
          row.security
            ? `Edit units for ${row.asset.name}`
            : `Edit balance for ${row.asset.name}`
        }
        title={row.security ? "Edit units" : "Edit balance"}
        className="w-4 h-4 flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded transition-colors cursor-pointer shrink-0"
      >
        <Pencil className="w-3 h-3" />
      </button>
    </>
  );
}

function ValViewAssetBalanceCell({
  row,
  selectedValuationRawId,
  isEditingInline,
  inlineAssetAmount,
  fmtNum,
  onChangeInlineAmount,
  onCommitInlineEdit,
  onCancelInlineEdit,
  onStartInlineEdit,
  onDeleteAssetValue,
}: {
  row: ValAssetRow;
  selectedValuationRawId: string;
  isEditingInline: boolean;
  inlineAssetAmount: string;
  fmtNum: (n: number) => string;
  onChangeInlineAmount: (val: string) => void;
  onCommitInlineEdit: (assetId: string) => void;
  onCancelInlineEdit: () => void;
  onStartInlineEdit: (row: ValAssetRow) => void;
  onDeleteAssetValue: (valuationId: string, assetId: string) => void;
}) {
  if (isEditingInline) {
    return (
      <ValViewInlineBalanceEditor
        row={row}
        inlineAssetAmount={inlineAssetAmount}
        fmtNum={fmtNum}
        onChangeInlineAmount={onChangeInlineAmount}
        onCommitInlineEdit={onCommitInlineEdit}
        onCancelInlineEdit={onCancelInlineEdit}
      />
    );
  }

  return (
    <>
      <div className="inline-flex items-center justify-end gap-1.5">
        <ValViewStaticBalanceDisplay
          row={row}
          selectedValuationRawId={selectedValuationRawId}
          fmtNum={fmtNum}
          onStartInlineEdit={onStartInlineEdit}
          onDeleteAssetValue={onDeleteAssetValue}
        />
      </div>
      {row.isNotCurrent && row.staleLabel && (
        <div className="pr-[22px] flex items-center justify-end gap-0.5 text-[9.5px] font-medium font-sans text-amber-600 dark:text-amber-400 leading-tight">
          <Clock className="w-2.5 h-2.5 shrink-0" />
          <span>{row.staleLabel}</span>
        </div>
      )}
      {row.val > 0 && (
        <div className="sm:hidden pr-[22px] text-[9.5px] text-slate-400 dark:text-slate-500 leading-tight">
          {row.sharePct.toFixed(1)}%
        </div>
      )}
    </>
  );
}

function ValViewAssetRow({
  row,
  selectedValuationRawId,
  showCompare,
  editingInlineAssetId,
  inlineAssetAmount,
  fmtNum,
  onOpenEditAssetModal,
  onChangeInlineAmount,
  onCommitInlineEdit,
  onCancelInlineEdit,
  onStartInlineEdit,
  onDeleteAssetValue,
}: {
  row: ValAssetRow;
  selectedValuationRawId: string;
  showCompare: boolean;
  editingInlineAssetId: string | null;
  inlineAssetAmount: string;
  fmtNum: (n: number) => string;
  onOpenEditAssetModal: (
    asset: FirePortfolioAsset,
    highlightValuationId?: string | null,
  ) => void;
  onChangeInlineAmount: (val: string) => void;
  onCommitInlineEdit: (assetId: string) => void;
  onCancelInlineEdit: () => void;
  onStartInlineEdit: (row: ValAssetRow) => void;
  onDeleteAssetValue: (valuationId: string, assetId: string) => void;
}) {
  return (
    <tr
      className={`bg-slate-50/55 dark:bg-slate-900/35 hover:bg-slate-100/70 dark:hover:bg-slate-800/40 ${
        row.val === 0 ? "opacity-65" : ""
      }`}
    >
      <td className="pl-10 pr-2.5 py-1.5 sm:pl-14 sm:pr-4 sm:py-1.5 min-w-0">
        <div className="border-l-2 border-slate-200 dark:border-slate-700 pl-2.5 min-w-0">
          <button
            type="button"
            onClick={() =>
              onOpenEditAssetModal(row.asset, selectedValuationRawId)
            }
            title={`Edit ${row.asset.name}`}
            className="text-left font-normal text-[11.5px] sm:text-xs text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:underline leading-snug cursor-pointer transition-colors"
          >
            {row.asset.name}
          </button>
          {row.security &&
            row.snapshotUnits !== null &&
            row.snapshotUnitPrice !== null && (
              <div className="text-[10px] font-mono tabular-nums text-blue-600 dark:text-blue-400 leading-tight">
                {row.security.symbol} · {formatSecurityUnits(row.snapshotUnits)}{" "}
                × {row.snapshotUnitPrice.toFixed(2)}
              </div>
            )}
          {row.inactiveHint && (
            <div className="text-[10px] font-mono tabular-nums text-rose-600 dark:text-rose-400 leading-tight">
              {row.inactiveHint}
            </div>
          )}
          {row.isOutOfRangeRecorded && (
            <div className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-600 dark:text-rose-400 leading-tight">
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
              <span>Outside active range · ignored</span>
            </div>
          )}
        </div>
      </td>
      <td className="px-3 py-1.5 text-slate-400 dark:text-slate-500 hidden sm:table-cell whitespace-nowrap text-[11px]">
        —
      </td>
      <td className="px-3 py-1.5 text-slate-400 dark:text-slate-500 hidden md:table-cell whitespace-nowrap text-[11px]">
        —
      </td>
      <td className="px-2.5 py-1.5 sm:px-3 sm:py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
        <ValViewAssetBalanceCell
          row={row}
          selectedValuationRawId={selectedValuationRawId}
          isEditingInline={editingInlineAssetId === row.asset.id}
          inlineAssetAmount={inlineAssetAmount}
          fmtNum={fmtNum}
          onChangeInlineAmount={onChangeInlineAmount}
          onCommitInlineEdit={onCommitInlineEdit}
          onCancelInlineEdit={onCancelInlineEdit}
          onStartInlineEdit={onStartInlineEdit}
          onDeleteAssetValue={onDeleteAssetValue}
        />
      </td>
      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
        {row.val > 0 ? `${row.sharePct.toFixed(1)}%` : "—"}
      </td>
      {showCompare && (
        <td className="px-2.5 py-1.5 sm:px-4 sm:py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
          <ValViewDeltaCell
            diff={row.diff}
            diffPct={row.diffPct}
            fmtNum={fmtNum}
            soft
            amountClassName="font-medium text-[10.5px] sm:text-[11px]"
            pctClassName="text-[9px] sm:text-[10px] opacity-80"
          />
        </td>
      )}
    </tr>
  );
}

function ValViewAccountRow({
  group,
  isExpanded,
  people,
  selectedValuationRawId,
  showCompare,
  editingInlineAssetId,
  inlineAssetAmount,
  fmtNum,
  onToggleAccount,
  onOpenEditAssetModal,
  onChangeInlineAmount,
  onCommitInlineEdit,
  onCancelInlineEdit,
  onStartInlineEdit,
  onDeleteAssetValue,
}: {
  group: ValAccountGroup;
  isExpanded: boolean;
  people: FirePerson[];
  selectedValuationRawId: string;
  showCompare: boolean;
  editingInlineAssetId: string | null;
  inlineAssetAmount: string;
  fmtNum: (n: number) => string;
  onToggleAccount: (key: string) => void;
  onOpenEditAssetModal: (
    asset: FirePortfolioAsset,
    highlightValuationId?: string | null,
  ) => void;
  onChangeInlineAmount: (val: string) => void;
  onCommitInlineEdit: (assetId: string) => void;
  onCancelInlineEdit: () => void;
  onStartInlineEdit: (row: ValAssetRow) => void;
  onDeleteAssetValue: (valuationId: string, assetId: string) => void;
}) {
  const hasMeta = Boolean(
    group.ownerLabel || group.inactiveHint || group.typeLabel,
  );
  return (
    <>
      <tr
        onClick={() => onToggleAccount(group.key)}
        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/35 cursor-pointer transition-colors ${
          group.total === 0 ? "opacity-65" : ""
        } ${isExpanded ? "bg-slate-50/60 dark:bg-slate-800/20" : ""}`}
      >
        <td className="pl-5 pr-2.5 py-1.5 sm:pl-8 sm:pr-4 sm:py-2 min-w-0">
          <div className="flex items-start gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${group.accountLabel}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleAccount(group.key);
              }}
              className="mt-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 flex-wrap leading-snug">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {group.accountLabel}
                </span>
                <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                  {group.assets.length}{" "}
                  {group.assets.length === 1 ? "asset" : "assets"}
                </span>
              </div>
              {hasMeta && (
                <div className="md:hidden flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight">
                  {group.ownerLabel && (
                    <PersonBadge
                      personId={group.ownerId}
                      people={people}
                      jointOwnerIds={group.jointOwnerIds}
                      iconClassName="w-2.5 h-2.5 shrink-0"
                      className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                      showJointIcon
                    >
                      {group.ownerLabel}
                    </PersonBadge>
                  )}
                  {group.typeLabel && (
                    <span className="sm:hidden">{group.typeLabel}</span>
                  )}
                  {group.inactiveHint && (
                    <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                      · {group.inactiveHint}
                    </span>
                  )}
                </div>
              )}
              {group.inactiveHint && (
                <div className="hidden md:block text-[10.5px] font-mono tabular-nums text-rose-600 dark:text-rose-400 leading-tight">
                  {group.inactiveHint}
                </div>
              )}
            </div>
          </div>
        </td>
        <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
          {group.typeLabel}
        </td>
        <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
          <PersonBadge
            personId={group.ownerId}
            people={people}
            jointOwnerIds={group.jointOwnerIds}
            iconClassName="w-3 h-3 shrink-0"
            className="text-[11px] font-medium px-1.5 py-0.5 rounded-md"
            showJointIcon
          >
            {group.ownerLabel}
          </PersonBadge>
        </td>
        <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
          <div className="pr-[22px]">
            <div className="font-semibold leading-tight text-slate-900 dark:text-slate-50">
              {group.total > 0 ? fmtNum(group.total) : "—"}
            </div>
            {group.staleCount > 0 && (
              <div className="flex items-center justify-end gap-0.5 text-[9.5px] sm:text-[10px] font-medium font-sans text-amber-600 dark:text-amber-400 leading-tight">
                <Clock className="w-2.5 h-2.5 shrink-0" />
                <span>{group.staleCount} not current</span>
              </div>
            )}
            {group.outOfRangeCount > 0 && (
              <div className="flex items-center justify-end gap-0.5 text-[9.5px] sm:text-[10px] font-medium font-sans text-rose-600 dark:text-rose-400 leading-tight">
                <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                <span>{group.outOfRangeCount} out of range (ignored)</span>
              </div>
            )}
            {group.total > 0 && (
              <div className="sm:hidden text-[10px] text-slate-400 dark:text-slate-500 leading-tight">
                {group.sharePct.toFixed(1)}%
              </div>
            )}
          </div>
        </td>
        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
          {group.total > 0 ? `${group.sharePct.toFixed(1)}%` : "—"}
        </td>
        {showCompare && (
          <td className="px-2.5 py-1.5 sm:px-4 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
            <ValViewDeltaCell
              diff={group.diff}
              diffPct={group.diffPct}
              fmtNum={fmtNum}
              amountClassName="font-medium text-[11px] sm:text-xs"
              pctClassName="text-[9.5px] sm:text-[10px] opacity-85"
            />
          </td>
        )}
      </tr>

      {isExpanded &&
        group.assets.map((row) => (
          <ValViewAssetRow
            key={row.asset.id}
            row={row}
            selectedValuationRawId={selectedValuationRawId}
            showCompare={showCompare}
            editingInlineAssetId={editingInlineAssetId}
            inlineAssetAmount={inlineAssetAmount}
            fmtNum={fmtNum}
            onOpenEditAssetModal={onOpenEditAssetModal}
            onChangeInlineAmount={onChangeInlineAmount}
            onCommitInlineEdit={onCommitInlineEdit}
            onCancelInlineEdit={onCancelInlineEdit}
            onStartInlineEdit={onStartInlineEdit}
            onDeleteAssetValue={onDeleteAssetValue}
          />
        ))}
    </>
  );
}

function ValViewFiSection({
  fiGroup,
  isFiCollapsed,
  expandedValAccounts,
  people,
  selectedValuationRawId,
  showCompare,
  editingInlineAssetId,
  inlineAssetAmount,
  fmtNum,
  onToggleFi,
  onToggleAllAccountsForFi,
  onToggleAccount,
  onOpenEditAssetModal,
  onChangeInlineAmount,
  onCommitInlineEdit,
  onCancelInlineEdit,
  onStartInlineEdit,
  onDeleteAssetValue,
}: {
  fiGroup: ValFiGroup;
  isFiCollapsed: boolean;
  expandedValAccounts: Set<string>;
  people: FirePerson[];
  selectedValuationRawId: string;
  showCompare: boolean;
  editingInlineAssetId: string | null;
  inlineAssetAmount: string;
  fmtNum: (n: number) => string;
  onToggleFi: (institution: string) => void;
  onToggleAllAccountsForFi: (fiGroup: ValFiGroup) => void;
  onToggleAccount: (key: string) => void;
  onOpenEditAssetModal: (
    asset: FirePortfolioAsset,
    highlightValuationId?: string | null,
  ) => void;
  onChangeInlineAmount: (val: string) => void;
  onCommitInlineEdit: (assetId: string) => void;
  onCancelInlineEdit: () => void;
  onStartInlineEdit: (row: ValAssetRow) => void;
  onDeleteAssetValue: (valuationId: string, assetId: string) => void;
}) {
  const areAllFiAccountsExpanded =
    !isFiCollapsed &&
    fiGroup.accounts.length > 0 &&
    fiGroup.accounts.every((g) => expandedValAccounts.has(g.key));

  return (
    <>
      <tr
        onClick={() => onToggleFi(fiGroup.institution)}
        className={`bg-slate-100/80 dark:bg-slate-800/65 hover:bg-slate-200/70 dark:hover:bg-slate-800/85 font-semibold cursor-pointer transition-colors ${
          fiGroup.total === 0 ? "opacity-65" : ""
        }`}
      >
        <td className="px-2.5 py-1.5 sm:px-4 sm:py-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              aria-expanded={!isFiCollapsed}
              aria-label={`${isFiCollapsed ? "Expand" : "Collapse"} ${fiGroup.institution}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFi(fiGroup.institution);
              }}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 shrink-0 cursor-pointer"
            >
              {isFiCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            <Landmark className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="text-slate-900 dark:text-slate-50 truncate">
              {fiGroup.institution}
            </span>
            <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400 shrink-0">
              {fiGroup.accounts.length}{" "}
              {fiGroup.accounts.length === 1 ? "acct" : "accts"}
            </span>
            {fiGroup.accounts.length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAllAccountsForFi(fiGroup);
                }}
                className="ml-1 text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                {areAllFiAccountsExpanded ? "Collapse all" : "Expand all"}
              </button>
            )}
          </div>
        </td>
        <td className="px-3 py-2 hidden sm:table-cell" />
        <td className="px-3 py-2 hidden md:table-cell" />
        <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
          <div className="pr-[22px]">
            <div className="font-bold leading-tight text-slate-900 dark:text-slate-50">
              {fiGroup.total > 0 ? fmtNum(fiGroup.total) : "—"}
            </div>
            {fiGroup.staleCount > 0 && (
              <div className="flex items-center justify-end gap-0.5 text-[9.5px] sm:text-[10px] font-medium font-sans text-amber-600 dark:text-amber-400 leading-tight">
                <Clock className="w-2.5 h-2.5 shrink-0" />
                <span>{fiGroup.staleCount} not current</span>
              </div>
            )}
            {fiGroup.total > 0 && (
              <div className="sm:hidden text-[10px] font-normal text-slate-500 dark:text-slate-400 leading-tight">
                {fiGroup.sharePct.toFixed(1)}%
              </div>
            )}
          </div>
        </td>
        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 hidden sm:table-cell whitespace-nowrap">
          {fiGroup.total > 0 ? `${fiGroup.sharePct.toFixed(1)}%` : "—"}
        </td>
        {showCompare && (
          <td className="px-2.5 py-1.5 sm:px-4 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
            <ValViewDeltaCell
              diff={fiGroup.diff}
              diffPct={fiGroup.diffPct}
              fmtNum={fmtNum}
              amountClassName="font-semibold text-[11px] sm:text-xs"
              pctClassName="text-[9.5px] sm:text-[10px] font-medium opacity-85"
            />
          </td>
        )}
      </tr>

      {!isFiCollapsed &&
        fiGroup.accounts.map((group) => (
          <ValViewAccountRow
            key={group.key}
            group={group}
            isExpanded={expandedValAccounts.has(group.key)}
            people={people}
            selectedValuationRawId={selectedValuationRawId}
            showCompare={showCompare}
            editingInlineAssetId={editingInlineAssetId}
            inlineAssetAmount={inlineAssetAmount}
            fmtNum={fmtNum}
            onToggleAccount={onToggleAccount}
            onOpenEditAssetModal={onOpenEditAssetModal}
            onChangeInlineAmount={onChangeInlineAmount}
            onCommitInlineEdit={onCommitInlineEdit}
            onCancelInlineEdit={onCancelInlineEdit}
            onStartInlineEdit={onStartInlineEdit}
            onDeleteAssetValue={onDeleteAssetValue}
          />
        ))}
    </>
  );
}

export interface FirePortfolioValuationsTabProps {
  currency: string;
  assetsCount: number;
  valuationsCount: number;
  fullTimeline: PortfolioValuationPoint[];
  reversedTimeline: PortfolioValuationPoint[];
  valuationPanelMode: "view" | "add";
  selectedValuationIndex: number;
  selectedValuationPoint: PortfolioValuationPoint | null;
  selectedValuationRaw: FirePortfolioValuation | null;
  prevValuationPoint: PortfolioValuationPoint | null;
  compareValuationPoint: PortfolioValuationPoint | null;
  compareValuationId: string | null;
  compareCandidates: PortfolioValuationPoint[];
  compareSelectValue: string;
  isComparingToPrior: boolean;
  selectedCompareDeltaAmount: number | null;
  selectedCompareDeltaPct: number | null;
  draftValDateId: string;
  draftValNoteId: string;
  draftValDate: string;
  draftValNote: string;
  draftValAmounts: Record<string, string>;
  securities: FireSecurity[];
  securityById: ReadonlyMap<string, FireSecurity>;
  draftSecurityPrices: Record<string, string>;
  draftAssetUnits: Record<string, string>;
  duplicateDateValuation: FirePortfolioValuation | null;
  valFormAssetsInfo: ValFormAssetsInfo;
  showInactiveAssetsInValForm: boolean;
  draftValuationPriorSnapshot: FirePortfolioValuation | null;
  draftValuationTotal: number;
  draftValuationPrevTotal: number | null;
  valViewAssetsInfo: ValViewAssetsInfo;
  showInactiveAssetsInValView: boolean;
  valViewAccountGroups: ValAccountGroup[];
  valViewFiGroups: ValFiGroup[];
  valViewStaleCount: number;
  valViewOutOfRangeCount: number;
  areAllValAccountsExpanded: boolean;
  collapsedValFis: Set<string>;
  expandedValAccounts: Set<string>;
  snapshotListStatsById: Map<string, SnapshotListStat>;
  editingInlineAssetId: string | null;
  inlineAssetAmount: string;
  editingInlineNoteValId: string | null;
  inlineNoteDraft: string;
  accountById: Map<string, FireAccount>;
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
  people: FirePerson[];
  fmt: (n: number) => string;
  fmtNum: (n: number) => string;
  onGoToAssets: () => void;
  onOpenAddAsset: () => void;
  onOpenCaptureValuation: () => void;
  onSelectSnapshot: (id: string) => void;
  onChangeCompare: (id: string | null) => void;
  onChangeDraftDate: (val: string) => void;
  onChangeDraftNote: (val: string) => void;
  onChangeDraftAmount: (assetId: string, val: string) => void;
  onChangeDraftSecurityPrice: (secId: string, val: string) => void;
  onChangeDraftAssetUnits: (assetId: string, val: string) => void;
  onCommitSnapshotSecurityPrice: (
    security: FireSecurity,
    nextPrice: number,
  ) => void;
  onToggleShowInactiveForm: () => void;
  onCancelValuationEdit: () => void;
  onSaveValuationForm: (e: React.FormEvent) => void;
  onToggleShowInactiveView: () => void;
  onToggleAllValAccounts: () => void;
  onToggleValFi: (institution: string) => void;
  onToggleAllValAccountsForFi: (fiGroup: ValFiGroup) => void;
  onToggleValAccount: (key: string) => void;
  onOpenEditAssetModal: (
    asset: FirePortfolioAsset,
    highlightValuationId?: string | null,
  ) => void;
  onChangeInlineAmount: (val: string) => void;
  onCommitInlineBalanceEdit: (assetId: string) => void;
  onCancelInlineBalanceEdit: () => void;
  onStartInlineBalanceEdit: (row: ValAssetRow) => void;
  onDeleteAssetValuationValue: (valuationId: string, assetId: string) => void;
  onStartInlineNoteEdit: (val: FirePortfolioValuation) => void;
  onChangeInlineNoteDraft: (val: string) => void;
  onCancelInlineNoteEdit: () => void;
  onCommitInlineNoteEdit: (valId: string) => void;
  onRequestDeleteSnapshot: (target: PendingDeleteSnapshot) => void;
}

function ValuationsTabHeader({
  isCaptureDisabled,
  onOpenCaptureValuation,
}: {
  isCaptureDisabled: boolean;
  onOpenCaptureValuation: () => void;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-slate-50 tracking-tight truncate">
            Portfolio Valuations
          </h2>
          <button
            type="button"
            onClick={onOpenCaptureValuation}
            disabled={isCaptureDisabled}
            className="sm:hidden min-h-[28px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Capture
          </button>
        </div>
        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
          Track portfolio value and allocation across institutions over time.
        </p>
      </div>
      <button
        type="button"
        onClick={onOpenCaptureValuation}
        disabled={isCaptureDisabled}
        className="hidden sm:inline-flex min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-medium items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Capture Valuation
      </button>
    </div>
  );
}

function ValViewTable({
  props,
  selectedValuationPoint,
  selectedValuationRaw,
}: {
  props: FirePortfolioValuationsTabProps;
  selectedValuationPoint: PortfolioValuationPoint;
  selectedValuationRaw: FirePortfolioValuation;
}) {
  const {
    currency,
    compareValuationPoint,
    isComparingToPrior,
    selectedCompareDeltaAmount,
    selectedCompareDeltaPct,
    valViewAccountGroups,
    valViewFiGroups,
    areAllValAccountsExpanded,
    collapsedValFis,
    expandedValAccounts,
    fmtNum,
  } = props;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 text-[10.5px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <th className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 text-left">
              <div className="flex items-center gap-2">
                <span>Institution / Account</span>
                {valViewAccountGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={props.onToggleAllValAccounts}
                    className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {areAllValAccountsExpanded ? "Collapse all" : "Expand all"}
                  </button>
                )}
              </div>
            </th>
            <th className="px-3 py-2.5 text-left hidden sm:table-cell">Type</th>
            <th className="px-3 py-2.5 text-left hidden md:table-cell">
              Owner
            </th>
            <th className="px-2.5 py-1.5 sm:px-3 sm:py-2.5 text-right whitespace-nowrap">
              <div className="pr-[22px]">
                <span className="sm:hidden">Balance</span>
                <span className="hidden sm:inline">Balance ({currency})</span>
              </div>
            </th>
            <th className="px-3 py-2.5 text-right hidden sm:table-cell whitespace-nowrap">
              % Share
            </th>
            {compareValuationPoint && (
              <th className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 text-right whitespace-nowrap">
                {isComparingToPrior
                  ? "vs Prior"
                  : `vs ${compareValuationPoint.date}`}
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {valViewFiGroups.map((fiGroup) => (
            <ValViewFiSection
              key={fiGroup.institution}
              fiGroup={fiGroup}
              isFiCollapsed={collapsedValFis.has(fiGroup.institution)}
              expandedValAccounts={expandedValAccounts}
              people={props.people}
              selectedValuationRawId={selectedValuationRaw.id}
              showCompare={Boolean(compareValuationPoint)}
              editingInlineAssetId={props.editingInlineAssetId}
              inlineAssetAmount={props.inlineAssetAmount}
              fmtNum={fmtNum}
              onToggleFi={props.onToggleValFi}
              onToggleAllAccountsForFi={props.onToggleAllValAccountsForFi}
              onToggleAccount={props.onToggleValAccount}
              onOpenEditAssetModal={props.onOpenEditAssetModal}
              onChangeInlineAmount={props.onChangeInlineAmount}
              onCommitInlineEdit={props.onCommitInlineBalanceEdit}
              onCancelInlineEdit={props.onCancelInlineBalanceEdit}
              onStartInlineEdit={props.onStartInlineBalanceEdit}
              onDeleteAssetValue={props.onDeleteAssetValuationValue}
            />
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-50 dark:bg-slate-900/70 border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
            <td className="px-2.5 py-2 sm:px-4 sm:py-2.5 text-slate-900 dark:text-slate-100">
              <span className="sm:hidden">Total</span>
              <span className="hidden sm:inline">
                Total ({selectedValuationPoint.date})
              </span>
            </td>
            <td className="hidden sm:table-cell" />
            <td className="hidden md:table-cell" />
            <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-right font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-slate-50 whitespace-nowrap">
              <div className="pr-[22px]">
                <div>{fmtNum(selectedValuationPoint.totalBalance)}</div>
                <div className="sm:hidden text-[9.5px] font-normal text-slate-500 dark:text-slate-400">
                  100.0%
                </div>
              </div>
            </td>
            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 hidden sm:table-cell whitespace-nowrap">
              100.0%
            </td>
            {compareValuationPoint && (
              <td className="px-2.5 py-2 sm:px-4 sm:py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                <ValViewDeltaCell
                  diff={selectedCompareDeltaAmount}
                  diffPct={selectedCompareDeltaPct}
                  fmtNum={fmtNum}
                  amountClassName="text-[11px] sm:text-xs"
                  pctClassName="text-[9.5px] sm:text-[10px] font-medium"
                />
              </td>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ValuationsEmptyState({
  hasAssets,
  onGoToAssets,
  onOpenAddAsset,
  onOpenCaptureValuation,
}: {
  hasAssets: boolean;
  onGoToAssets: () => void;
  onOpenAddAsset: () => void;
  onOpenCaptureValuation: () => void;
}) {
  if (!hasAssets) {
    return (
      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2 shadow-xs">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add at least{" "}
          <button
            type="button"
            onClick={onGoToAssets}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            one portfolio asset
          </button>{" "}
          before capturing dated valuations.
        </p>
        <button
          type="button"
          onClick={() => {
            onGoToAssets();
            onOpenAddAsset();
          }}
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
        >
          Add your first asset
        </button>
      </section>
    );
  }
  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3 shadow-xs">
      <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
        <History className="w-5 h-5" />
      </div>
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        No dated valuations captured yet
      </p>
      <button
        type="button"
        onClick={onOpenCaptureValuation}
        className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Capture First Valuation
      </button>
    </section>
  );
}

function ValViewSecurityPricesBar({
  selectedValuationRaw,
  valViewAccountGroups,
  fmt,
  onCommitPrice,
}: {
  selectedValuationRaw: FirePortfolioValuation;
  valViewAccountGroups: ValAccountGroup[];
  fmt: (n: number) => string;
  onCommitPrice: (security: FireSecurity, nextPrice: number) => void;
}) {
  const [editingSecId, setEditingSecId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState("");

  const secEntriesMap = new Map<
    string,
    {
      security: FireSecurity;
      unitPrice: number;
      holdingCount: number;
      totalUnits: number;
      totalVal: number;
    }
  >();

  for (const acctGroup of valViewAccountGroups) {
    for (const row of acctGroup.assets) {
      if (!row.security || row.isOutOfRangeRecorded) continue;
      const existing = secEntriesMap.get(row.security.id);
      const unitPrice =
        selectedValuationRaw.securityPrices?.[row.security.id] ??
        row.snapshotUnitPrice ??
        row.security.unitPrice;
      const units = row.snapshotUnits ?? 0;
      if (existing) {
        existing.holdingCount += 1;
        existing.totalUnits += units;
        existing.totalVal += row.val;
      } else {
        secEntriesMap.set(row.security.id, {
          security: row.security,
          unitPrice,
          holdingCount: 1,
          totalUnits: units,
          totalVal: row.val,
        });
      }
    }
  }

  const entries = Array.from(secEntriesMap.values()).sort((a, b) =>
    a.security.symbol.localeCompare(b.security.symbol),
  );
  if (entries.length === 0) return null;

  return (
    <div className="px-2.5 py-2 sm:px-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Stock & ETF Prices in Snapshot
        </span>
        <span className="text-[10px] text-slate-400 dark:text-slate-500">
          Edit a price to recalculate all linked accounts
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {entries.map((entry) => {
          const isEditing = editingSecId === entry.security.id;
          return (
            <div
              key={entry.security.id}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] px-2 py-1 inline-flex items-center gap-2 text-[11px]"
            >
              <span className="font-mono font-bold text-blue-700 dark:text-blue-300">
                {entry.security.symbol}
              </span>
              {isEditing ? (
                <div className="inline-flex items-center gap-1">
                  <NumericInput
                    value={priceDraft.trim() === "" ? null : Number(priceDraft)}
                    min={0}
                    step={0.01}
                    autoFocus
                    allowEmpty
                    onEmpty={() => setPriceDraft("")}
                    onChange={(n) => setPriceDraft(String(n))}
                    ariaLabel={`Edit snapshot price for ${entry.security.symbol}`}
                    className="w-20"
                    inputClassName="min-h-[24px] px-1.5 py-0.5 text-right text-[11px] border-blue-500 rounded"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = Number(priceDraft);
                      const nextPrice = Number.isFinite(parsed)
                        ? Math.max(0, parsed)
                        : 0;
                      onCommitPrice(entry.security, nextPrice);
                      setEditingSecId(null);
                      setPriceDraft("");
                    }}
                    aria-label={`Save price for ${entry.security.symbol}`}
                    className="w-5 h-5 rounded bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSecId(null);
                      setPriceDraft("");
                    }}
                    aria-label={`Cancel editing price for ${entry.security.symbol}`}
                    className="w-5 h-5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-100">
                    {entry.unitPrice.toFixed(2)}
                  </span>
                  <span className="hidden sm:inline font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
                    ({formatSecurityUnits(entry.totalUnits)} ·{" "}
                    {fmt(entry.totalVal)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSecId(entry.security.id);
                      setPriceDraft(String(entry.unitPrice));
                    }}
                    aria-label={`Edit snapshot price for ${entry.security.symbol}`}
                    title={`Edit ${entry.security.symbol} price`}
                    className="w-4 h-4 flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FirePortfolioValuationsTab(
  props: FirePortfolioValuationsTabProps,
) {
  const {
    currency,
    assetsCount,
    valuationsCount,
    fullTimeline,
    reversedTimeline,
    valuationPanelMode,
    selectedValuationIndex,
    selectedValuationPoint,
    selectedValuationRaw,
    prevValuationPoint,
    compareValuationPoint,
    compareValuationId,
    compareCandidates,
    compareSelectValue,
    isComparingToPrior,
    selectedCompareDeltaAmount,
    selectedCompareDeltaPct,
    valViewAssetsInfo,
    showInactiveAssetsInValView,
    valViewStaleCount,
    valViewOutOfRangeCount,
    snapshotListStatsById,
    fmt,
    fmtNum,
    onGoToAssets,
    onOpenAddAsset,
    onOpenCaptureValuation,
    onSelectSnapshot,
    onChangeCompare,
    onRequestDeleteSnapshot,
  } = props;

  const isCaptureDisabled = assetsCount === 0 || valuationPanelMode === "add";
  const showEmpty =
    assetsCount === 0 ||
    (valuationsCount === 0 && valuationPanelMode !== "add");

  return (
    <div className="space-y-2.5 sm:space-y-4">
      <ValuationsTabHeader
        isCaptureDisabled={isCaptureDisabled}
        onOpenCaptureValuation={onOpenCaptureValuation}
      />

      {showEmpty ? (
        <ValuationsEmptyState
          hasAssets={assetsCount > 0}
          onGoToAssets={onGoToAssets}
          onOpenAddAsset={onOpenAddAsset}
          onOpenCaptureValuation={onOpenCaptureValuation}
        />
      ) : (
        <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-4 lg:items-start">
          <SnapshotSwitcherMobile
            valuationsCount={valuationsCount}
            valuationPanelMode={valuationPanelMode}
            draftValDate={props.draftValDate}
            draftValuationTotal={props.draftValuationTotal}
            reversedTimeline={reversedTimeline}
            selectedValuationPointId={selectedValuationPoint?.id ?? null}
            snapshotListStatsById={snapshotListStatsById}
            fmt={fmt}
            onSelectSnapshot={onSelectSnapshot}
          />

          <SnapshotSidebarDesktop
            valuationsCount={valuationsCount}
            valuationPanelMode={valuationPanelMode}
            draftValDate={props.draftValDate}
            draftValNote={props.draftValNote}
            draftValuationTotal={props.draftValuationTotal}
            reversedTimeline={reversedTimeline}
            selectedValuationPointId={selectedValuationPoint?.id ?? null}
            snapshotListStatsById={snapshotListStatsById}
            fmt={fmt}
            onOpenCapture={onOpenCaptureValuation}
            onSelectSnapshot={onSelectSnapshot}
          />

          <section
            role="tabpanel"
            aria-label={
              valuationPanelMode === "add"
                ? "New portfolio valuation"
                : `Valuation snapshot ${selectedValuationPoint?.date ?? ""}`
            }
            className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs"
          >
            {valuationPanelMode === "add" ? (
              <NewValuationForm
                currency={currency}
                totalAssetsCount={assetsCount}
                draftValDateId={props.draftValDateId}
                draftValNoteId={props.draftValNoteId}
                draftValDate={props.draftValDate}
                draftValNote={props.draftValNote}
                draftValAmounts={props.draftValAmounts}
                draftSecurityPrices={props.draftSecurityPrices}
                draftAssetUnits={props.draftAssetUnits}
                securityById={props.securityById}
                duplicateDateValuation={props.duplicateDateValuation}
                valFormAssetsInfo={props.valFormAssetsInfo}
                showInactiveAssetsInValForm={props.showInactiveAssetsInValForm}
                draftValuationPriorSnapshot={props.draftValuationPriorSnapshot}
                draftValuationTotal={props.draftValuationTotal}
                draftValuationPrevTotal={props.draftValuationPrevTotal}
                accountById={props.accountById}
                institutionActiveRanges={props.institutionActiveRanges}
                people={props.people}
                fmt={fmt}
                fmtNum={fmtNum}
                onChangeDate={props.onChangeDraftDate}
                onChangeNote={props.onChangeDraftNote}
                onChangeAmount={props.onChangeDraftAmount}
                onChangeSecurityPrice={props.onChangeDraftSecurityPrice}
                onChangeAssetUnits={props.onChangeDraftAssetUnits}
                onToggleShowInactive={props.onToggleShowInactiveForm}
                onCancel={props.onCancelValuationEdit}
                onSubmit={props.onSaveValuationForm}
              />
            ) : selectedValuationPoint && selectedValuationRaw ? (
              <>
                <SnapshotDetailHeader
                  fullTimeline={fullTimeline}
                  selectedValuationIndex={selectedValuationIndex}
                  selectedValuationPoint={selectedValuationPoint}
                  selectedValuationRaw={selectedValuationRaw}
                  editingInlineNoteValId={props.editingInlineNoteValId}
                  inlineNoteDraft={props.inlineNoteDraft}
                  compareSelectValue={compareSelectValue}
                  compareCandidates={compareCandidates}
                  prevValuationPointId={prevValuationPoint?.id ?? null}
                  onSelectSnapshot={onSelectSnapshot}
                  onStartInlineNoteEdit={props.onStartInlineNoteEdit}
                  onChangeInlineNoteDraft={props.onChangeInlineNoteDraft}
                  onCancelInlineNoteEdit={props.onCancelInlineNoteEdit}
                  onCommitInlineNoteEdit={props.onCommitInlineNoteEdit}
                  onChangeCompare={onChangeCompare}
                  onRequestDelete={onRequestDeleteSnapshot}
                />

                <SnapshotSummaryStrip
                  selectedValuationPoint={selectedValuationPoint}
                  compareValuationPoint={compareValuationPoint}
                  compareValuationId={compareValuationId}
                  isComparingToPrior={isComparingToPrior}
                  selectedCompareDeltaAmount={selectedCompareDeltaAmount}
                  selectedCompareDeltaPct={selectedCompareDeltaPct}
                  totalAssetsCount={assetsCount}
                  fmt={fmt}
                />

                <ValViewBanners
                  valViewAssetsInfo={valViewAssetsInfo}
                  showInactiveAssetsInValView={showInactiveAssetsInValView}
                  totalAssetsCount={assetsCount}
                  valViewStaleCount={valViewStaleCount}
                  valViewOutOfRangeCount={valViewOutOfRangeCount}
                  snapshotDate={selectedValuationPoint.date}
                  onToggleShowInactive={props.onToggleShowInactiveView}
                />

                <ValViewSecurityPricesBar
                  selectedValuationRaw={selectedValuationRaw}
                  valViewAccountGroups={props.valViewAccountGroups}
                  fmt={fmt}
                  onCommitPrice={props.onCommitSnapshotSecurityPrice}
                />

                <ValViewTable
                  props={props}
                  selectedValuationPoint={selectedValuationPoint}
                  selectedValuationRaw={selectedValuationRaw}
                />
              </>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
