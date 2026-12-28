import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { CategoryComparisonRow, ComparisonAmountMode } from '../utils/categoryComparison';
import { formatCompactAxis, getCurrencySymbol, niceCeiling } from '../utils/chartHelpers';
import { formatCurrency } from '../utils/defaults';
import { NumericInput } from './NumericInput';

interface ComparisonChartSectionProps {
  flowFilter: 'expense' | 'income' | 'all';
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

const FOCUS_BLUE_BAR_CLASS = 'bg-blue-600 dark:bg-blue-500';
const FOCUS_TEXT_CLASS = 'text-blue-700 dark:text-blue-400';

function getComparisonBarColorClass(idx: number): string {
  if (idx === 1) return 'bg-slate-400/85 dark:bg-slate-500/85';
  if (idx === 2) return 'bg-slate-300 dark:bg-slate-600';
  return 'bg-slate-200 dark:bg-slate-700';
}

export function ComparisonChartSection({
  flowFilter,
  focusYear,
  immediatePrior,
  topCategoriesForChart,
  maxChartBar,
  currency,
  amountMode = 'monthly',
  threshold,
  thresholdInput,
  onThresholdInputChange,
  onThresholdBlur,
  pctThreshold = 0,
  pctThresholdInput = '0',
  onPctThresholdInputChange,
  onPctThresholdBlur,
  onShowAll,
  onSelectCategory,
}: ComparisonChartSectionProps) {
  const isExpense = flowFilter === 'expense';
  const isAnnual = amountMode === 'annual';
  const unitSuffix = isAnnual ? '/yr' : '/mo';
  const currencySymbol = getCurrencySymbol(currency);
  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  const heading =
    flowFilter === 'income'
      ? 'Income Category Comparison'
      : flowFilter === 'expense'
      ? 'Expense Category Comparison'
      : 'Cashflow Category Comparison';

  const hasThresholdFilter = immediatePrior !== null && (threshold > 0 || pctThreshold > 0);
  const filterParts: string[] = [];
  if (threshold > 0) filterParts.push(`${fmt(threshold)}${unitSuffix}`);
  if (pctThreshold > 0) filterParts.push(`${pctThreshold}%`);
  const filterDescription = filterParts.join(' and ');

  const subtitle = hasThresholdFilter
    ? `Categories with ${isAnnual ? 'annual' : 'monthly'} diff over ${filterDescription} vs ${immediatePrior} · ${focusYear} in blue with green/red difference highlighted`
    : immediatePrior !== null
    ? `All top-level categories vs ${immediatePrior} · ${focusYear} in blue with green/red difference highlighted`
    : `All top-level categories in ${focusYear} (click any bar or category to inspect)`;

  const comparedYears = immediatePrior !== null ? [focusYear, immediatePrior] : [focusYear];
  const scaleMax = niceCeiling(maxChartBar);

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {heading}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {immediatePrior !== null && (
            <>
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
                    ariaLabel={`${heading} minimum ${isAnnual ? 'annual' : 'monthly'} diff threshold`}
                    value={thresholdInput.trim() === '' ? null : Number(thresholdInput)}
                    onChange={(val) => onThresholdInputChange(String(val))}
                    onEmpty={() => onThresholdInputChange('')}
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
                      value={pctThresholdInput.trim() === '' ? null : Number(pctThresholdInput)}
                      onChange={(val) => onPctThresholdInputChange(String(val))}
                      onEmpty={() => onPctThresholdInputChange('')}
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
            </>
          )}
        </div>
      </div>

      {topCategoriesForChart.length === 0 ? (
        <div className="py-5 text-center text-xs text-slate-400 dark:text-slate-500 space-y-1.5">
          <p>
            {hasThresholdFilter
              ? `No top-level categories changed by more than ${filterDescription} vs ${immediatePrior}.`
              : 'No active top-level categories match current filters.'}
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
          {/* Axis Scale Header (matching Overview horizontal bar chart) */}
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
              {isAnnual ? 'Annual' : 'Avg/mo'}
            </span>
            {immediatePrior !== null && (
              <span className="hidden sm:inline sm:w-24 text-right shrink-0">Diff</span>
            )}
          </div>

          {topCategoriesForChart.map((cat) => {
            const diff = cat.diffVsPrevYear;
            const pct = cat.percentChangeVsPrevYear;
            const isGoodDelta =
              diff !== null ? (isExpense ? diff <= 0 : diff >= 0) : true;

            const focusStat = cat.byYear.get(focusYear);
            const compStat =
              immediatePrior !== null ? cat.byYear.get(immediatePrior) : undefined;
            const focusAvg = isAnnual ? focusStat?.total ?? 0 : focusStat?.monthlyAvg ?? 0;
            const compAvg =
              immediatePrior !== null
                ? isAnnual
                  ? compStat?.total ?? 0
                  : compStat?.monthlyAvg ?? 0
                : null;
            const focusPct =
              scaleMax > 0 && focusAvg > 0
                ? Math.max(1.5, Math.min(100, (focusAvg / scaleMax) * 100))
                : 0;
            const compPct =
              compAvg !== null && scaleMax > 0 && compAvg > 0
                ? Math.max(1.5, Math.min(100, (compAvg / scaleMax) * 100))
                : 0;

            const hasComparison = compAvg !== null;
            const isIncrease = hasComparison && focusAvg > compAvg;
            const isDecrease = hasComparison && focusAvg < compAvg;
            const deltaWidthPct = hasComparison ? Math.abs(focusPct - compPct) : 0;
            const deltaHighlightClass = isGoodDelta
              ? 'bg-emerald-500 dark:bg-emerald-500'
              : 'bg-red-500 dark:bg-red-500';

            return (
              <div
                key={cat.id}
                className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 px-1 sm:px-2 py-1.5 rounded-xl hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
              >
                {/* Category Name (with compact amounts/diff header row on mobile) */}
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
                    {immediatePrior !== null && diff !== null && Math.abs(diff) > 0.4 && (
                      <span
                        className={
                          isGoodDelta
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-rose-600 dark:text-rose-400 font-semibold'
                        }
                      >
                        {fmt(diff, true)}
                        {pct !== null ? ` (${pct > 0 ? '+' : ''}${pct.toFixed(0)}%)` : ''}
                      </span>
                    )}
                  </div>
                </div>

                {/* Paired Horizontal Bar Tracks */}
                <div className="flex-1 min-w-0 space-y-1">
                  {comparedYears.map((yr, idx) => {
                    const isFocus = yr === focusYear;
                    const avg = isFocus ? focusAvg : compAvg ?? 0;

                    if (isFocus) {
                      const baseFocusPct = isIncrease ? compPct : focusPct;
                      const showFocusDelta = isIncrease && deltaWidthPct > 0;

                      return (
                        <div key={yr} className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-mono w-8 shrink-0 text-right tabular-nums font-bold ${FOCUS_TEXT_CLASS}`}
                          >
                            {yr}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSelectCategory(cat, yr)}
                            title={
                              hasComparison && diff !== null
                                ? `${cat.name} (${yr}): ${fmt(avg)}${unitSuffix} (${fmt(diff, true)}${unitSuffix} vs ${immediatePrior})`
                                : `${cat.name} (${yr}): ${fmt(avg)}${unitSuffix}`
                            }
                            aria-label={`${cat.name} ${yr}: ${fmt(avg)} ${isAnnual ? 'total' : 'per month'}`}
                            className="relative flex-1 h-[9px] rounded-xs overflow-hidden flex items-center cursor-pointer group"
                          >
                            <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-slate-200/70 dark:bg-slate-800" />
                            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-200/70 dark:bg-slate-800" />
                            <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-slate-200/70 dark:bg-slate-800" />

                            {/* Blue base portion of focus year bar */}
                            {baseFocusPct > 0 && (
                              <div
                                style={{ width: `${baseFocusPct}%` }}
                                className={`relative h-full transition-all duration-150 group-hover:brightness-110 ${FOCUS_BLUE_BAR_CLASS} ${
                                  showFocusDelta ? 'rounded-l-xs' : 'rounded-xs'
                                }`}
                              />
                            )}

                            {/* Delta portion when focus year exceeds comparison year */}
                            {showFocusDelta && (
                              <div
                                style={{ width: `${deltaWidthPct}%` }}
                                className={`relative h-full transition-all duration-150 group-hover:brightness-110 ${deltaHighlightClass} ${
                                  baseFocusPct > 0 ? 'rounded-r-xs' : 'rounded-xs'
                                }`}
                              />
                            )}
                          </button>
                        </div>
                      );
                    }

                          // Comparison year bar (same thickness as focus year: h-[9px])
                    // When focus year is shorter, highlight the excess difference on the comparison bar
                    const baseCompPct = isDecrease ? focusPct : compPct;
                    const showCompDelta = isDecrease && deltaWidthPct > 0;

                    return (
                      <div key={yr} className="flex items-center gap-2">
                        <span className="text-[10px] font-mono w-8 shrink-0 text-right tabular-nums font-medium text-slate-400 dark:text-slate-500">
                          {yr}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectCategory(cat, yr)}
                          title={
                            showCompDelta && diff !== null
                              ? `${cat.name} (${yr}): ${fmt(avg)}${unitSuffix} (${fmt(diff, true)}${unitSuffix} in ${focusYear})`
                              : `${cat.name} (${yr}): ${fmt(avg)}${unitSuffix}`
                          }
                          aria-label={`${cat.name} ${yr}: ${fmt(avg)} ${isAnnual ? 'total' : 'per month'}`}
                          className="relative flex-1 h-[9px] rounded-xs overflow-hidden flex items-center cursor-pointer group"
                        >
                          <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-slate-200/70 dark:bg-slate-800" />
                          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-200/70 dark:bg-slate-800" />
                          <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-slate-200/70 dark:bg-slate-800" />

                          {baseCompPct > 0 && (
                            <div
                              style={{ width: `${baseCompPct}%` }}
                              className={`relative h-full transition-all duration-150 group-hover:brightness-110 ${getComparisonBarColorClass(
                                idx
                              )} ${showCompDelta ? 'rounded-l-xs' : 'rounded-xs'}`}
                            />
                          )}

                          {showCompDelta && (
                            <div
                              style={{ width: `${deltaWidthPct}%` }}
                              className={`relative h-full transition-all duration-150 group-hover:brightness-110 ${deltaHighlightClass} ${
                                baseCompPct > 0 ? 'rounded-r-xs' : 'rounded-xs'
                              }`}
                            />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Amounts Column (desktop) */}
                <div className="hidden sm:block sm:w-20 text-right shrink-0 space-y-0.5">
                  {comparedYears.map((yr) => {
                    const stat = cat.byYear.get(yr);
                    const avg = isAnnual ? stat?.total ?? 0 : stat?.monthlyAvg ?? 0;
                    const isFocus = yr === focusYear;
                    return (
                      <p
                        key={yr}
                        className={`font-mono tabular-nums text-xs truncate ${
                          isFocus
                            ? `font-semibold ${FOCUS_TEXT_CLASS}`
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {fmt(avg)}
                      </p>
                    );
                  })}
                </div>

                {/* Delta Column (desktop, matching ComparisonTableRow arrows) */}
                {immediatePrior !== null && (
                  <div
                    className={`hidden sm:block sm:w-24 text-right shrink-0 space-y-0.5 font-mono tabular-nums ${
                      diff === null || Math.abs(diff) <= 0.4
                        ? 'text-slate-400 dark:text-slate-500'
                        : isGoodDelta
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-rose-600 dark:text-rose-400 font-semibold'
                    }`}
                  >
                    <p className="text-xs leading-tight">
                      {diff !== null && Math.abs(diff) > 0.4 ? (
                        <span className="inline-flex items-center gap-0.5 justify-end">
                          {diff > 0 ? (
                            <ArrowUpRight className="w-3 h-3 shrink-0" />
                          ) : (
                            <ArrowDownRight className="w-3 h-3 shrink-0" />
                          )}
                          <span>{fmt(diff, true)}</span>
                        </span>
                      ) : diff !== null ? (
                        '0'
                      ) : (
                        '—'
                      )}
                    </p>
                    <p className="text-[10px] leading-tight">
                      {pct !== null ? (
                        <span>
                          {pct > 0 ? '+' : ''}
                          {pct.toFixed(0)}%
                        </span>
                      ) : diff !== null && diff > 0 ? (
                        <span className="text-blue-600 dark:text-blue-400 font-medium">new</span>
                      ) : (
                        '—'
                      )}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
