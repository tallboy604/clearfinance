import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type {
  CategoryComparisonRow,
  ComparisonAmountMode,
} from "../utils/categoryComparison";
import {
  formatCompactAxis,
  getCurrencySymbol,
  niceCeiling,
} from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";
import { NumericInput } from "./NumericInput";

interface ComparisonChartSectionProps {
  flowFilter: "expense" | "income" | "all";
  focusYear: number;
  immediatePrior: number | null;
  topCategoriesForChart: CategoryComparisonRow[];
  maxChartBar: number;
  currency: string;
  amountMode?: ComparisonAmountMode;
  threshold: number;
  thresholdInput: string;
  onThresholdInputChange: (value: string) => void;
  onThresholdBlur: () => void;
  pctThreshold?: number;
  pctThresholdInput?: string;
  onPctThresholdInputChange?: (value: string) => void;
  onPctThresholdBlur?: () => void;
  onShowAll?: () => void;
  onSelectCategory: (row: CategoryComparisonRow, year: number) => void;
}

const FOCUS_BLUE_BAR_CLASS = "bg-blue-600 dark:bg-blue-500";
const FOCUS_TEXT_CLASS = "text-blue-700 dark:text-blue-400";

function getComparisonBarColorClass(idx: number): string {
  if (idx === 1) return "bg-slate-400/85 dark:bg-slate-500/85";
  if (idx === 2) return "bg-slate-300 dark:bg-slate-600";
  return "bg-slate-200 dark:bg-slate-700";
}

function getComparisonHeading(
  flowFilter: "expense" | "income" | "all",
): string {
  if (flowFilter === "income") return "Income Category Comparison";
  if (flowFilter === "expense") return "Expense Category Comparison";
  return "Cashflow Category Comparison";
}

function buildComparisonSubtitle({
  immediatePrior,
  hasThresholdFilter,
  isAnnual,
  filterDescription,
  focusYear,
}: {
  immediatePrior: number | null;
  hasThresholdFilter: boolean;
  isAnnual: boolean;
  filterDescription: string;
  focusYear: number;
}): string {
  if (immediatePrior === null) {
    return `All top-level categories in ${focusYear} (click any bar or category to inspect)`;
  }
  if (hasThresholdFilter) {
    return `Categories with ${isAnnual ? "annual" : "monthly"} diff over ${filterDescription} vs ${immediatePrior} · ${focusYear} in blue with green/red difference highlighted`;
  }
  return `All top-level categories vs ${immediatePrior} · ${focusYear} in blue with green/red difference highlighted`;
}

function buildThresholdFilterDescription(
  threshold: number,
  pctThreshold: number,
  unitSuffix: string,
  fmt: (val: number, showPlus?: boolean) => string,
): string {
  const parts: string[] = [];
  if (threshold > 0) parts.push(`${fmt(threshold)}${unitSuffix}`);
  if (pctThreshold > 0) parts.push(`${pctThreshold}%`);
  return parts.join(" and ");
}

interface ComparisonThresholdControlsProps {
  heading: string;
  currencySymbol: string;
  isAnnual: boolean;
  unitSuffix: string;
  thresholdInput: string;
  pctThresholdInput: string;
  onThresholdInputChange: (value: string) => void;
  onThresholdBlur: () => void;
  onPctThresholdInputChange?: (value: string) => void;
}

