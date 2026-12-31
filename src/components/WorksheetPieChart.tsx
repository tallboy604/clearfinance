import type React from "react";
import { useCallback, useMemo } from "react";
import { formatCurrency } from "../utils/defaults";
import { DonutPieChart, type DonutPieItem } from "./DonutPieChart";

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
  const positiveSlices = useMemo(
    () =>
      slices
        .filter((s) => Number.isFinite(s.amount) && s.amount > 0.004)
        .sort((a, b) => b.amount - a.amount),
    [slices],
  );
  const sliceById = useMemo(
    () => new Map(positiveSlices.map((slice) => [slice.id, slice])),
    [positiveSlices],
  );

  const items = useMemo<DonutPieItem[]>(
    () =>
      positiveSlices.map((slice) => ({
        id: slice.id,
        label: slice.label,
        amount: slice.amount,
        subtitle: slice.subtitle,
        badge: slice.badge,
      })),
    [positiveSlices],
  );

  const fmt = useCallback(
    (val: number) => formatCurrency(val, currency, { wholeDollars: true }),
    [currency],
  );

  const formatTooltip = useCallback(
    (item: DonutPieItem, pct: number) =>
      `${item.label}${item.subtitle ? ` (${item.subtitle})` : ""}: ${fmt(item.amount)}${unitLabel} (${pct.toFixed(1)}%)`,
    [fmt, unitLabel],
  );

  return (
    <DonutPieChart
      title={title}
      subtitle={subtitle}
      items={items}
      colors={palette === "income" ? INCOME_COLORS : EXPENSE_COLORS}
      emptyText={emptyText}
      headerRight={
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          {headerRight}
          {positiveSlices.length > 0 && (
            <span className="font-mono tabular-nums">
              {positiveSlices.length} active item
              {positiveSlices.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
      }
      centerTotalLabel={centerTotalLabel}
      centerDefaultDetail={unitLabel}
      formatAmount={fmt}
      formatTooltip={formatTooltip}
      defaultVisibleCount={10}
      legendLayout="two-column"
      cardPaddingClassName="p-4 sm:p-5"
      emptyClassName="py-8 text-center text-slate-400 dark:text-slate-500"
      expandText={(isExpanded, count) =>
        isExpanded ? "Show top 10 only" : `Show all ${count} items`
      }
      onSelectItem={
        onSelectSlice
          ? (item) => {
              const target = sliceById.get(item.id);
              if (target) onSelectSlice(target);
            }
          : undefined
      }
    />
  );
}
