import { useCallback, useMemo } from "react";
import type { MatrixRow } from "../utils/cashflowMatrix";
import { formatCurrency } from "../utils/defaults";
import { DonutPieChart, type DonutPieItem } from "./DonutPieChart";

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
  const positiveRows = useMemo(
    () => rows.filter((r) => r.yearTotal > 0.004),
    [rows],
  );
  const rowById = useMemo(
    () => new Map(positiveRows.map((row) => [row.id, row])),
    [positiveRows],
  );

  const items = useMemo<DonutPieItem[]>(
    () =>
      positiveRows.map((row) => ({
        id: row.id,
        label: row.name,
        amount: row.yearTotal,
        txCount: row.txCount,
      })),
    [positiveRows],
  );

  const totalTxCount = useMemo(
    () => positiveRows.reduce((sum, row) => sum + row.txCount, 0),
    [positiveRows],
  );

  const fmt = useCallback(
    (val: number) => formatCurrency(val, currency, { wholeDollars: true }),
    [currency],
  );

  const formatActiveCenterDetail = useCallback(
    (item: DonutPieItem, pct: number) =>
      `${pct.toFixed(1)}% · ${(item.txCount ?? 0).toLocaleString()} tx`,
    [],
  );

  return (
    <DonutPieChart
      title={title}
      subtitle={subtitle}
      items={items}
      colors={palette === "income" ? INCOME_COLORS : EXPENSE_COLORS}
      emptyText={emptyText}
      headerRight={
        positiveRows.length > 0 ? (
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
            {totalTxCount.toLocaleString()} transaction
            {totalTxCount === 1 ? "" : "s"}
          </span>
        ) : undefined
      }
      centerTotalFormatted={fmt(total)}
      centerDefaultDetail={`${totalTxCount.toLocaleString()} tx`}
      formatAmount={fmt}
      formatActiveCenterDetail={formatActiveCenterDetail}
      defaultVisibleCount={5}
      legendLayout="single"
      cardPaddingClassName="p-3.5 sm:p-4"
      emptyClassName="py-10 text-slate-400"
      expandText={(isExpanded, count) =>
        isExpanded ? "Show top 5 only" : `Show all ${count} categories`
      }
      onSelectItem={(item) => {
        const row = rowById.get(item.id);
        if (row) onSelectCategory(row);
      }}
    />
  );
}
