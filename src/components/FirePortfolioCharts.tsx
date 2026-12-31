import { Globe, Layers } from "lucide-react";
import type React from "react";
import { useCallback, useMemo, useState } from "react";
import type { FireAssetClass } from "../types/fire";
import { getCurrencySymbol } from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";
import {
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
  UNALLOCATED_ASSET_CLASS_COLOR,
  UNSPECIFIED_GEOGRAPHY_COLOR,
} from "../utils/fireDefaults";
import {
  type PortfolioValuationPoint,
  UNALLOCATED_ASSET_CLASS_ID,
  UNSPECIFIED_GEOGRAPHY_ID,
} from "../utils/firePortfolio";

const INSTITUTION_COLORS = [
  "#2563EB",
  "#059669",
  "#7C3AED",
  "#D97706",
  "#0891B2",
  "#DC2626",
  "#4F46E5",
  "#DB2777",
];

interface RatioSeriesItem {
  id: string;
  name: string;
  color: string;
}

function formatPointLabel(
  point: PortfolioValuationPoint,
  granularity: "annual" | "all",
): string {
  if (granularity === "annual") return String(point.year);
  return point.date;
}

function buildRatioSeries(
  mode: "assetClass" | "geography",
  assetClasses: ReadonlyArray<FireAssetClass>,
  hasUnallocated: boolean,
): RatioSeriesItem[] {
  if (mode === "geography") {
    const base = STANDARD_GEOGRAPHIES.map((g) => ({
      id: g.id as string,
      name: g.name,
      color: g.color,
    }));
    if (hasUnallocated) {
      base.push({
        id: UNSPECIFIED_GEOGRAPHY_ID,
        name: "Unspecified",
        color: UNSPECIFIED_GEOGRAPHY_COLOR,
      });
    }
    return base;
  }

  const effectiveClasses =
    assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const base = effectiveClasses.map((ac) => ({
    id: ac.id as string,
    name: ac.name,
    color: ac.color,
  }));
  if (hasUnallocated) {
    base.push({
      id: UNALLOCATED_ASSET_CLASS_ID,
      name: "Unallocated",
      color: UNALLOCATED_ASSET_CLASS_COLOR,
    });
  }
  return base;
}

function readSliceValue(
  pt: PortfolioValuationPoint,
  seriesId: string,
  mode: "assetClass" | "geography",
  field: "pct" | "amount",
): number {
  if (mode === "geography") {
    if (seriesId === UNSPECIFIED_GEOGRAPHY_ID) {
      return field === "pct" ? pt.unspecifiedGeoPct : pt.unspecifiedGeoAmount;
    }
    return pt.byGeography[seriesId]?.[field] ?? 0;
  }
  if (seriesId === UNALLOCATED_ASSET_CLASS_ID) {
    return field === "pct" ? pt.unallocatedPct : pt.unallocatedAmount;
  }
  return pt.byAssetClass[seriesId]?.[field] ?? 0;
}

interface RatioChartPointHitZoneProps {
  pt: PortfolioValuationPoint;
  idx: number;
  totalPoints: number;
  labelStep: number;
  granularity: "annual" | "all";
  isActive: boolean;
  cx: number;
  hitX: number;
  hitW: number;
  padTop: number;
  plotH: number;
  height: number;
  onHover: (idx: number) => void;
  onActivate: (pt: PortfolioValuationPoint, idx: number) => void;
}

function RatioChartPointHitZone({
  pt,
  idx,
  totalPoints,
  labelStep,
  granularity,
  isActive,
  cx,
  hitX,
  hitW,
  padTop,
  plotH,
  height,
  onHover,
  onActivate,
}: RatioChartPointHitZoneProps) {
  const showLabel = idx % labelStep === 0 || idx === totalPoints - 1;
  const anchor =
    totalPoints > 1 && idx === 0
      ? "start"
      : totalPoints > 1 && idx === totalPoints - 1
        ? "end"
        : "middle";
  const labelText = formatPointLabel(pt, granularity);

  return (
    <g>
      {showLabel && (
        <text
          x={cx}
          y={height - 8}
          textAnchor={anchor}
          className={`text-[10px] font-mono tabular-nums ${
            isActive
              ? "fill-slate-900 dark:fill-slate-100 font-semibold"
              : "fill-slate-500 dark:fill-slate-400"
          }`}
        >
          {labelText}
        </text>
      )}

      <rect
        x={hitX}
        y={padTop}
        width={hitW}
        height={plotH + 16}
        fill="transparent"
        role="menuitem"
        tabIndex={0}
        aria-label={`Inspect ${labelText}`}
        className="cursor-pointer focus:outline-none"
        onMouseEnter={() => onHover(idx)}
        onClick={() => onActivate(pt, idx)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onActivate(pt, idx);
          }
        }}
      />
    </g>
  );
}

