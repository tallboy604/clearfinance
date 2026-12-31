import { useMemo, useState } from "react";
import type { MatrixRow } from "../utils/cashflowMatrix";
import { formatCompactAxis } from "../utils/chartHelpers";
import type { MonthSlot } from "../utils/dateRange";
import {
  FULL_MONTH_NAMES,
  formatCurrency,
  MONTH_NAMES,
} from "../utils/defaults";

interface OverviewMonthlyStackedBarChartProps {
  year: number;
  periodLabel?: string;
  monthSlots?: MonthSlot[];
  incomeRows: MatrixRow[];
  expenseRows: MatrixRow[];
  currency: string;
  selectedMonths?: Set<number>;
  onSelectCategory?: (row: MatrixRow, monthIdx: number | null) => void;
}

// Cool color palette for Income (sky, teal, blue, cyan, indigo, emerald)
const INCOME_COLORS = [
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
const EXPENSE_COLORS = [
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

interface SegmentItem {
  row: MatrixRow;
  color: string;
  value: number;
  positiveValue: number;
}

interface StackedBarTrackProps {
  label: string;
  labelClassName: string;
  monthLabel: string;
  fullMonthName: string;
  flowLabel: string;
  monthIdx: number;
  sum: number;
  trackPct: number;
  segments: SegmentItem[];
  hoveredCatId: string | null;
  onHoverCat: (catId: string | null) => void;
  onSelectCategory?: (row: MatrixRow, monthIdx: number | null) => void;
  formatAmount: (val: number) => string;
}

function StackedBarTrack({
  label,
  labelClassName,
  monthLabel,
  fullMonthName,
  flowLabel,
  monthIdx,
  sum,
  trackPct,
  segments,
  hoveredCatId,
  onHoverCat,
  onSelectCategory,
  formatAmount,
}: StackedBarTrackProps) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`text-[10px] font-semibold w-6 shrink-0 text-right ${labelClassName}`}
      >
        {label}
      </span>
      <div className="relative flex-1 h-3.5 rounded-xs overflow-hidden flex items-center">
        <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-slate-200/70 dark:bg-slate-800" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-200/70 dark:bg-slate-800" />
        <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-slate-200/70 dark:bg-slate-800" />

        {sum > 0 && (
          <div
            style={{ width: `${Math.max(trackPct, 0.5)}%` }}
            className="relative h-full flex items-stretch overflow-hidden rounded-xs"
          >
            {segments.map((seg) => {
              const segPctOfBar = (seg.positiveValue / sum) * 100;
              const isActiveCat = hoveredCatId === seg.row.id;
              const isDimmedCat = hoveredCatId !== null && !isActiveCat;
              return (
                <button
                  key={seg.row.id}
                  type="button"
                  title={`${monthLabel} ${flowLabel} · ${seg.row.name}: ${formatAmount(seg.value)}`}
                  aria-label={`${fullMonthName} ${seg.row.name}: ${formatAmount(seg.value)}`}
                  style={{
                    width: `${segPctOfBar}%`,
                    backgroundColor: seg.color,
                    opacity: isDimmedCat ? 0.22 : 1,
                  }}
                  onMouseEnter={() => onHoverCat(seg.row.id)}
                  onMouseLeave={() => onHoverCat(null)}
                  onClick={() => onSelectCategory?.(seg.row, monthIdx)}
                  className={`h-full border-r border-white/75 dark:border-[#161D22]/80 last:border-r-0 transition-opacity duration-150 cursor-pointer ${
                    isActiveCat ? "brightness-110" : ""
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface StackedSeriesItem {
  row: MatrixRow;
  color: string;
}

function buildMonthSegments(
  series: StackedSeriesItem[],
  mIdx: number,
): { sum: number; segments: SegmentItem[] } {
  let sum = 0;
  const segments: SegmentItem[] = [];
  for (const item of series) {
    const val = item.row.months[mIdx] ?? 0;
    const pos = Math.max(0, val);
    if (pos > 0.004) {
      sum += pos;
      segments.push({
        row: item.row,
        color: item.color,
        value: val,
        positiveValue: pos,
      });
    }
  }
  return { sum, segments };
}

interface MonthDatum {
  mIdx: number;
  ym: string;
  label: string;
  fullLabel: string;
  incomeSum: number;
  expenseSum: number;
  netCashflow: number;
  incomeSegments: SegmentItem[];
  expenseSegments: SegmentItem[];
}

function OverviewChartReadout({
  inspectMonthInfo,
  hoveredSeries,
  hoveredMonthStats,
  effectivePeriodLabel,
  grandTotalIncome,
  grandTotalExpenses,
  fmt,
}: {
  inspectMonthInfo: MonthDatum | null;
  hoveredSeries: StackedSeriesItem | null;
  hoveredMonthStats: { val: number; pct: number } | null;
  effectivePeriodLabel: string;
  grandTotalIncome: number;
  grandTotalExpenses: number;
  fmt: (val: number, showPlus?: boolean) => string;
}) {
  if (inspectMonthInfo) {
    return (
      <>
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {inspectMonthInfo.fullLabel}:
        </span>
        <span className="font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400">
          In: {fmt(inspectMonthInfo.incomeSum)}
        </span>
        <span className="font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400">
          Out: {fmt(inspectMonthInfo.expenseSum)}
        </span>
        <span
          className={`font-mono tabular-nums font-semibold ${
            inspectMonthInfo.netCashflow >= 0
              ? "text-blue-600 dark:text-blue-400"
              : "text-red-600 dark:text-red-400"
          }`}
        >
          Net: {fmt(inspectMonthInfo.netCashflow, true)}
        </span>

        {hoveredSeries && hoveredMonthStats && (
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums pl-1 border-l border-slate-200 dark:border-slate-700">
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: hoveredSeries.color }}
            />
            <span className="font-sans font-medium text-slate-700 dark:text-slate-200">
              {hoveredSeries.row.name}:
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {fmt(hoveredMonthStats.val)}
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              ({hoveredMonthStats.pct.toFixed(0)}%)
            </span>
          </span>
        )}
      </>
    );
  }

  if (hoveredSeries) {
    const isIncome = hoveredSeries.row.flow === "income";
    const denom = isIncome ? grandTotalIncome : grandTotalExpenses;
    return (
      <>
        <span
          className="w-2.5 h-2.5 rounded-xs shrink-0"
          style={{ backgroundColor: hoveredSeries.color }}
        />
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          {hoveredSeries.row.name}
        </span>
        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {fmt(hoveredSeries.row.yearTotal)} in {effectivePeriodLabel}
        </span>
        {denom > 0 && (
          <span
            className={`font-mono tabular-nums font-semibold ${
              isIncome
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            ({((hoveredSeries.row.yearTotal / denom) * 100).toFixed(1)}% of{" "}
            {isIncome ? "income" : "expenses"})
          </span>
        )}
      </>
    );
  }

  return (
    <span className="text-slate-400 dark:text-slate-500">
      Hover over any month or category segment to inspect detailed numbers
    </span>
  );
}

export function OverviewMonthlyStackedBarChart({
  year,
  periodLabel,
  monthSlots,
  incomeRows,
  expenseRows,
  currency,
  selectedMonths,
  onSelectCategory,
}: OverviewMonthlyStackedBarChartProps) {
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);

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

  const activeIncomeSeries = useMemo(() => {
    return incomeRows
      .filter(
        (r) =>
          !r.isChild &&
          (Math.abs(r.yearTotal) > 0.004 ||
            r.months.some((v) => Math.abs(v) > 0.004)),
      )
      .sort((a, b) => b.yearTotal - a.yearTotal)
      .map((row, idx) => ({
        row,
        color: INCOME_COLORS[idx % INCOME_COLORS.length],
      }));
  }, [incomeRows]);

  const activeExpenseSeries = useMemo(() => {
    return expenseRows
      .filter(
        (r) =>
          !r.isChild &&
          (Math.abs(r.yearTotal) > 0.004 ||
            r.months.some((v) => Math.abs(v) > 0.004)),
      )
      .sort((a, b) => b.yearTotal - a.yearTotal)
      .map((row, idx) => ({
        row,
        color: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
      }));
  }, [expenseRows]);

  const { monthData, maxScaleValue, grandTotalIncome, grandTotalExpenses } =
    useMemo(() => {
      let maxSingleBar = 100;

      const rows = slots.map((slot, mIdx) => {
        const incomeBuilt = buildMonthSegments(activeIncomeSeries, mIdx);
        const expenseBuilt = buildMonthSegments(activeExpenseSeries, mIdx);

        maxSingleBar = Math.max(
          maxSingleBar,
          incomeBuilt.sum,
          expenseBuilt.sum,
        );

        return {
          mIdx,
          ym: slot.ym,
          label: slot.shortLabel,
          fullLabel: slot.fullLabel,
          incomeSum: incomeBuilt.sum,
          expenseSum: expenseBuilt.sum,
          netCashflow: incomeBuilt.sum - expenseBuilt.sum,
          incomeSegments: incomeBuilt.segments,
          expenseSegments: expenseBuilt.segments,
        };
      });

      const totalInc = rows.reduce((s, r) => s + r.incomeSum, 0);
      const totalExp = rows.reduce((s, r) => s + r.expenseSum, 0);

      return {
        monthData: rows,
        maxScaleValue: maxSingleBar,
        grandTotalIncome: totalInc,
        grandTotalExpenses: totalExp,
      };
    }, [slots, activeIncomeSeries, activeExpenseSeries]);

  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  const hasMonthFilter = Boolean(
    selectedMonths &&
      selectedMonths.size > 0 &&
      selectedMonths.size < slots.length,
  );
  const fallbackSelectedMonth =
    selectedMonths && selectedMonths.size === 1
      ? Array.from(selectedMonths)[0]
      : null;
  const inspectMonth = hoveredMonth ?? fallbackSelectedMonth;

  const hoveredSeries = hoveredCatId
    ? (activeIncomeSeries.find((s) => s.row.id === hoveredCatId) ??
      activeExpenseSeries.find((s) => s.row.id === hoveredCatId) ??
      null)
    : null;

  const inspectMonthInfo =
    inspectMonth !== null ? monthData[inspectMonth] : null;

  const hoveredMonthStats = useMemo(() => {
    if (!inspectMonthInfo || !hoveredSeries) return null;
    const val = hoveredSeries.row.months[inspectMonthInfo.mIdx] ?? 0;
    const denom =
      hoveredSeries.row.flow === "income"
        ? inspectMonthInfo.incomeSum
        : inspectMonthInfo.expenseSum;
    const pct = denom > 0 ? (Math.max(0, val) / denom) * 100 : 0;
    return { val, pct };
  }, [inspectMonthInfo, hoveredSeries]);

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
      {/* Header */}
      <div>
        <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
          Income and Expenses by Month ({effectivePeriodLabel})
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Paired horizontal stacked bars for each month · Top-level categories ·
          Click any segment to inspect
        </p>
      </div>

      {activeIncomeSeries.length === 0 && activeExpenseSeries.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          No income or expense category data in {effectivePeriodLabel} matching
          your current filters.
        </div>
      ) : (
        <>
          {/* Hover / Active Month Readout Strip */}
          <div className="min-h-[28px] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 rounded-lg px-2.5 py-1">
            <OverviewChartReadout
              inspectMonthInfo={inspectMonthInfo}
              hoveredSeries={hoveredSeries}
              hoveredMonthStats={hoveredMonthStats}
              effectivePeriodLabel={effectivePeriodLabel}
              grandTotalIncome={grandTotalIncome}
              grandTotalExpenses={grandTotalExpenses}
              fmt={fmt}
            />
          </div>

          {/* Paired Horizontal Stacked Bars (12 Months) */}
          <div className="space-y-2">
            {/* Axis Scale Header */}
            <div className="flex items-center gap-2.5 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 pb-0.5 border-b border-slate-100 dark:border-slate-800/80">
              <span className="w-14 sm:w-16 shrink-0" />
              <div className="flex-1 flex items-center justify-between px-1">
                <span>{formatCompactAxis(0, currency)}</span>
                <span>{formatCompactAxis(maxScaleValue * 0.25, currency)}</span>
                <span>{formatCompactAxis(maxScaleValue * 0.5, currency)}</span>
                <span>{formatCompactAxis(maxScaleValue * 0.75, currency)}</span>
                <span>{formatCompactAxis(maxScaleValue, currency)}</span>
              </div>
              <span className="w-24 sm:w-32 text-right shrink-0">Totals</span>
            </div>

            {monthData.map((m) => {
              const isSelected = Boolean(selectedMonths?.has(m.mIdx));
              const isHovered = hoveredMonth === m.mIdx;
              const isDimmedMonth = hasMonthFilter && !isSelected && !isHovered;

              const incTrackPct =
                maxScaleValue > 0
                  ? Math.min(100, (m.incomeSum / maxScaleValue) * 100)
                  : 0;
              const expTrackPct =
                maxScaleValue > 0
                  ? Math.min(100, (m.expenseSum / maxScaleValue) * 100)
                  : 0;

              return (
                <fieldset
                  key={m.ym}
                  aria-label={m.fullLabel}
                  onMouseEnter={() => setHoveredMonth(m.mIdx)}
                  onMouseLeave={() => {
                    setHoveredMonth(null);
                    setHoveredCatId(null);
                  }}
                  className={`border-0 p-0 m-0 flex items-center gap-2.5 px-2 py-1.5 rounded-xl transition-colors ${
                    isHovered ? "bg-slate-50 dark:bg-slate-800/40" : ""
                  } ${isDimmedMonth ? "opacity-35" : ""}`}
                >
                  {/* Month Label */}
                  <div className="w-16 sm:w-20 shrink-0 flex flex-col">
                    <span
                      className={`text-xs whitespace-nowrap ${
                        isHovered
                          ? "font-bold text-blue-600 dark:text-blue-400"
                          : "font-semibold text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {m.label}
                    </span>
                    <span
                      className={`font-mono text-[10px] tabular-nums font-semibold ${
                        m.netCashflow >= 0
                          ? "text-blue-600 dark:text-blue-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {fmt(m.netCashflow, true)}
                    </span>
                  </div>

                  {/* Dual Bar Tracks: Stacked Income and Stacked Expenses */}
                  <div className="flex-1 space-y-1">
                    <StackedBarTrack
                      label="In"
                      labelClassName="text-sky-700 dark:text-sky-400"
                      monthLabel={m.label}
                      fullMonthName={m.fullLabel}
                      flowLabel="Income"
                      monthIdx={m.mIdx}
                      sum={m.incomeSum}
                      trackPct={incTrackPct}
                      segments={m.incomeSegments}
                      hoveredCatId={hoveredCatId}
                      onHoverCat={setHoveredCatId}
                      onSelectCategory={onSelectCategory}
                      formatAmount={fmt}
                    />
                    <StackedBarTrack
                      label="Out"
                      labelClassName="text-rose-700 dark:text-rose-400"
                      monthLabel={m.label}
                      fullMonthName={m.fullLabel}
                      flowLabel="Expense"
                      monthIdx={m.mIdx}
                      sum={m.expenseSum}
                      trackPct={expTrackPct}
                      segments={m.expenseSegments}
                      hoveredCatId={hoveredCatId}
                      onHoverCat={setHoveredCatId}
                      onSelectCategory={onSelectCategory}
                      formatAmount={fmt}
                    />
                  </div>

                  {/* Amounts Column */}
                  <div className="w-24 sm:w-32 text-right shrink-0 space-y-0.5">
                    <p className="font-mono tabular-nums text-xs font-semibold text-sky-700 dark:text-sky-400 truncate">
                      +{fmt(m.incomeSum)}
                    </p>
                    <p className="font-mono tabular-nums text-xs font-semibold text-rose-700 dark:text-rose-400 truncate">
                      -{fmt(m.expenseSum)}
                    </p>
                  </div>
                </fieldset>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
