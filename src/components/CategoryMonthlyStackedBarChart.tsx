import { useMemo, useState } from "react";
import type { MatrixRow } from "../utils/cashflowMatrix";
import { formatCompactAxis, niceCeiling } from "../utils/chartHelpers";
import type { MonthSlot } from "../utils/dateRange";
import {
  FULL_MONTH_NAMES,
  formatCurrency,
  MONTH_NAMES,
} from "../utils/defaults";

interface CategoryMonthlyStackedBarChartProps {
  year: number;
  periodLabel?: string;
  monthSlots?: MonthSlot[];
  incomeRows: MatrixRow[];
  expenseRows: MatrixRow[];
  currency: string;
  selectedMonths?: Set<number>;
  onSelectCategory?: (row: MatrixRow, monthIdx: number | null) => void;
  incomeHeading?: string;
  expenseHeading?: string;
  emptyText?: string;
  legendLimit?: number;
}

// Cool color palette for Income (sky, teal, blue, cyan, indigo, emerald)
const INCOME_PALETTE = [
  "#0284c7", // sky-600
  "#0d9488", // teal-600
  "#2563eb", // blue-600
  "#0891b2", // cyan-600
  "#4f46e5", // indigo-600
  "#059669", // emerald-600
  "#38bdf8", // sky-400
  "#14b8a6", // teal-500
  "#6366f1", // indigo-500
  "#3b82f6", // blue-500
  "#7c3aed", // violet-600
];

// Warm color palette for Expenses (rose, orange, amber, red, pink, crimson, gold)
const EXPENSE_PALETTE = [
  "#e11d48", // rose-600
  "#ea580c", // orange-600
  "#d97706", // amber-600
  "#dc2626", // red-600
  "#db2777", // pink-600
  "#f59e0b", // amber-500
  "#f97316", // orange-500
  "#b91c1c", // red-700
  "#c2410c", // orange-700
  "#be123c", // rose-700
  "#fb7185", // rose-400
  "#ca8a04", // yellow-600
];

const Y_TICKS = [1, 0];

interface SingleCategoryChartCardProps {
  periodLabel: string;
  slots: MonthSlot[];
  parent: MatrixRow;
  childRows: MatrixRow[];
  currency: string;
  palette: "income" | "expense";
  selectedMonths?: Set<number>;
  onSelectCategory?: (row: MatrixRow, monthIdx: number | null) => void;
  legendLimit?: number;
}

interface MonthBarColumnProps {
  slot: MonthSlot;
  mIdx: number;
  monthTotal: number;
  maxScale: number;
  stackRows: MatrixRow[];
  colors: string[];
  parent: MatrixRow;
  hoveredMonth: number | null;
  hoveredSubRowId: string | null;
  isSelectedMonth: boolean;
  formattedTotal: string;
  onHoverMonth: (mIdx: number | null) => void;
  onSelectCategory?: (row: MatrixRow, monthIdx: number | null) => void;
}

function MonthBarColumn({
  slot,
  mIdx,
  monthTotal,
  maxScale,
  stackRows,
  colors,
  parent,
  hoveredMonth,
  hoveredSubRowId,
  isSelectedMonth,
  formattedTotal,
  onHoverMonth,
  onSelectCategory,
}: MonthBarColumnProps) {
  const monthPct =
    maxScale > 0 && monthTotal > 0.004
      ? Math.max(3, Math.min(100, (monthTotal / maxScale) * 100))
      : 0;
  const isHovered = hoveredMonth === mIdx;
  const hasActivity = monthTotal > 0.004;

  return (
    <button
      type="button"
      disabled={!hasActivity}
      onMouseEnter={() => onHoverMonth(mIdx)}
      onMouseLeave={() => onHoverMonth(null)}
      onClick={() => hasActivity && onSelectCategory?.(parent, mIdx)}
      title={`${slot.fullLabel} · ${parent.name} — Total: ${formattedTotal}`}
      className={`flex-1 h-full flex flex-col items-center justify-end min-w-0 relative group ${
        hasActivity ? "cursor-pointer" : "cursor-default"
      }`}
    >
      {isHovered && (
        <div className="pointer-events-none absolute inset-x-[-2px] inset-y-0 rounded-t-md bg-slate-100/80 dark:bg-slate-800/50 -z-10" />
      )}

      <div
        style={{ height: `${monthPct}%` }}
        className={`w-full max-w-[16px] flex flex-col-reverse rounded-t-xs overflow-hidden transition-all duration-150 ${
          isHovered ? "brightness-110" : ""
        } ${isSelectedMonth ? "ring-1 ring-blue-500" : ""}`}
      >
        {stackRows.map((sr, subIdx) => {
          const val = Math.max(0, sr.months[mIdx] ?? 0);
          if (val <= 0.004 || monthTotal <= 0) return null;
          const subHeightPct = (val / monthTotal) * 100;
          const isSubHovered = hoveredSubRowId === sr.id;
          return (
            <div
              key={sr.id}
              style={{
                height: `${subHeightPct}%`,
                backgroundColor: colors[subIdx % colors.length],
              }}
              className={`w-full transition-opacity ${isSubHovered ? "brightness-125 ring-1 ring-white" : ""}`}
            />
          );
        })}
      </div>

      <span
        className={`h-5 flex items-center text-[9px] sm:text-[10px] font-medium shrink-0 leading-none translate-y-5 absolute bottom-0 whitespace-nowrap ${
          isHovered || isSelectedMonth
            ? "text-blue-600 dark:text-blue-400 font-semibold"
            : "text-slate-500 dark:text-slate-400"
        }`}
      >
        <span className="sm:hidden md:inline xl:hidden">
          {slot.compactLabel}
        </span>
        <span className="hidden sm:inline md:hidden xl:inline">
          {MONTH_NAMES[slot.monthIdx]}
        </span>
      </span>
    </button>
  );
}

