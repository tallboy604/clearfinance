import { ChevronDown, ChevronUp } from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { describePieSlicePath } from "../utils/chartHelpers";
import { SURFACE_CARD } from "./modalStyles";

export interface DonutPieItem {
  id: string;
  label: string;
  amount: number;
  subtitle?: string;
  badge?: string;
  txCount?: number;
}

export interface ComputedDonutSlice {
  item: DonutPieItem;
  pct: number;
  startAngle: number;
  endAngle: number;
  color: string;
  tooltip: string;
}

interface DonutSliceShapeProps {
  slice: ComputedDonutSlice;
  isHovered: boolean;
  isDimmed: boolean;
  interactive: boolean;
  onHover: (id: string | null) => void;
  onSelect?: (item: DonutPieItem) => void;
}

function DonutSliceShape({
  slice,
  isHovered,
  isDimmed,
  interactive,
  onHover,
  onSelect,
}: DonutSliceShapeProps) {
  const isFullCircle = slice.endAngle - slice.startAngle >= 359.95;
  const cursorClass = interactive ? "cursor-pointer" : "";

  const handleKeyDown = (e: React.KeyboardEvent<SVGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect?.(slice.item);
    }
  };

  if (isFullCircle) {
    return (
      <g
        role="menuitem"
        tabIndex={0}
        aria-label={slice.tooltip}
        className={`${cursorClass} transition-opacity duration-150 focus:outline-none`}
        style={{ opacity: isDimmed ? 0.45 : 1 }}
        onMouseEnter={() => onHover(slice.item.id)}
        onMouseLeave={() => onHover(null)}
        onClick={() => onSelect?.(slice.item)}
        onKeyDown={handleKeyDown}
      >
        <circle
          cx={100}
          cy={100}
          r={isHovered ? 73 : 70}
          fill="none"
          stroke={slice.color}
          strokeWidth={isHovered ? 38 : 34}
        />
        <title>{slice.tooltip}</title>
      </g>
    );
  }

  const pathD = describePieSlicePath(
    100,
    100,
    isHovered ? 90 : 86,
    50,
    slice.startAngle,
    slice.endAngle,
  );

  return (
    <path
      d={pathD}
      fill={slice.color}
      stroke="currentColor"
      strokeWidth={1.5}
      role="menuitem"
      tabIndex={0}
      aria-label={slice.tooltip}
      className={`text-white dark:text-[#161D22] ${cursorClass} transition-all duration-150 focus:outline-none`}
      style={{ opacity: isDimmed ? 0.4 : 1 }}
      onMouseEnter={() => onHover(slice.item.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelect?.(slice.item)}
      onKeyDown={handleKeyDown}
    >
      <title>{slice.tooltip}</title>
    </path>
  );
}

function DonutCenterOverlay({
  activeSlice,
  isTwoCol,
  centerTotalLabel,
  centerTotalFormatted,
  centerDefaultDetail,
  computedTotal,
  formatAmount,
  formatActiveCenterDetail,
}: {
  activeSlice: ComputedDonutSlice | null;
  isTwoCol: boolean;
  centerTotalLabel: string;
  centerTotalFormatted?: string;
  centerDefaultDetail?: string;
  computedTotal: number;
  formatAmount: (amount: number) => string;
  formatActiveCenterDetail?: (item: DonutPieItem, pct: number) => string;
}) {
  const detailText = activeSlice
    ? formatActiveCenterDetail
      ? formatActiveCenterDetail(activeSlice.item, activeSlice.pct)
      : `${activeSlice.pct.toFixed(1)}%`
    : centerDefaultDetail;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
      <span
        className={`text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate ${
          isTwoCol ? "max-w-[96px]" : "max-w-[92px]"
        }`}
      >
        {activeSlice ? activeSlice.item.label : centerTotalLabel}
      </span>
      <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
        {activeSlice
          ? formatAmount(activeSlice.item.amount)
          : (centerTotalFormatted ?? formatAmount(computedTotal))}
      </span>
      {detailText && (
        <span
          className={`text-[10px] font-mono tabular-nums ${
            activeSlice
              ? "text-blue-600 dark:text-blue-400 font-semibold"
              : "text-slate-400 dark:text-slate-500"
          }`}
        >
          {detailText}
        </span>
      )}
    </div>
  );
}

