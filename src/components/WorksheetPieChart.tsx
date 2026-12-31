import { ChevronDown, ChevronUp } from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { formatCurrency } from "../utils/defaults";

export interface WorksheetPieSlice {
  id: string;
  label: string;
  amount: number;
  subtitle?: string;
  badge?: string;
}

interface WorksheetPieChartProps {
  title: string;
  subtitle?: string;
  slices: WorksheetPieSlice[];
  currency: string;
  emptyText: string;
  palette: "income" | "expense";
  unitLabel?: string;
  centerTotalLabel?: string;
  headerRight?: React.ReactNode;
  onSelectSlice?: (slice: WorksheetPieSlice) => void;
}

const INCOME_COLORS = [
  "#059669", // emerald-600
  "#2563eb", // blue-600
  "#0284c7", // sky-600
  "#10b981", // emerald-500
  "#4f46e5", // indigo-600
  "#16a34a", // green-600
  "#0ea5e9", // sky-500
  "#6366f1", // indigo-500
  "#65a30d", // lime-600
  "#0d9488", // teal-600
  "#0891b2", // cyan-600
  "#64748b", // slate-500
];

const EXPENSE_COLORS = [
  "#2563eb", // blue-600
  "#e11d48", // rose-600
  "#d97706", // amber-600
  "#7c3aed", // violet-600
  "#0284c7", // sky-600
  "#ea580c", // orange-600
  "#db2777", // pink-600
  "#4f46e5", // indigo-600
  "#059669", // emerald-600
  "#65a30d", // lime-600
  "#9333ea", // purple-600
  "#0891b2", // cyan-600
  "#64748b", // slate-500
];