interface RatioChartTooltipProps {
  activePoint: PortfolioValuationPoint;
  activeRelativeX: number;
  visibleSeries: RatioSeriesItem[];
  mode: "assetClass" | "geography";
  fmt: (n: number) => string;
}

function RatioChartTooltip({
  activePoint,
  activeRelativeX,
  visibleSeries,
  mode,
  fmt,
}: RatioChartTooltipProps) {
  return (
    <div
      className="pointer-events-none absolute top-1 z-10 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#1B2329]/95 shadow-lg backdrop-blur-xs px-3 py-2 text-[11px]"
      style={{
        left: activeRelativeX > 0.55 ? "12px" : undefined,
        right: activeRelativeX <= 0.55 ? "12px" : undefined,
      }}
    >
      <div className="flex items-center justify-between gap-2 pb-1 mb-1 border-b border-slate-100 dark:border-slate-800">
        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
          {activePoint.date}
        </span>
        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums privacy-blur">
          {fmt(activePoint.totalBalance)}
        </span>
      </div>
      <div className="space-y-1">
        {visibleSeries.map((s) => {
          const pct = readSliceValue(activePoint, s.id, mode, "pct");
          const amt = readSliceValue(activePoint, s.id, mode, "amount");
          if (pct <= 0.01 && amt <= 0.5) return null;
          return (
            <div key={s.id} className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate flex-1 min-w-0">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate">{s.name}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 text-right whitespace-nowrap shrink-0 privacy-blur">
                {fmt(amt)}
              </span>
              <span className="w-[44px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right whitespace-nowrap shrink-0">
                {pct.toFixed(1)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface AssetClassRatioChartProps {
  points: PortfolioValuationPoint[];
  assetClasses?: ReadonlyArray<FireAssetClass>;
  granularity: "annual" | "all";
  currency: string;
  mode?: "assetClass" | "geography";
  onSelectPoint?: (point: PortfolioValuationPoint, index: number) => void;
}

export function AssetClassRatioChart({
  points,
  assetClasses = STANDARD_ASSET_CLASSES,
  granularity,
  currency,
  mode = "assetClass",
  onSelectPoint,
}: AssetClassRatioChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });

  const hasUnallocated = useMemo(
    () =>
      mode === "geography"
        ? points.some((p) => p.unspecifiedGeoPct > 0.1)
        : points.some((p) => p.unallocatedPct > 0.1),
    [mode, points],
  );

  const series = useMemo(
    () => buildRatioSeries(mode, assetClasses, hasUnallocated),
    [assetClasses, hasUnallocated, mode],
  );

  const width = 900;
  const height = 196;
  const pad = { top: 14, right: 20, bottom: 26, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const yTicks = [0, 25, 50, 75, 100];
  const yOfPct = (pct: number) => pad.top + plotH - (pct / 100) * plotH;

  const xOfIdx = (idx: number) => {
    if (points.length <= 1) return pad.left + plotW / 2;
    return pad.left + (idx / (points.length - 1)) * plotW;
  };

  const activeIdx =
    hoveredIdx !== null && hoveredIdx < points.length ? hoveredIdx : null;
  const activePoint = activeIdx !== null ? points[activeIdx] : null;
  const activeRelativeX =
    activeIdx !== null ? (xOfIdx(activeIdx) - pad.left) / plotW : 0;
  const labelStep = points.length > 9 ? Math.ceil(points.length / 8) : 1;

  const getSlicePct = useCallback(
    (pt: PortfolioValuationPoint, seriesId: string) =>
      readSliceValue(pt, seriesId, mode, "pct"),
    [mode],
  );

  const visibleSeries = useMemo(() => {
    const active = series.filter((s) =>
      points.some((pt) => getSlicePct(pt, s.id) > 0.01),
    );
    return active.length > 0 ? active : series;
  }, [points, series, getSlicePct]);

  const stackedBands = useMemo(() => {
    if (points.length === 0 || visibleSeries.length === 0) return [];
    const cumByPoint = points.map(() => 0);

    return visibleSeries.map((s) => {
      const bottoms = points.map((_, idx) => cumByPoint[idx]);
      const tops = points.map((pt, idx) => {
        const next = Math.min(100, cumByPoint[idx] + getSlicePct(pt, s.id));
        cumByPoint[idx] = next;
        return next;
      });
      return {
        series: s,
        bottoms,
        tops,
      };
    });
  }, [points, visibleSeries, getSlicePct]);

  const handleActivatePoint = (pt: PortfolioValuationPoint, idx: number) => {
    if (onSelectPoint) {
      onSelectPoint(pt, idx);
    } else {
      setHoveredIdx((prev) => (prev === idx ? null : idx));
    }
  };

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {mode === "geography" ? (
            <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          ) : (
            <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
              {mode === "geography"
                ? "Geography Mix Over Time"
                : "Asset Class Mix Over Time"}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {mode === "geography"
                ? "How portfolio exposure shifts across regions (%)"
                : "How portfolio ratios shift across asset classes (%)"}
              {onSelectPoint ? " · Click a date to inspect" : ""}
            </p>
          </div>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="h-[152px] flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 text-center px-4">
          Capture a valuation to track portfolio mix over time.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block select-none overflow-visible"
            onMouseLeave={() => setHoveredIdx(null)}
            role="img"
            aria-label={
              mode === "geography"
                ? "Geography mix stacked percentage line chart over time"
                : "Asset class mix stacked percentage line chart over time"
            }
          >
            {yTicks.map((pct) => {
              const y = yOfPct(pct);
              return (
                <g key={pct}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="currentColor"
                    strokeWidth={pct === 0 ? 1 : 0.75}
                    strokeDasharray={pct === 0 ? undefined : "3 3"}
                    className={
                      pct === 0
                        ? "text-slate-300 dark:text-slate-700"
                        : "text-slate-200/80 dark:text-slate-800"
                    }
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}

            {points.length === 1 ? (
              <g>
                {stackedBands.map((band) => {
                  const cx = xOfIdx(0);
                  const yBottom = yOfPct(band.bottoms[0]);
                  const yTop = yOfPct(band.tops[0]);
                  const segH = Math.max(0, yBottom - yTop);
                  if (segH < 0.5) return null;
                  return (
                    <g key={band.series.id}>
                      <rect
                        x={cx - 18}
                        y={yTop}
                        width={36}
                        height={segH}
                        fill={band.series.color}
                        fillOpacity={0.26}
                      />
                      <line
                        x1={pad.left}
                        x2={width - pad.right}
                        y1={yTop}
                        y2={yTop}
                        stroke={band.series.color}
                        strokeWidth={1.5}
                        strokeDasharray="4 3"
                        strokeOpacity={0.65}
                      />
                      <circle
                        cx={cx}
                        cy={yTop}
                        r={activeIdx === 0 ? 4 : 3}
                        fill={band.series.color}
                        stroke="#ffffff"
                        strokeWidth={1.25}
                      />
                    </g>
                  );
                })}
              </g>
            ) : (
              <g>
                {stackedBands.map((band) => {
                  const topPoints = band.tops.map(
                    (pct, idx) => `${xOfIdx(idx)},${yOfPct(pct)}`,
                  );
                  const bottomPointsReversed = [...band.bottoms]
                    .reverse()
                    .map((pct, revIdx) => {
                      const idx = points.length - 1 - revIdx;
                      return `${xOfIdx(idx)},${yOfPct(pct)}`;
                    });
                  const areaPath = `M ${topPoints.join(" L ")} L ${bottomPointsReversed.join(" L ")} Z`;
                  const topLinePath = `M ${topPoints.join(" L ")}`;

                  return (
                    <g key={band.series.id}>
                      <path
                        d={areaPath}
                        fill={band.series.color}
                        fillOpacity={0.22}
                      />
                      <path
                        d={topLinePath}
                        fill="none"
                        stroke={band.series.color}
                        strokeWidth={1.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {points.length <= 24 &&
                        band.tops.map((pct, idx) => {
                          if (
                            getSlicePct(points[idx], band.series.id) <= 0.01 &&
                            activeIdx !== idx
                          ) {
                            return null;
                          }
                          return (
                            <circle
                              key={`${band.series.id}-${points[idx].id}`}
                              cx={xOfIdx(idx)}
                              cy={yOfPct(pct)}
                              r={activeIdx === idx ? 3.75 : 2}
                              fill={band.series.color}
                              stroke="#ffffff"
                              strokeWidth={activeIdx === idx ? 1.25 : 0.75}
                            />
                          );
                        })}
                    </g>
                  );
                })}
              </g>
            )}

            {activeIdx !== null && (
              <g className="pointer-events-none">
                <line
                  x1={xOfIdx(activeIdx)}
                  x2={xOfIdx(activeIdx)}
                  y1={pad.top}
                  y2={pad.top + plotH}
                  stroke="currentColor"
                  strokeWidth={1}
                  strokeDasharray="3 2"
                  className="text-slate-400 dark:text-slate-500"
                />
                {points.length > 24 &&
                  stackedBands.map((band) => (
                    <circle
                      key={`hover-dot-${band.series.id}`}
                      cx={xOfIdx(activeIdx)}
                      cy={yOfPct(band.tops[activeIdx])}
                      r={3.5}
                      fill={band.series.color}
                      stroke="#ffffff"
                      strokeWidth={1.25}
                    />
                  ))}
              </g>
            )}

            {points.map((pt, idx) => {
              const cx = xOfIdx(idx);
              const prevX = idx === 0 ? pad.left : (xOfIdx(idx - 1) + cx) / 2;
              const nextX =
                idx === points.length - 1
                  ? width - pad.right
                  : (cx + xOfIdx(idx + 1)) / 2;
              const hitX = points.length === 1 ? pad.left : prevX;
              const hitW =
                points.length === 1 ? plotW : Math.max(4, nextX - prevX);

              return (
                <RatioChartPointHitZone
                  key={pt.id}
                  pt={pt}
                  idx={idx}
                  totalPoints={points.length}
                  labelStep={labelStep}
                  granularity={granularity}
                  isActive={activeIdx === idx}
                  cx={cx}
                  hitX={hitX}
                  hitW={hitW}
                  padTop={pad.top}
                  plotH={plotH}
                  height={height}
                  onHover={setHoveredIdx}
                  onActivate={handleActivatePoint}
                />
              );
            })}
          </svg>

          {activePoint && activeIdx !== null && (
            <RatioChartTooltip
              activePoint={activePoint}
              activeRelativeX={activeRelativeX}
              visibleSeries={visibleSeries}
              mode={mode}
              fmt={fmt}
            />
          )}
        </div>
      )}

      {visibleSeries.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
          {visibleSeries.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-0.5 rounded-full shrink-0 inline-block"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.name}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const ACCOUNT_TYPE_COLORS = [
  "#2563EB",
  "#0284C7",
  "#4F46E5",
  "#0D9488",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#64748B",
];

const OWNER_COLORS = [
  "#0D9488",
  "#7C3AED",
  "#2563EB",
  "#D97706",
  "#DB2777",
  "#059669",
  "#4F46E5",
  "#64748B",
];

function describeDonutSlicePath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngleDeg: number,
  endAngleDeg: number,
): string {
  const startRad = ((startAngleDeg - 90) * Math.PI) / 180;
  const endRad = ((endAngleDeg - 90) * Math.PI) / 180;

  const x1 = cx + outerR * Math.cos(startRad);
  const y1 = cy + outerR * Math.sin(startRad);
  const x2 = cx + outerR * Math.cos(endRad);
  const y2 = cy + outerR * Math.sin(endRad);

  const x3 = cx + innerR * Math.cos(endRad);
  const y3 = cy + innerR * Math.sin(endRad);
  const x4 = cx + innerR * Math.cos(startRad);
  const y4 = cy + innerR * Math.sin(startRad);

  const largeArc = endAngleDeg - startAngleDeg > 180 ? 1 : 0;

  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    "Z",
  ].join(" ");
}

function formatBreakdownK(n: number, currency: string): string {
  const sym = getCurrencySymbol(currency);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs === 0) return `${sym}0`;
  if (abs < 1000) return `${sign}${sym}${Math.round(abs)}`;
  const k = abs / 1000;
  const formatted =
    k >= 10
      ? Math.round(k).toLocaleString("en-US")
      : k.toFixed(1).replace(/\.0$/, "");
  return `${sign}${sym}${formatted}k`;
}

export interface PortfolioBreakdownPieItem {
  key: string;
  label: string;
  total: number;
  pct: number;
  color?: string;
  count?: number;
}

interface ComputedDonutSlice extends PortfolioBreakdownPieItem {
  startAngle: number;
  endAngle: number;
  resolvedColor: string;
}

interface DonutSliceShapeProps {
  slice: ComputedDonutSlice;
  isHovered: boolean;
  isDimmed: boolean;
  formattedTotal: string;
  interactive: boolean;
  onHover: (key: string | null) => void;
  onSelect?: (slice: PortfolioBreakdownPieItem) => void;
}

function DonutSliceShape({
  slice,
  isHovered,
  isDimmed,
  formattedTotal,
  interactive,
  onHover,
  onSelect,
}: DonutSliceShapeProps) {
  const isFullCircle = slice.endAngle - slice.startAngle >= 359.95;
  const ariaLabel = `${slice.label}: ${formattedTotal} (${slice.pct.toFixed(1)}%)`;
  const titleText = `${ariaLabel}${interactive ? " · Click to inspect" : ""}`;
  const cursorClass = interactive ? "cursor-pointer" : "";

  const handleKeyDown = (e: React.KeyboardEvent<SVGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect?.(slice);
    }
  };

  if (isFullCircle) {
    return (
      <g
        role="menuitem"
        tabIndex={0}
        aria-label={ariaLabel}
        className={`transition-opacity duration-150 focus:outline-none ${cursorClass}`}
        style={{ opacity: isDimmed ? 0.45 : 1 }}
        onMouseEnter={() => onHover(slice.key)}
        onMouseLeave={() => onHover(null)}
        onClick={() => onSelect?.(slice)}
        onKeyDown={handleKeyDown}
      >
        <circle
          cx={60}
          cy={60}
          r={43}
          fill="none"
          stroke={slice.resolvedColor}
          strokeWidth={isHovered ? 24 : 21}
        />
        <title>{titleText}</title>
      </g>
    );
  }

  return (
    <path
      d={describeDonutSlicePath(
        60,
        60,
        isHovered ? 56 : 53,
        31,
        slice.startAngle,
        slice.endAngle,
      )}
      fill={slice.resolvedColor}
      stroke="currentColor"
      strokeWidth={1.25}
      role="menuitem"
      tabIndex={0}
      aria-label={ariaLabel}
      className={`text-white dark:text-[#161D22] transition-all duration-150 focus:outline-none ${cursorClass}`}
      style={{ opacity: isDimmed ? 0.4 : 1 }}
      onMouseEnter={() => onHover(slice.key)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelect?.(slice)}
      onKeyDown={handleKeyDown}
    >
      <title>{titleText}</title>
    </path>
  );
}

interface PortfolioBreakdownPieCardProps {
  title: string;
  items: PortfolioBreakdownPieItem[];
  currency: string;
  emptyText?: string;
  headerRight?: React.ReactNode;
  palette?: "accountType" | "institution" | "owner";
  className?: string;
  onSelectItem?: (item: PortfolioBreakdownPieItem) => void;
}

export function PortfolioBreakdownPieCard({
  title,
  items,
  currency,
  emptyText = "No data available.",
  headerRight,
  palette = "accountType",
  className = "",
  onSelectItem,
}: PortfolioBreakdownPieCardProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });
  const fmtK = (n: number) => formatBreakdownK(n, currency);

  const { slices, totalSum } = useMemo(() => {
    const colors =
      palette === "institution"
        ? INSTITUTION_COLORS
        : palette === "owner"
          ? OWNER_COLORS
          : ACCOUNT_TYPE_COLORS;
    const positive = items
      .filter((item) => Number.isFinite(item.total) && item.total > 0.004)
      .sort(
        (a, b) =>
          b.total - a.total ||
          a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
      );
    const sum = positive.reduce((acc, item) => acc + item.total, 0);
    if (sum <= 0.004) {
      return { slices: [], totalSum: 0 };
    }

    let currentAngle = 0;
    const mapped: ComputedDonutSlice[] = positive.map((item, idx) => {
      const pct = (item.total / sum) * 100;
      const sweep = (item.total / sum) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;
      return {
        ...item,
        pct,
        startAngle,
        endAngle,
        resolvedColor: item.color || colors[idx % colors.length],
      };
    });

    return { slices: mapped, totalSum: sum };
  }, [items, palette]);

  const activeSlice = useMemo(
    () =>
      hoveredKey ? (slices.find((s) => s.key === hoveredKey) ?? null) : null,
    [hoveredKey, slices],
  );

  return (
    <div
      className={`bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2 ${className}`.trim()}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display font-semibold text-xs text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        {headerRight}
      </div>

      {slices.length === 0 ? (
        <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
          {emptyText}
        </p>
      ) : (
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
            <svg
              viewBox="0 0 120 120"
              className="w-full h-full overflow-visible select-none"
              role="img"
              aria-label={title}
            >
              {slices.map((slice) => (
                <DonutSliceShape
                  key={slice.key}
                  slice={slice}
                  isHovered={hoveredKey === slice.key}
                  isDimmed={hoveredKey !== null && hoveredKey !== slice.key}
                  formattedTotal={fmt(slice.total)}
                  interactive={Boolean(onSelectItem)}
                  onHover={setHoveredKey}
                  onSelect={onSelectItem}
                />
              ))}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[54px]">
                {activeSlice ? activeSlice.label : "Total"}
              </span>
              <span className="font-mono tabular-nums text-[11px] font-bold text-slate-900 dark:text-slate-100 leading-tight privacy-blur">
                {activeSlice ? fmtK(activeSlice.total) : fmtK(totalSum)}
              </span>
              <span className="text-[9px] font-mono tabular-nums text-slate-400 dark:text-slate-500 leading-tight">
                {activeSlice
                  ? `${activeSlice.pct.toFixed(1)}%`
                  : `${slices.length} grp`}
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            {slices.map((slice) => {
              const isHovered = hoveredKey === slice.key;
              return (
                <button
                  key={slice.key}
                  type="button"
                  onMouseEnter={() => setHoveredKey(slice.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={onSelectItem ? () => onSelectItem(slice) : undefined}
                  disabled={!onSelectItem}
                  title={`${slice.label}${
                    slice.count !== undefined ? ` (${slice.count})` : ""
                  }: ${fmt(slice.total)} (${slice.pct.toFixed(1)}%)${onSelectItem ? " · Click to inspect" : ""}`}
                  className={`w-full flex items-center gap-2 px-1.5 py-0.5 rounded-md text-[11px] text-left transition-colors ${
                    onSelectItem ? "cursor-pointer" : "cursor-default"
                  } ${isHovered ? "bg-slate-100 dark:bg-slate-800/80" : ""}`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0 flex-1 text-slate-700 dark:text-slate-200 font-medium">
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: slice.resolvedColor }}
                    />
                    <span className="truncate">
                      {slice.label}
                      {slice.count !== undefined && (
                        <span className="font-normal text-slate-400 dark:text-slate-500 sm:inline lg:hidden hidden">
                          {" "}
                          · {slice.count}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="text-right font-mono tabular-nums text-[10px] sm:text-[11px] text-slate-900 dark:text-slate-100 font-semibold whitespace-nowrap shrink-0 privacy-blur">
                    <span className="sm:inline lg:hidden hidden">
                      {fmt(slice.total)}
                    </span>
                    <span className="sm:hidden lg:inline">
                      {fmtK(slice.total)}
                    </span>
                  </span>
                  <span className="w-[34px] sm:w-[44px] lg:w-[34px] text-right font-mono tabular-nums text-[10px] sm:text-[11px] font-normal text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    <span className="sm:inline lg:hidden hidden">
                      {slice.pct.toFixed(1)}%
                    </span>
                    <span className="sm:hidden lg:inline">
                      {Math.round(slice.pct)}%
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