function DonutTwoColumnLegendItem({
  slice,
  isHovered,
  interactive,
  formatAmount,
  onHover,
  onSelectItem,
}: {
  slice: ComputedDonutSlice;
  isHovered: boolean;
  interactive: boolean;
  formatAmount: (amount: number) => string;
  onHover: (id: string | null) => void;
  onSelectItem?: (item: DonutPieItem) => void;
}) {
  return (
    <button
      type="button"
      title={slice.tooltip}
      onMouseEnter={() => onHover(slice.item.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelectItem?.(slice.item)}
      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11px] leading-tight transition-colors ${
        interactive ? "cursor-pointer" : "cursor-default"
      } ${
        isHovered
          ? "bg-slate-100 dark:bg-slate-800/80"
          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
      }`}
    >
      <span className="flex items-center gap-1.5 min-w-0 flex-1">
        <span
          className="w-2 h-2 rounded-xs shrink-0"
          style={{ backgroundColor: slice.color }}
        />
        <span className="text-slate-800 dark:text-slate-200 font-medium truncate text-left">
          {slice.item.label}
        </span>
        {slice.item.badge && (
          <span className="shrink-0 text-[10px] italic text-slate-500 dark:text-slate-400">
            {slice.item.badge}
          </span>
        )}
      </span>
      <span className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 shrink-0 text-right whitespace-nowrap">
        {formatAmount(slice.item.amount)}
      </span>
      <span className="w-[34px] font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 shrink-0 text-right whitespace-nowrap">
        {slice.pct.toFixed(0)}%
      </span>
    </button>
  );
}

function DonutSingleColumnLegendItem({
  slice,
  isHovered,
  formatAmount,
  onHover,
  onSelectItem,
}: {
  slice: ComputedDonutSlice;
  isHovered: boolean;
  formatAmount: (amount: number) => string;
  onHover: (id: string | null) => void;
  onSelectItem?: (item: DonutPieItem) => void;
}) {
  return (
    <button
      type="button"
      onMouseEnter={() => onHover(slice.item.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelectItem?.(slice.item)}
      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
        isHovered
          ? "bg-slate-100 dark:bg-slate-800/80"
          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span
          className="w-2.5 h-2.5 rounded-xs shrink-0"
          style={{ backgroundColor: slice.color }}
        />
        <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
          {slice.item.label}
        </span>
      </span>
      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
        {formatAmount(slice.item.amount)}{" "}
        <span className="text-[11px] text-slate-400 dark:text-slate-500">
          ({slice.pct.toFixed(0)}%)
        </span>
      </span>
    </button>
  );
}

function DonutLegendPanel({
  slices,
  visibleSlices,
  hoveredId,
  isTwoCol,
  interactive,
  defaultVisibleCount,
  isExpanded,
  formatAmount,
  expandText,
  onHover,
  onToggleExpanded,
  onSelectItem,
}: {
  slices: ComputedDonutSlice[];
  visibleSlices: ComputedDonutSlice[];
  hoveredId: string | null;
  isTwoCol: boolean;
  interactive: boolean;
  defaultVisibleCount: number;
  isExpanded: boolean;
  formatAmount: (amount: number) => string;
  expandText: (isExpanded: boolean, totalCount: number) => string;
  onHover: (id: string | null) => void;
  onToggleExpanded: () => void;
  onSelectItem?: (item: DonutPieItem) => void;
}) {
  return (
    <div
      className={`${
        isTwoCol ? "md:col-span-7 lg:col-span-8" : "sm:col-span-7"
      } flex flex-col justify-center space-y-1`}
    >
      {isTwoCol ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-0.5">
          {visibleSlices.map((slice) => (
            <DonutTwoColumnLegendItem
              key={slice.item.id}
              slice={slice}
              isHovered={hoveredId === slice.item.id}
              interactive={interactive}
              formatAmount={formatAmount}
              onHover={onHover}
              onSelectItem={onSelectItem}
            />
          ))}
        </div>
      ) : (
        visibleSlices.map((slice) => (
          <DonutSingleColumnLegendItem
            key={slice.item.id}
            slice={slice}
            isHovered={hoveredId === slice.item.id}
            formatAmount={formatAmount}
            onHover={onHover}
            onSelectItem={onSelectItem}
          />
        ))
      )}

      {slices.length > defaultVisibleCount && (
        <button
          type="button"
          onClick={onToggleExpanded}
          className={
            isTwoCol
              ? "self-start inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 px-2 py-0.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              : "self-start inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 px-2 py-1 -ml-0.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
          }
        >
          <span>{expandText(isExpanded, slices.length)}</span>
          {isExpanded ? (
            <ChevronUp className={isTwoCol ? "w-3 h-3" : "w-3.5 h-3.5"} />
          ) : (
            <ChevronDown className={isTwoCol ? "w-3 h-3" : "w-3.5 h-3.5"} />
          )}
        </button>
      )}
    </div>
  );
}

export interface DonutPieChartProps {
  title: string;
  subtitle?: string;
  items: DonutPieItem[];
  colors: readonly string[];
  emptyText: string;
  headerRight?: React.ReactNode;
  centerTotalLabel?: string;
  centerTotalFormatted?: string;
  centerDefaultDetail?: string;
  formatAmount: (amount: number) => string;
  formatTooltip?: (item: DonutPieItem, pct: number) => string;
  formatActiveCenterDetail?: (item: DonutPieItem, pct: number) => string;
  sortDescending?: boolean;
  defaultVisibleCount: number;
  legendLayout?: "single" | "two-column";
  cardPaddingClassName?: string;
  emptyClassName?: string;
  expandText: (isExpanded: boolean, totalCount: number) => string;
  onSelectItem?: (item: DonutPieItem) => void;
}

export function DonutPieChart({
  title,
  subtitle,
  items,
  colors,
  emptyText,
  headerRight,
  centerTotalLabel = "Total",
  centerTotalFormatted,
  centerDefaultDetail,
  formatAmount,
  formatTooltip,
  formatActiveCenterDetail,
  sortDescending = false,
  defaultVisibleCount,
  legendLayout = "single",
  cardPaddingClassName = "p-3.5 sm:p-4",
  emptyClassName = "py-10 text-slate-400",
  expandText,
  onSelectItem,
}: DonutPieChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const { slices, computedTotal } = useMemo(() => {
    const filtered = items.filter(
      (item) => Number.isFinite(item.amount) && item.amount > 0.004,
    );
    const ordered = sortDescending
      ? [...filtered].sort((a, b) => b.amount - a.amount)
      : filtered;
    const sum = ordered.reduce((acc, item) => acc + item.amount, 0);
    if (sum <= 0.004) {
      return { slices: [] as ComputedDonutSlice[], computedTotal: 0 };
    }

    let currentAngle = 0;
    const mapped: ComputedDonutSlice[] = ordered.map((item, idx) => {
      const pct = (item.amount / sum) * 100;
      const sweep = (item.amount / sum) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;
      const tooltip = formatTooltip
        ? formatTooltip(item, pct)
        : `${item.label}: ${formatAmount(item.amount)} (${pct.toFixed(1)}%)`;
      return {
        item,
        pct,
        startAngle,
        endAngle,
        color: colors[idx % colors.length],
        tooltip,
      };
    });

    return { slices: mapped, computedTotal: sum };
  }, [colors, formatAmount, formatTooltip, items, sortDescending]);

  const activeSlice = useMemo(
    () =>
      hoveredId ? (slices.find((s) => s.item.id === hoveredId) ?? null) : null,
    [hoveredId, slices],
  );

  const visibleSlices = useMemo(
    () => (isExpanded ? slices : slices.slice(0, defaultVisibleCount)),
    [defaultVisibleCount, isExpanded, slices],
  );

  const interactive = Boolean(onSelectItem);
  const isTwoCol = legendLayout === "two-column";

  return (
    <section
      className={`${SURFACE_CARD} ${cardPaddingClassName} flex flex-col`}
    >
      <div
        className={`mb-3 flex ${
          isTwoCol
            ? "flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
            : "items-start justify-between gap-2"
        }`}
      >
        <div className="min-w-0">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          {subtitle && (
            <p
              className={`text-[11px] text-slate-500 dark:text-slate-400 ${
                isTwoCol ? "mt-0.5" : ""
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>
        {headerRight}
      </div>

      {slices.length === 0 ? (
        <div
          className={`flex-1 flex items-center justify-center text-xs ${emptyClassName}`}
        >
          {emptyText}
        </div>
      ) : (
        <div
          className={
            isTwoCol
              ? "grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
              : "grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1"
          }
        >
          <div
            className={
              isTwoCol
                ? "md:col-span-5 lg:col-span-4 flex items-center justify-center"
                : "sm:col-span-5 flex items-center justify-center"
            }
          >
            <div className="relative w-44 h-44 sm:w-48 sm:h-48">
              <svg
                viewBox="0 0 200 200"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label={title}
              >
                {slices.map((slice) => (
                  <DonutSliceShape
                    key={slice.item.id}
                    slice={slice}
                    isHovered={hoveredId === slice.item.id}
                    isDimmed={hoveredId !== null && hoveredId !== slice.item.id}
                    interactive={interactive}
                    onHover={setHoveredId}
                    onSelect={onSelectItem}
                  />
                ))}
              </svg>

              <DonutCenterOverlay
                activeSlice={activeSlice}
                isTwoCol={isTwoCol}
                centerTotalLabel={centerTotalLabel}
                centerTotalFormatted={centerTotalFormatted}
                centerDefaultDetail={centerDefaultDetail}
                computedTotal={computedTotal}
                formatAmount={formatAmount}
                formatActiveCenterDetail={formatActiveCenterDetail}
              />
            </div>
          </div>

          <DonutLegendPanel
            slices={slices}
            visibleSlices={visibleSlices}
            hoveredId={hoveredId}
            isTwoCol={isTwoCol}
            interactive={interactive}
            defaultVisibleCount={defaultVisibleCount}
            isExpanded={isExpanded}
            formatAmount={formatAmount}
            expandText={expandText}
            onHover={setHoveredId}
            onToggleExpanded={() => setIsExpanded((prev) => !prev)}
            onSelectItem={onSelectItem}
          />
        </div>
      )}
    </section>
  );
}