function describePieSlicePath(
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

interface ComputedPieSlice {
  item: WorksheetPieSlice;
  pct: number;
  startAngle: number;
  endAngle: number;
  color: string;
}

function WorksheetDonutSlice({
  slice,
  isHovered,
  isDimmed,
  interactive,
  unitLabel,
  fmt,
  onHover,
  onSelectSlice,
}: {
  slice: ComputedPieSlice;
  isHovered: boolean;
  isDimmed: boolean;
  interactive: boolean;
  unitLabel: string;
  fmt: (val: number) => string;
  onHover: (id: string | null) => void;
  onSelectSlice?: (slice: WorksheetPieSlice) => void;
}) {
  const isFullCircle = slice.endAngle - slice.startAngle >= 359.95;
  const labelText = `${slice.item.label}: ${fmt(slice.item.amount)}${unitLabel} (${slice.pct.toFixed(1)}%)`;
  const cursorClass = interactive ? "cursor-pointer" : "";
  const handleKeyDown = (e: React.KeyboardEvent<SVGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectSlice?.(slice.item);
    }
  };

  if (isFullCircle) {
    return (
      <g
        role="menuitem"
        tabIndex={0}
        aria-label={labelText}
        className={`${cursorClass} transition-opacity duration-150 focus:outline-none`}
        style={{ opacity: isDimmed ? 0.45 : 1 }}
        onMouseEnter={() => onHover(slice.item.id)}
        onMouseLeave={() => onHover(null)}
        onClick={() => onSelectSlice?.(slice.item)}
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
        <title>{labelText}</title>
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
      aria-label={labelText}
      className={`text-white dark:text-[#161D22] ${cursorClass} transition-all duration-150 focus:outline-none`}
      style={{ opacity: isDimmed ? 0.4 : 1 }}
      onMouseEnter={() => onHover(slice.item.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelectSlice?.(slice.item)}
      onKeyDown={handleKeyDown}
    >
      <title>{labelText}</title>
    </path>
  );
}

export function WorksheetPieChart({
  title,
  subtitle,
  slices,
  currency,
  emptyText,
  palette,
  unitLabel = "/yr",
  centerTotalLabel = "Total",
  headerRight,
  onSelectSlice,
}: WorksheetPieChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const { computedSlices, total } = useMemo(() => {
    const colors = palette === "income" ? INCOME_COLORS : EXPENSE_COLORS;
    const positiveSlices = slices
      .filter((s) => Number.isFinite(s.amount) && s.amount > 0.004)
      .sort((a, b) => b.amount - a.amount);

    const sum = positiveSlices.reduce((acc, item) => acc + item.amount, 0);
    if (sum <= 0.004) {
      return { computedSlices: [], total: 0 };
    }

    let currentAngle = 0;
    const mapped = positiveSlices.map((item, idx) => {
      const pct = (item.amount / sum) * 100;
      const sweep = (item.amount / sum) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;

      return {
        item,
        pct,
        startAngle,
        endAngle,
        color: colors[idx % colors.length],
      };
    });

    return { computedSlices: mapped, total: sum };
  }, [palette, slices]);

  const activeSlice = useMemo(
    () =>
      hoveredId
        ? (computedSlices.find((s) => s.item.id === hoveredId) ?? null)
        : null,
    [computedSlices, hoveredId],
  );

  const DEFAULT_VISIBLE = 10;
  const visibleSlices = useMemo(
    () =>
      isExpanded ? computedSlices : computedSlices.slice(0, DEFAULT_VISIBLE),
    [computedSlices, isExpanded],
  );

  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });
  const interactive = Boolean(onSelectSlice);

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col">
      <div className="mb-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          {headerRight}
          {computedSlices.length > 0 && (
            <span className="font-mono tabular-nums">
              {computedSlices.length} active item
              {computedSlices.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
      </div>

      {computedSlices.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 py-8 text-center">
          {emptyText}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* SVG Donut Chart */}
          <div className="md:col-span-5 lg:col-span-4 flex items-center justify-center">
            <div className="relative w-44 h-44 sm:w-48 sm:h-48">
              <svg
                viewBox="0 0 200 200"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label={title}
              >
                {computedSlices.map((slice) => (
                  <WorksheetDonutSlice
                    key={slice.item.id}
                    slice={slice}
                    isHovered={hoveredId === slice.item.id}
                    isDimmed={hoveredId !== null && hoveredId !== slice.item.id}
                    interactive={interactive}
                    unitLabel={unitLabel}
                    fmt={fmt}
                    onHover={setHoveredId}
                    onSelectSlice={onSelectSlice}
                  />
                ))}
              </svg>

              {/* Center Readout */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[96px]">
                  {activeSlice ? activeSlice.item.label : centerTotalLabel}
                </span>
                <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {activeSlice ? fmt(activeSlice.item.amount) : fmt(total)}
                </span>
                {activeSlice ? (
                  <span className="text-[10px] font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
                    {activeSlice.pct.toFixed(1)}%
                  </span>
                ) : (
                  <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {unitLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Compact Interactive Item Legend */}
          <div className="md:col-span-7 lg:col-span-8 flex flex-col justify-center space-y-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-0.5">
              {visibleSlices.map((slice) => {
                const isHovered = hoveredId === slice.item.id;
                const tooltipText = `${slice.item.label}${
                  slice.item.subtitle ? ` (${slice.item.subtitle})` : ""
                }: ${fmt(slice.item.amount)}${unitLabel} (${slice.pct.toFixed(1)}%)`;
                return (
                  <button
                    key={slice.item.id}
                    type="button"
                    title={tooltipText}
                    onMouseEnter={() => setHoveredId(slice.item.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectSlice?.(slice.item)}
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
                      {fmt(slice.item.amount)}
                    </span>
                    <span className="w-[34px] font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 shrink-0 text-right whitespace-nowrap">
                      {slice.pct.toFixed(0)}%
                    </span>
                  </button>
                );
              })}
            </div>

            {computedSlices.length > DEFAULT_VISIBLE && (
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="self-start inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 px-2 py-0.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <span>
                  {isExpanded
                    ? `Show top ${DEFAULT_VISIBLE} only`
                    : `Show all ${computedSlices.length} items`}
                </span>
                {isExpanded ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
