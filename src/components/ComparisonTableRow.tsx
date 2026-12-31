import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type {
  CategoryComparisonRow,
  ComparisonAmountMode,
} from "../utils/categoryComparison";
import { formatCurrency } from "../utils/defaults";

interface ComparisonTableRowProps {
  row: CategoryComparisonRow;
  focusYear: number;
  priorYears: number[];
  showPriorMultiYearAvg: boolean;
  immediatePrior: number | null;
  maxAbsDiff: number;
  currency: string;
  amountMode?: ComparisonAmountMode;
  isCollapsed: boolean;
  onToggleCollapse: (id: string) => void;
  onDrillDown: (row: CategoryComparisonRow, year: number) => void;
}

function ComparisonRowNameCell({
  row,
  focusYear,
  isCollapsed,
  onToggleCollapse,
  onDrillDown,
}: {
  row: CategoryComparisonRow;
  focusYear: number;
  isCollapsed: boolean;
  onToggleCollapse: (id: string) => void;
  onDrillDown: (row: CategoryComparisonRow, year: number) => void;
}) {
  return (
    <td className="py-2 px-3 font-sans">
      <div
        className={`flex items-center gap-1 min-w-0 ${row.isChild ? "pl-9" : ""}`}
      >
        {row.isChild ? (
          <span className="w-3.5 shrink-0 inline-block text-slate-300 dark:text-slate-700 select-none">
            └
          </span>
        ) : (
          <span className="w-5 h-5 shrink-0 inline-flex items-center justify-center">
            {row.isParent ? (
              <button
                type="button"
                onClick={() => onToggleCollapse(row.id)}
                className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
                aria-label={
                  isCollapsed ? `Expand ${row.name}` : `Collapse ${row.name}`
                }
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            ) : null}
          </span>
        )}
        <button
          type="button"
          onClick={() => onDrillDown(row, focusYear)}
          className={`hover:text-blue-600 dark:hover:text-blue-400 truncate text-left cursor-pointer ${
            row.isUncategorized
              ? "text-amber-700 dark:text-amber-400 font-medium"
              : ""
          }`}
          title={`${row.name} (Click to inspect transactions)`}
        >
          {row.name}
        </button>
      </div>
    </td>
  );
}

function getComparisonDeltaMeta(
  diff: number | null,
  pct: number | null,
  isExpense: boolean,
  maxAbsDiff: number,
) {
  const hasDiff = diff !== null && Math.abs(diff) > 0.4;
  if (!hasDiff) {
    return {
      hasDiff: false,
      diffColor: "text-slate-400",
      barPct: 0,
      barColorClass: "bg-rose-500 dark:bg-rose-500",
      pctBadge: null as string | null,
    };
  }
  const isGoodDelta = isExpense ? diff < 0 : diff > 0;
  const barPct =
    maxAbsDiff > 0
      ? Math.max(2, Math.min(100, (Math.abs(diff) / maxAbsDiff) * 100))
      : 0;
  let pctBadge: string | null = null;
  if (pct !== null) {
    pctBadge = `(${pct > 0 ? "+" : ""}${pct.toFixed(0)}%)`;
  } else if (diff > 0) {
    pctBadge = "(new)";
  }
  return {
    hasDiff: true,
    diffColor: isGoodDelta
      ? "text-emerald-700 dark:text-emerald-400 font-semibold"
      : "text-rose-600 dark:text-rose-400 font-semibold",
    barPct,
    barColorClass: isGoodDelta
      ? "bg-emerald-500 dark:bg-emerald-500"
      : "bg-rose-500 dark:bg-rose-500",
    pctBadge,
  };
}

function ComparisonDeltaCells({
  diff,
  pct,
  isExpense,
  maxAbsDiff,
  fmt,
}: {
  diff: number | null;
  pct: number | null;
  isExpense: boolean;
  maxAbsDiff: number;
  fmt: (val: number, showPlus?: boolean) => string;
}) {
  const meta = getComparisonDeltaMeta(diff, pct, isExpense, maxAbsDiff);

  return (
    <>
      <td
        className={`py-2 px-3 text-right whitespace-nowrap ${meta.diffColor}`}
      >
        {meta.hasDiff && diff !== null ? (
          <span className="inline-flex items-center gap-0.5 justify-end">
            {diff > 0 ? (
              <ArrowUpRight className="w-3 h-3 shrink-0" />
            ) : (
              <ArrowDownRight className="w-3 h-3 shrink-0" />
            )}
            <span>{fmt(diff, true)}</span>
            {meta.pctBadge && (
              <span
                className={
                  pct !== null
                    ? "font-normal text-[11px] opacity-90 ml-0.5"
                    : "text-[10px] font-medium text-blue-600 dark:text-blue-400 ml-0.5"
                }
              >
                {meta.pctBadge}
              </span>
            )}
          </span>
        ) : diff !== null ? (
          "0 (0%)"
        ) : (
          "—"
        )}
      </td>
      <td className="py-2 px-3">
        <div
          className="relative w-20 sm:w-28 h-2.5 bg-slate-100 dark:bg-slate-800/80 rounded-xs overflow-hidden ml-auto"
          title={
            meta.hasDiff && diff !== null
              ? `${fmt(diff, true)} ${meta.pctBadge ?? ""}`.trim()
              : undefined
          }
        >
          <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300 dark:bg-slate-600" />
          {meta.hasDiff && meta.barPct > 0 && diff !== null && (
            <div
              style={{
                width: `${meta.barPct / 2}%`,
                ...(diff >= 0 ? { left: "50%" } : { right: "50%" }),
              }}
              className={`absolute inset-y-0 ${meta.barColorClass} ${
                diff >= 0 ? "rounded-r-xs" : "rounded-l-xs"
              }`}
            />
          )}
        </div>
      </td>
    </>
  );
}