function ComparisonThresholdControls({
  heading,
  currencySymbol,
  isAnnual,
  unitSuffix,
  thresholdInput,
  pctThresholdInput,
  onThresholdInputChange,
  onThresholdBlur,
  onPctThresholdInputChange,
}: ComparisonThresholdControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
      <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <span>Min diff:</span>
        <span className="relative inline-flex items-center">
          <span className="absolute left-2 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
            {currencySymbol}
          </span>
          <NumericInput
            min={0}
            step={25}
            allowEmpty
            ariaLabel={`${heading} minimum ${isAnnual ? "annual" : "monthly"} diff threshold`}
            value={thresholdInput.trim() === "" ? null : Number(thresholdInput)}
            onChange={(val) => onThresholdInputChange(String(val))}
            onEmpty={() => onThresholdInputChange("")}
            onBlurCallback={onThresholdBlur}
            className="w-20"
            inputClassName="min-h-[28px] pl-5 pr-2 py-0.5 bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700"
          />
        </span>
        <span className="font-mono text-[11px]">{unitSuffix}</span>
      </div>

      {onPctThresholdInputChange && (
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span>Min diff %:</span>
          <span className="relative inline-flex items-center">
            <NumericInput
              min={0}
              step={5}
              allowEmpty
              noPrivacy
              ariaLabel={`${heading} minimum percent diff threshold`}
              value={
                pctThresholdInput.trim() === ""
                  ? null
                  : Number(pctThresholdInput)
              }
              onChange={(val) => onPctThresholdInputChange(String(val))}
              onEmpty={() => onPctThresholdInputChange("")}
              onBlurCallback={onThresholdBlur}
              className="w-16"
              inputClassName="min-h-[28px] pl-2 pr-5 py-0.5 bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700"
            />
            <span className="absolute right-2 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
              %
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

interface ComparisonYearBarTrackProps {
  year: number;
  yearIdx: number;
  isFocus: boolean;
  categoryName: string;
  avg: number;
  baseWidthPct: number;
  deltaWidthPct: number;
  showDelta: boolean;
  deltaHighlightClass: string;
  isAnnual: boolean;
  title: string;
  ariaAmount: string;
  onSelect: () => void;
}

function ComparisonYearBarTrack({
  year,
  yearIdx,
  isFocus,
  avg: _avg,
  baseWidthPct,
  deltaWidthPct,
  showDelta,
  deltaHighlightClass,
  title,
  ariaAmount,
  categoryName,
  onSelect,
}: ComparisonYearBarTrackProps) {
  const yearLabelClass = isFocus
    ? `font-bold ${FOCUS_TEXT_CLASS}`
    : "font-medium text-slate-400 dark:text-slate-500";
  const baseColorClass = isFocus
    ? FOCUS_BLUE_BAR_CLASS
    : getComparisonBarColorClass(yearIdx);

  return (
    <div className="flex items-center gap-2">
      <span
        className={`text-[10px] font-mono w-8 shrink-0 text-right tabular-nums ${yearLabelClass}`}
      >
        {year}
      </span>
      <button
        type="button"
        onClick={onSelect}
        title={title}
        aria-label={`${categoryName} ${year}: ${ariaAmount}`}
        className="relative flex-1 h-[9px] rounded-xs overflow-hidden flex items-center cursor-pointer group"
      >
        <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-slate-200/70 dark:bg-slate-800" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-200/70 dark:bg-slate-800" />
        <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-slate-200/70 dark:bg-slate-800" />

        {baseWidthPct > 0 && (
          <div
            style={{ width: `${baseWidthPct}%` }}
            className={`relative h-full transition-all duration-150 group-hover:brightness-110 ${baseColorClass} ${
              showDelta ? "rounded-l-xs" : "rounded-xs"
            }`}
          />
        )}

        {showDelta && (
          <div
            style={{ width: `${deltaWidthPct}%` }}
            className={`relative h-full transition-all duration-150 group-hover:brightness-110 ${deltaHighlightClass} ${
              baseWidthPct > 0 ? "rounded-r-xs" : "rounded-xs"
            }`}
          />
        )}
      </button>
    </div>
  );
}

interface ComparisonCategoryRowProps {
  cat: CategoryComparisonRow;
  focusYear: number;
  immediatePrior: number | null;
  comparedYears: number[];
  isExpense: boolean;
  isAnnual: boolean;
  unitSuffix: string;
  scaleMax: number;
  fmt: (val: number, showPlus?: boolean) => string;
  onSelectCategory: (row: CategoryComparisonRow, year: number) => void;
}

function getScaledBarPct(value: number | null, scaleMax: number): number {
  if (value === null || scaleMax <= 0 || value <= 0) return 0;
  return Math.max(1.5, Math.min(100, (value / scaleMax) * 100));
}

function getComparisonDeltaTone(
  diff: number | null,
  isGoodDelta: boolean,
): string {
  if (diff === null || Math.abs(diff) <= 0.4) {
    return "text-slate-400 dark:text-slate-500";
  }
  return isGoodDelta
    ? "text-emerald-700 dark:text-emerald-400 font-semibold"
    : "text-rose-600 dark:text-rose-400 font-semibold";
}

function buildComparisonYearBarModel({
  cat,
  yr,
  focusYear,
  immediatePrior,
  focusAvg,
  compAvg,
  focusPct,
  compPct,
  deltaWidthPct,
  diff,
  unitSuffix,
  isAnnual,
  fmt,
}: {
  cat: CategoryComparisonRow;
  yr: number;
  focusYear: number;
  immediatePrior: number | null;
  focusAvg: number;
  compAvg: number | null;
  focusPct: number;
  compPct: number;
  deltaWidthPct: number;
  diff: number | null;
  unitSuffix: string;
  isAnnual: boolean;
  fmt: (val: number, showPlus?: boolean) => string;
}) {
  const isFocus = yr === focusYear;
  const hasComparison = compAvg !== null;
  const isIncrease = hasComparison && focusAvg > compAvg;
  const isDecrease = hasComparison && focusAvg < compAvg;
  const avg = isFocus ? focusAvg : (compAvg ?? 0);
  const baseWidthPct = isFocus
    ? isIncrease
      ? compPct
      : focusPct
    : isDecrease
      ? focusPct
      : compPct;
  const showDelta = deltaWidthPct > 0 && (isFocus ? isIncrease : isDecrease);

  let barTitle = `${cat.name} (${yr}): ${fmt(avg)}${unitSuffix}`;
  if (isFocus && hasComparison && diff !== null) {
    barTitle = `${cat.name} (${yr}): ${fmt(avg)}${unitSuffix} (${fmt(diff, true)}${unitSuffix} vs ${immediatePrior})`;
  } else if (!isFocus && showDelta && diff !== null) {
    barTitle = `${cat.name} (${yr}): ${fmt(avg)}${unitSuffix} (${fmt(diff, true)}${unitSuffix} in ${focusYear})`;
  }

  return {
    isFocus,
    avg,
    baseWidthPct,
    showDelta,
    barTitle,
    ariaAmount: `${fmt(avg)} ${isAnnual ? "total" : "per month"}`,
  };
}

function ComparisonDeltaColumn({
  diff,
  pct,
  deltaToneClass,
  fmt,
}: {
  diff: number | null;
  pct: number | null;
  deltaToneClass: string;
  fmt: (val: number, showPlus?: boolean) => string;
}) {
  let diffDisplay: React.ReactNode = "—";
  if (diff !== null && Math.abs(diff) > 0.4) {
    diffDisplay = (
      <span className="inline-flex items-center gap-0.5 justify-end">
        {diff > 0 ? (
          <ArrowUpRight className="w-3 h-3 shrink-0" />
        ) : (
          <ArrowDownRight className="w-3 h-3 shrink-0" />
        )}
        <span>{fmt(diff, true)}</span>
      </span>
    );
  } else if (diff !== null) {
    diffDisplay = "0";
  }

  let pctDisplay: React.ReactNode = "—";
  if (pct !== null) {
    pctDisplay = (
      <span>
        {pct > 0 ? "+" : ""}
        {pct.toFixed(0)}%
      </span>
    );
  } else if (diff !== null && diff > 0) {
    pctDisplay = (
      <span className="text-blue-600 dark:text-blue-400 font-medium">new</span>
    );
  }

  return (
    <div
      className={`hidden sm:block sm:w-24 text-right shrink-0 space-y-0.5 font-mono tabular-nums ${deltaToneClass}`}
    >
      <p className="text-xs leading-tight">{diffDisplay}</p>
      <p className="text-[10px] leading-tight">{pctDisplay}</p>
    </div>
  );
}

function ComparisonCategoryRow({
  cat,
  focusYear,
  immediatePrior,
  comparedYears,
  isExpense,
  isAnnual,
  unitSuffix,
  scaleMax,
  fmt,
  onSelectCategory,
}: ComparisonCategoryRowProps) {
  const diff = cat.diffVsPrevYear;
  const pct = cat.percentChangeVsPrevYear;
  const isGoodDelta =
    diff !== null ? (isExpense ? diff <= 0 : diff >= 0) : true;

  const focusStat = cat.byYear.get(focusYear);
  const compStat =
    immediatePrior !== null ? cat.byYear.get(immediatePrior) : undefined;
  const focusAvg = isAnnual
    ? (focusStat?.total ?? 0)
    : (focusStat?.monthlyAvg ?? 0);
  const compAvg =
    immediatePrior !== null
      ? isAnnual
        ? (compStat?.total ?? 0)
        : (compStat?.monthlyAvg ?? 0)
      : null;

  const focusPct = getScaledBarPct(focusAvg, scaleMax);
  const compPct = getScaledBarPct(compAvg, scaleMax);
  const deltaWidthPct = compAvg !== null ? Math.abs(focusPct - compPct) : 0;
  const deltaHighlightClass = isGoodDelta
    ? "bg-emerald-500 dark:bg-emerald-500"
    : "bg-red-500 dark:bg-red-500";
  const showMobileDiff =
    immediatePrior !== null && diff !== null && Math.abs(diff) > 0.4;
  const deltaToneClass = getComparisonDeltaTone(diff, isGoodDelta);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 px-1 sm:px-2 py-1.5 rounded-xl hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <div className="flex items-baseline justify-between gap-2 sm:block sm:w-40 shrink-0 min-w-0">
        <button
          type="button"
          onClick={() => onSelectCategory(cat, focusYear)}
          title={`${cat.name} (click to inspect ${focusYear})`}
          className="min-w-0 flex-1 sm:w-full text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 truncate text-left cursor-pointer"
        >
          {cat.name}
        </button>
        <div className="flex sm:hidden items-baseline gap-1.5 font-mono tabular-nums text-[11px] shrink-0">
          <span className={`font-semibold ${FOCUS_TEXT_CLASS}`}>
            {fmt(focusAvg)}
          </span>
          {showMobileDiff && diff !== null && (
            <span className={deltaToneClass}>
              {fmt(diff, true)}
              {pct !== null ? ` (${pct > 0 ? "+" : ""}${pct.toFixed(0)}%)` : ""}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        {comparedYears.map((yr, idx) => {
          const model = buildComparisonYearBarModel({
            cat,
            yr,
            focusYear,
            immediatePrior,
            focusAvg,
            compAvg,
            focusPct,
            compPct,
            deltaWidthPct,
            diff,
            unitSuffix,
            isAnnual,
            fmt,
          });
          return (
            <ComparisonYearBarTrack
              key={yr}
              year={yr}
              yearIdx={idx}
              isFocus={model.isFocus}
              categoryName={cat.name}
              avg={model.avg}
              baseWidthPct={model.baseWidthPct}
              deltaWidthPct={deltaWidthPct}
              showDelta={model.showDelta}
              deltaHighlightClass={deltaHighlightClass}
              isAnnual={isAnnual}
              title={model.barTitle}
              ariaAmount={model.ariaAmount}
              onSelect={() => onSelectCategory(cat, yr)}
            />
          );
        })}
      </div>

      <div className="hidden sm:block sm:w-20 text-right shrink-0 space-y-0.5">
        {comparedYears.map((yr) => {
          const stat = cat.byYear.get(yr);
          const avg = isAnnual ? (stat?.total ?? 0) : (stat?.monthlyAvg ?? 0);
          const isFocus = yr === focusYear;
          return (
            <p
              key={yr}
              className={`font-mono tabular-nums text-xs truncate ${
                isFocus
                  ? `font-semibold ${FOCUS_TEXT_CLASS}`
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {fmt(avg)}
            </p>
          );
        })}
      </div>

      {immediatePrior !== null && (
        <ComparisonDeltaColumn
          diff={diff}
          pct={pct}
          deltaToneClass={deltaToneClass}
          fmt={fmt}
        />
      )}
    </div>
  );
}

export function ComparisonChartSection({
  flowFilter,
  focusYear,
  immediatePrior,
  topCategoriesForChart,
  maxChartBar,
  currency,
  amountMode = "monthly",
  threshold,
  thresholdInput,
  onThresholdInputChange,
  onThresholdBlur,
  pctThreshold = 0,
  pctThresholdInput = "0",
  onPctThresholdInputChange,
  onPctThresholdBlur: _onPctThresholdBlur,
  onShowAll,
  onSelectCategory,
}: ComparisonChartSectionProps) {
  const isExpense = flowFilter === "expense";
  const isAnnual = amountMode === "annual";
  const unitSuffix = isAnnual ? "/yr" : "/mo";
  const currencySymbol = getCurrencySymbol(currency);
  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  const heading = getComparisonHeading(flowFilter);
  const hasThresholdFilter =
    immediatePrior !== null && (threshold > 0 || pctThreshold > 0);
  const filterDescription = buildThresholdFilterDescription(
    threshold,
    pctThreshold,
    unitSuffix,
    fmt,
  );
  const subtitle = buildComparisonSubtitle({
    immediatePrior,
    hasThresholdFilter,
    isAnnual,
    filterDescription,
    focusYear,
  });

  const comparedYears =
    immediatePrior !== null ? [focusYear, immediatePrior] : [focusYear];
  const scaleMax = niceCeiling(maxChartBar);

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {heading}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>

        {immediatePrior !== null && (
          <ComparisonThresholdControls
            heading={heading}
            currencySymbol={currencySymbol}
            isAnnual={isAnnual}
            unitSuffix={unitSuffix}
            thresholdInput={thresholdInput}
            pctThresholdInput={pctThresholdInput}
            onThresholdInputChange={onThresholdInputChange}
            onThresholdBlur={onThresholdBlur}
            onPctThresholdInputChange={onPctThresholdInputChange}
          />
        )}
      </div>

      {topCategoriesForChart.length === 0 ? (
        <div className="py-5 text-center text-xs text-slate-400 dark:text-slate-500 space-y-1.5">
          <p>
            {hasThresholdFilter
              ? `No top-level categories changed by more than ${filterDescription} vs ${immediatePrior}.`
              : "No active top-level categories match current filters."}
          </p>
          {hasThresholdFilter && onShowAll && (
            <button
              type="button"
              onClick={onShowAll}
              className="text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
            >
              Show all categories ({currencySymbol}0 / 0% threshold)
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 sm:gap-2.5 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 pb-0.5 border-b border-slate-100 dark:border-slate-800/80 px-1 sm:px-2">
            <span className="hidden sm:inline sm:w-40 shrink-0">Category</span>
            <div className="flex-1 flex items-center justify-between pl-10 pr-1">
              <span>{formatCompactAxis(0, currency)}</span>
              <span>{formatCompactAxis(scaleMax * 0.25, currency)}</span>
              <span>{formatCompactAxis(scaleMax * 0.5, currency)}</span>
              <span>{formatCompactAxis(scaleMax * 0.75, currency)}</span>
              <span>{formatCompactAxis(scaleMax, currency)}</span>
            </div>
            <span className="hidden sm:inline sm:w-20 text-right shrink-0">
              {isAnnual ? "Annual" : "Avg/mo"}
            </span>
            {immediatePrior !== null && (
              <span className="hidden sm:inline sm:w-24 text-right shrink-0">
                Diff
              </span>
            )}
          </div>

          {topCategoriesForChart.map((cat) => (
            <ComparisonCategoryRow
              key={cat.id}
              cat={cat}
              focusYear={focusYear}
              immediatePrior={immediatePrior}
              comparedYears={comparedYears}
              isExpense={isExpense}
              isAnnual={isAnnual}
              unitSuffix={unitSuffix}
              scaleMax={scaleMax}
              fmt={fmt}
              onSelectCategory={onSelectCategory}
            />
          ))}
        </div>
      )}
    </div>
  );
}
