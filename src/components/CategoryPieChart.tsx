import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import type { MatrixRow } from "../utils/cashflowMatrix";
import { formatCurrency } from "../utils/defaults";

interface CategoryPieChartProps {
  title: string;
  subtitle: string;
  rows: MatrixRow[];
  total: number;
  currency: string;
  emptyText: string;
  palette: "income" | "expense";
  onSelectCategory: (row: MatrixRow) => void;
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

interface PieSliceData {
  row: MatrixRow;
  pct: number;
  startAngle: number;
  endAngle: number;
  color: string;
}

interface PieSliceShapeProps {
  slice: PieSliceData;
  hoveredId: string | null;
  formattedTotal: string;
  onHover: (id: string | null) => void;
  onSelect: (row: MatrixRow) => void;
}

function PieSliceShape({
  slice,
  hoveredId,
  formattedTotal,
  onHover,
  onSelect,
}: PieSliceShapeProps) {
  const isHovered = hoveredId === slice.row.id;
  const isDimmed = hoveredId !== null && !isHovered;
  const isFullCircle = slice.endAngle - slice.startAngle >= 359.95;
  const label = `${slice.row.name}: ${formattedTotal} (${slice.pct.toFixed(1)}%)`;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(slice.row);
    }
  };

  if (isFullCircle) {
    return (
      <g
        role="menuitem"
        tabIndex={0}
        aria-label={label}
        className="cursor-pointer transition-opacity duration-150 focus:outline-none"
        style={{ opacity: isDimmed ? 0.45 : 1 }}
        onMouseEnter={() => onHover(slice.row.id)}
        onMouseLeave={() => onHover(null)}
        onClick={() => onSelect(slice.row)}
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
      aria-label={label}
      className="text-white dark:text-[#161D22] cursor-pointer transition-all duration-150 focus:outline-none"
      style={{ opacity: isDimmed ? 0.4 : 1 }}
      onMouseEnter={() => onHover(slice.row.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelect(slice.row)}
      onKeyDown={handleKeyDown}
    >
      <title>{label}</title>
    </path>
  );
}

export function CategoryPieChart({
  title,
  subtitle,
  rows,
  total,
  currency,
  emptyText,
  palette,
  onSelectCategory,
}: CategoryPieChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const slices = useMemo<PieSliceData[]>(() => {
    const colors = palette === "income" ? INCOME_COLORS : EXPENSE_COLORS;
    const positiveRows = rows.filter((r) => r.yearTotal > 0.004);
    const sum = positiveRows.reduce((s, r) => s + r.yearTotal, 0);
    if (sum <= 0.004) return [];

    let currentAngle = 0;
    return positiveRows.map((row, idx) => {
      const pct = (row.yearTotal / sum) * 100;
      const sweep = (row.yearTotal / sum) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;

      return {
        row,
        pct,
        startAngle,
        endAngle,
        color: colors[idx % colors.length],
      };
    });
  }, [rows, palette]);

  const activeSlice = useMemo(
    () =>
      hoveredId ? (slices.find((s) => s.row.id === hoveredId) ?? null) : null,
    [slices, hoveredId],
  );

  const visibleSlices = useMemo(
    () => (isExpanded ? slices : slices.slice(0, 5)),
    [slices, isExpanded],
  );

  const totalTxCount = useMemo(
    () => slices.reduce((sum, s) => sum + s.row.txCount, 0),
    [slices],
  );

  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>
        {slices.length > 0 && (
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
            {totalTxCount.toLocaleString()} transaction
            {totalTxCount === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {slices.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-10">
          {emptyText}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1">
          {/* SVG Donut / Pie Chart */}
          <div className="sm:col-span-5 flex items-center justify-center">
            <div className="relative w-44 h-44 sm:w-48 sm:h-48">
              <svg
                viewBox="0 0 200 200"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label={title}
              >
                {slices.map((slice) => (
                  <PieSliceShape
                    key={slice.row.id}
                    slice={slice}
                    hoveredId={hoveredId}
                    formattedTotal={fmt(slice.row.yearTotal)}
                    onHover={setHoveredId}
                    onSelect={onSelectCategory}
                  />
                ))}
              </svg>

              {/* Center Readout */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[92px]">
                  {activeSlice ? activeSlice.row.name : "Total"}
                </span>
                <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {activeSlice ? fmt(activeSlice.row.yearTotal) : fmt(total)}
                </span>
                {activeSlice ? (
                  <span className="text-[10px] font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
                    {activeSlice.pct.toFixed(1)}% ·{" "}
                    {activeSlice.row.txCount.toLocaleString()} tx
                  </span>
                ) : (
                  <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {totalTxCount.toLocaleString()} tx
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Category Legend */}
          <div className="sm:col-span-7 flex flex-col justify-center space-y-1">
            {visibleSlices.map((slice) => {
              const isHovered = hoveredId === slice.row.id;
              return (
                <button
                  key={slice.row.id}
                  type="button"
                  onMouseEnter={() => setHoveredId(slice.row.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectCategory(slice.row)}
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
                      {slice.row.name}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                    {fmt(slice.row.yearTotal)}{" "}
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      ({slice.pct.toFixed(0)}%)
                    </span>
                  </span>
                </button>
              );
            })}

            {slices.length > 5 && (
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="self-start inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 px-2 py-1 -ml-0.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <span>
                  {isExpanded
                    ? "Show top 5 only"
                    : `Show all ${slices.length} categories`}
                </span>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