export function ComparisonTableRow({
  row,
  focusYear,
  priorYears,
  showPriorMultiYearAvg,
  immediatePrior,
  maxAbsDiff,
  currency,
  amountMode = "monthly",
  isCollapsed,
  onToggleCollapse,
  onDrillDown,
}: ComparisonTableRowProps) {
  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  return (
    <tr
      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
        row.isParent ? "font-semibold bg-slate-50/40 dark:bg-slate-900/20" : ""
      } ${row.isChild ? "text-slate-600 dark:text-slate-300" : "text-slate-900 dark:text-slate-100"}`}
    >
      <ComparisonRowNameCell
        row={row}
        focusYear={focusYear}
        isCollapsed={isCollapsed}
        onToggleCollapse={onToggleCollapse}
        onDrillDown={onDrillDown}
      />

      {priorYears.map((yr) => {
        const stat = row.byYear.get(yr);
        const val =
          amountMode === "annual"
            ? (stat?.total ?? 0)
            : (stat?.monthlyAvg ?? 0);
        return (
          <td key={yr} className="py-2 px-3 text-right">
            <button
              type="button"
              disabled={!stat || stat.txCount === 0}
              onClick={() => onDrillDown(row, yr)}
              className="hover:underline disabled:opacity-40 disabled:hover:no-underline cursor-pointer disabled:cursor-default"
            >
              {fmt(val)}
            </button>
          </td>
        );
      })}

      {showPriorMultiYearAvg && (
        <td className="py-2 px-3 text-right text-slate-500 font-medium">
          {row.priorYearsAvg !== null ? fmt(row.priorYearsAvg) : "—"}
        </td>
      )}

      <td className="py-2 px-3 text-right bg-blue-50/50 dark:bg-blue-950/30">
        <button
          type="button"
          onClick={() => onDrillDown(row, focusYear)}
          className="hover:underline hover:text-blue-600 dark:hover:text-blue-400 font-semibold cursor-pointer"
        >
          {fmt(row.focusYearAvg)}
        </button>
      </td>

      {immediatePrior !== null && (
        <ComparisonDeltaCells
          diff={row.diffVsPrevYear}
          pct={row.percentChangeVsPrevYear}
          isExpense={row.flow === "expense"}
          maxAbsDiff={maxAbsDiff}
          fmt={fmt}
        />
      )}
    </tr>
  );
}

interface ComparisonTotalsRowProps {
  variant: "expense" | "income";
  label: string;
  focusValue: number;
  priorYears: number[];
  monthlyAvgByYear: Map<number, number>;
  showPriorMultiYearAvg: boolean;
  immediatePrior: number | null;
  diff: number | null;
  percent: number | null;
  currency: string;
}

export function ComparisonTotalsRow({
  variant,
  label,
  focusValue,
  priorYears,
  monthlyAvgByYear,
  showPriorMultiYearAvg,
  immediatePrior,
  diff,
  percent,
  currency,
}: ComparisonTotalsRowProps) {
  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  const isExpense = variant === "expense";
  const priorAvg =
    priorYears.reduce((sum, yr) => sum + (monthlyAvgByYear.get(yr) ?? 0), 0) /
    Math.max(1, priorYears.length);

  const deltaPositiveIsGood = !isExpense;
  const diffClass =
    ((diff ?? 0) > 0 && !deltaPositiveIsGood) ||
    ((diff ?? 0) < 0 && deltaPositiveIsGood)
      ? "text-rose-600 dark:text-rose-400"
      : "text-emerald-700 dark:text-emerald-400";

  return (
    <tr className="bg-slate-50 dark:bg-slate-900/40 font-semibold border-t-2 border-slate-200 dark:border-slate-700">
      <td className="py-2.5 px-3 font-sans text-slate-900 dark:text-slate-100">
        {label}
      </td>
      {priorYears.map((yr) => (
        <td
          key={yr}
          className={`py-2.5 px-3 text-right ${
            isExpense
              ? "text-slate-700 dark:text-slate-300"
              : "text-emerald-700 dark:text-emerald-400"
          }`}
        >
          {fmt(monthlyAvgByYear.get(yr) ?? 0)}
        </td>
      ))}
      {showPriorMultiYearAvg && (
        <td
          className={`py-2.5 px-3 text-right ${
            isExpense ? "text-slate-500" : "text-emerald-700/80"
          }`}
        >
          {fmt(priorAvg)}
        </td>
      )}
      <td
        className={`py-2.5 px-3 text-right bg-blue-50/70 dark:bg-blue-950/40 ${
          isExpense
            ? "text-slate-900 dark:text-slate-100"
            : "text-emerald-700 dark:text-emerald-400"
        }`}
      >
        {fmt(focusValue)}
      </td>
      {immediatePrior !== null && (
        <>
          <td
            className={`py-2.5 px-3 text-right whitespace-nowrap ${diffClass}`}
          >
            {diff !== null ? (
              <span>
                {fmt(diff, true)}
                {percent !== null && (
                  <span className="font-normal text-[11px] opacity-90 ml-1">
                    ({percent > 0 ? "+" : ""}
                    {percent.toFixed(1)}%)
                  </span>
                )}
              </span>
            ) : (
              "—"
            )}
          </td>
          <td className="py-2.5 px-3" />
        </>
      )}
    </tr>
  );
}