interface SubcategoryLegendPanelProps {
  visibleLegendRows: MatrixRow[];
  totalStackRowsCount: number;
  parentYearTotal: number;
  colors: string[];
  hoveredSubRowId: string | null;
  hasLegendOverflow: boolean;
  showAllLegend: boolean;
  legendLimit?: number;
  fmt: (val: number) => string;
  onHoverSubRow: (id: string | null) => void;
  onSelectCategory?: (row: MatrixRow, monthIdx: number | null) => void;
  onToggleShowAll: () => void;
}

function SubcategoryLegendPanel({
  visibleLegendRows,
  totalStackRowsCount,
  parentYearTotal,
  colors,
  hoveredSubRowId,
  hasLegendOverflow,
  showAllLegend,
  legendLimit,
  fmt,
  onHoverSubRow,
  onSelectCategory,
  onToggleShowAll,
}: SubcategoryLegendPanelProps) {
  return (
    <div
      className={`sm:col-span-5 flex flex-col justify-center bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 rounded-lg p-1.5 space-y-0.5 ${
        showAllLegend && hasLegendOverflow
          ? ""
          : "max-h-[168px] overflow-y-auto thin-scrollbar"
      }`}
    >
      {visibleLegendRows.map((sr, subIdx) => {
        const color = colors[subIdx % colors.length];
        const isHovered = hoveredSubRowId === sr.id;
        const pct =
          parentYearTotal > 0 ? (sr.yearTotal / parentYearTotal) * 100 : 0;

        return (
          <button
            key={sr.id}
            type="button"
            onMouseEnter={() => onHoverSubRow(sr.id)}
            onMouseLeave={() => onHoverSubRow(null)}
            onClick={() => onSelectCategory?.(sr, null)}
            title={`${sr.name}: ${fmt(sr.yearTotal)} (${pct.toFixed(0)}%)`}
            className={`w-full flex items-center justify-between gap-1.5 text-[11px] px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
              isHovered
                ? "bg-slate-200/80 dark:bg-slate-800 font-semibold"
                : "hover:bg-slate-100 dark:hover:bg-slate-800/60"
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="text-slate-700 dark:text-slate-300 truncate">
                {sr.name}
              </span>
            </span>
            <span className="font-mono tabular-nums shrink-0 text-slate-900 dark:text-slate-100 font-medium">
              {fmt(sr.yearTotal)}{" "}
              <span className="text-slate-400 dark:text-slate-500 text-[10px] font-normal">
                ({pct.toFixed(0)}%)
              </span>
            </span>
          </button>
        );
      })}
      {hasLegendOverflow && (
        <button
          type="button"
          onClick={onToggleShowAll}
          className="w-full text-left text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline px-1.5 pt-1 pb-0.5 cursor-pointer"
        >
          {showAllLegend
            ? `Show top ${legendLimit}`
            : `Show all (${totalStackRowsCount})`}
        </button>
      )}
    </div>
  );
}

function SingleCategoryChartCard({
  periodLabel,
  slots,
  parent,
  childRows,
  currency,
  palette,
  selectedMonths,
  onSelectCategory,
  legendLimit,
}: SingleCategoryChartCardProps) {
  const colors = palette === "income" ? INCOME_PALETTE : EXPENSE_PALETTE;
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [hoveredSubRowId, setHoveredSubRowId] = useState<string | null>(null);
  const [showAllLegend, setShowAllLegend] = useState(false);

  const stackRows = childRows.length > 0 ? childRows : [parent];
  const hasLegendOverflow =
    legendLimit !== undefined &&
    legendLimit > 0 &&
    stackRows.length > legendLimit;
  const visibleLegendRows =
    hasLegendOverflow && !showAllLegend
      ? stackRows.slice(0, legendLimit)
      : stackRows;

  const monthlyTotals = useMemo(() => {
    const totals = new Array(slots.length).fill(0);
    for (let m = 0; m < slots.length; m += 1) {
      let sum = 0;
      for (const sr of stackRows) {
        sum += Math.max(0, sr.months[m] ?? 0);
      }
      totals[m] = sum;
    }
    return totals;
  }, [stackRows, slots.length]);

  const maxScale = useMemo(() => {
    const rawMax = Math.max(...monthlyTotals, 0);
    return niceCeiling(rawMax);
  }, [monthlyTotals]);

  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  const inspectMonth = hoveredMonth;
  const inspectMonthTotal =
    inspectMonth !== null ? (monthlyTotals[inspectMonth] ?? 0) : 0;

  const hoveredSubRow = hoveredSubRowId
    ? (stackRows.find((sr) => sr.id === hoveredSubRowId) ?? null)
    : null;
  const inspectSubVal =
    hoveredSubRow && inspectMonth !== null
      ? Math.max(0, hoveredSubRow.months[inspectMonth] ?? 0)
      : 0;
  const inspectSubPct =
    inspectMonthTotal > 0 ? (inspectSubVal / inspectMonthTotal) * 100 : 0;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 flex flex-col">
      {/* Header with Category Name and Total / Hovered Month Summary */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={() => onSelectCategory?.(parent, null)}
          className="min-w-0 text-left group cursor-pointer"
        >
          <span className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate block">
            {parent.name}
          </span>
        </button>

        <div className="text-[11px] font-mono tabular-nums text-right shrink-0">
          {inspectMonth !== null ? (
            <span className="inline-flex flex-wrap items-center justify-end gap-x-1.5">
              <span className="font-sans font-semibold text-slate-700 dark:text-slate-300">
                {slots[inspectMonth]?.fullLabel}:
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {fmt(inspectMonthTotal)}
              </span>
              {hoveredSubRow && (
                <span className="text-blue-600 dark:text-blue-400 font-semibold">
                  ({hoveredSubRow.name} {fmt(inspectSubVal)} ·{" "}
                  {inspectSubPct.toFixed(0)}%)
                </span>
              )}
            </span>
          ) : (
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Total: {fmt(parent.yearTotal)}
            </span>
          )}
        </div>
      </div>

      {/* Side-by-side Bar Chart + Legend */}
      {parent.yearTotal <= 0.004 ? (
        <div className="h-16 flex items-center justify-center text-xs text-slate-400">
          No activity in {periodLabel}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch flex-1">
          {/* Vertical Stacked Bar Chart (Jan–Dec) */}
          <div className="sm:col-span-7 flex gap-1.5 min-h-[108px] pt-0.5">
            {/* Y-Axis Labels */}
            <div className="w-8 sm:w-9 flex flex-col justify-between items-end pr-0.5 text-[9px] sm:text-[10px] tracking-tight sm:tracking-normal font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0 select-none pb-5">
              {Y_TICKS.map((ratio) => (
                <span key={ratio} className="leading-none whitespace-nowrap">
                  {formatCompactAxis(maxScale * ratio, currency)}
                </span>
              ))}
            </div>

            {/* Plot Area */}
            <div className="flex-1 min-w-0 relative min-h-[108px]">
              {/* Horizontal Gridlines */}
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
                {Y_TICKS.map((ratio) => (
                  <div
                    key={ratio}
                    className={`w-full border-t ${
                      ratio === 0
                        ? "border-slate-300 dark:border-slate-700"
                        : "border-dashed border-slate-200/80 dark:border-slate-800"
                    }`}
                  />
                ))}
              </div>

              {/* Month Groups */}
              <div className="absolute inset-x-0 top-0 bottom-5 z-10 flex items-end gap-0.5 sm:gap-1">
                {slots.map((slot, mIdx) => (
                  <MonthBarColumn
                    key={slot.ym}
                    slot={slot}
                    mIdx={mIdx}
                    monthTotal={monthlyTotals[mIdx]}
                    maxScale={maxScale}
                    stackRows={stackRows}
                    colors={colors}
                    parent={parent}
                    hoveredMonth={hoveredMonth}
                    hoveredSubRowId={hoveredSubRowId}
                    isSelectedMonth={Boolean(selectedMonths?.has(mIdx))}
                    formattedTotal={fmt(monthlyTotals[mIdx])}
                    onHoverMonth={setHoveredMonth}
                    onSelectCategory={onSelectCategory}
                  />
                ))}
              </div>
            </div>
          </div>

          <SubcategoryLegendPanel
            visibleLegendRows={visibleLegendRows}
            totalStackRowsCount={stackRows.length}
            parentYearTotal={parent.yearTotal}
            colors={colors}
            hoveredSubRowId={hoveredSubRowId}
            hasLegendOverflow={hasLegendOverflow}
            showAllLegend={showAllLegend}
            legendLimit={legendLimit}
            fmt={fmt}
            onHoverSubRow={setHoveredSubRowId}
            onSelectCategory={onSelectCategory}
            onToggleShowAll={() => setShowAllLegend((prev) => !prev)}
          />
        </div>
      )}
    </div>
  );
}

export function CategoryMonthlyStackedBarChart({
  year,
  periodLabel,
  monthSlots,
  incomeRows,
  expenseRows,
  currency,
  selectedMonths,
  onSelectCategory,
  incomeHeading,
  expenseHeading,
  emptyText,
  legendLimit,
}: CategoryMonthlyStackedBarChartProps) {
  const effectivePeriodLabel = periodLabel ?? String(year);
  const slots = useMemo<MonthSlot[]>(() => {
    if (monthSlots && monthSlots.length > 0) return monthSlots;
    return MONTH_NAMES.map((name, idx) => ({
      ym: `${year}-${String(idx + 1).padStart(2, "0")}`,
      year,
      monthIdx: idx,
      shortLabel: name,
      compactLabel: name[0],
      fullLabel: `${FULL_MONTH_NAMES[idx]} ${year}`,
    }));
  }, [monthSlots, year]);

  const parentCharts = useMemo(() => {
    const buildCharts = (
      rows: MatrixRow[],
    ): Array<{ parent: MatrixRow; children: MatrixRow[] }> => {
      const parentMap = new Map<
        string,
        { parent: MatrixRow; children: MatrixRow[] }
      >();
      const parents: MatrixRow[] = [];

      for (const r of rows) {
        if (!r.isChild && r.yearTotal > 0.004) {
          parents.push(r);
          parentMap.set(r.id, { parent: r, children: [] });
        }
      }

      for (const r of rows) {
        if (r.isChild && r.parentId && r.yearTotal > 0.004) {
          parentMap.get(r.parentId)?.children.push(r);
        }
      }

      parents.sort((a, b) => b.yearTotal - a.yearTotal);

      return parents.map((parent) => {
        const data = parentMap.get(parent.id);
        const children = [...(data?.children ?? [])].sort(
          (a, b) => b.yearTotal - a.yearTotal,
        );
        return { parent, children };
      });
    };

    return {
      income: buildCharts(incomeRows),
      expense: buildCharts(expenseRows),
    };
  }, [incomeRows, expenseRows]);

  if (parentCharts.income.length === 0 && parentCharts.expense.length === 0) {
    return (
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
        {emptyText ??
          `No category activity in ${effectivePeriodLabel} matching your current filters.`}
      </div>
    );
  }

  return (
    <section className="space-y-6">
      {parentCharts.income.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 px-0.5">
            {incomeHeading ??
              `Income Categories by Month (${effectivePeriodLabel})`}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {parentCharts.income.map(({ parent, children }) => (
              <SingleCategoryChartCard
                key={parent.id}
                periodLabel={effectivePeriodLabel}
                slots={slots}
                parent={parent}
                childRows={children}
                currency={currency}
                palette="income"
                selectedMonths={selectedMonths}
                onSelectCategory={onSelectCategory}
                legendLimit={legendLimit}
              />
            ))}
          </div>
        </div>
      )}

      {parentCharts.expense.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 px-0.5">
            {expenseHeading ??
              `Expense Categories by Month (${effectivePeriodLabel})`}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {parentCharts.expense.map(({ parent, children }) => (
              <SingleCategoryChartCard
                key={parent.id}
                periodLabel={effectivePeriodLabel}
                slots={slots}
                parent={parent}
                childRows={children}
                currency={currency}
                palette="expense"
                selectedMonths={selectedMonths}
                onSelectCategory={onSelectCategory}
                legendLimit={legendLimit}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
