import { Edit3, ExternalLink } from "lucide-react";
import { useEffect } from "react";
import { formatCurrency } from "../utils/defaults";
import type {
  FireProjectionRow,
  ProjectionBreakdownLine,
  ProjectionYearBreakdown,
} from "../utils/fireProjection";
import { getTaxBaseModeShortLabel } from "../utils/fireTax";
import type { FireIncomeSubTab } from "../utils/urlRouting";
import { MODAL_PRIMARY_BTN } from "./modalStyles";
import { SideDrawer } from "./SideDrawer";

export type ProjectionDrillDownMetric = "income" | "expenses";

interface FireProjectionDrillDownSheetProps {
  row: FireProjectionRow | null;
  metric: ProjectionDrillDownMetric;
  breakdown: ProjectionYearBreakdown | null;
  isReal: boolean;
  currency: string;
  canPrevYear: boolean;
  canNextYear: boolean;
  onStepYear: (delta: -1 | 1) => void;
  onSelectMetric: (metric: ProjectionDrillDownMetric) => void;
  onClose: () => void;
  onEditYearOverride: (row: FireProjectionRow) => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
}

function getBaseSectionLabel(
  metric: ProjectionDrillDownMetric,
  breakdown: ProjectionYearBreakdown,
): string {
  if (metric === "income") {
    if (breakdown.income.hasOverride) return "Custom Income Override";
    return breakdown.income.sourceKind === "employment_worksheet"
      ? "Active Employment Streams"
      : "Baseline Annual Income";
  }
  if (breakdown.expenses.hasOverride) return "Custom Expenses Override";
  return breakdown.expenses.sourceKind === "expense_worksheet"
    ? "Expense Worksheet Items"
    : "Baseline Annual Expenses";
}

function BreakdownLineRow({
  line,
  inactive = false,
  isReal,
  year,
  yearIndex,
  fmt,
}: {
  line: ProjectionBreakdownLine;
  inactive?: boolean;
  isReal: boolean;
  year: number;
  yearIndex: number;
  fmt: (n: number) => string;
}) {
  const primaryVal = isReal ? line.realAmount : line.nominalAmount;
  const secondaryVal = isReal ? line.nominalAmount : line.realAmount;
  const showSecondary =
    !inactive && yearIndex > 0 && Math.abs(primaryVal - secondaryVal) >= 1;

  return (
    <div
      className={`px-4 py-3 flex items-start justify-between gap-3 ${
        inactive ? "opacity-60" : ""
      }`}
    >
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
          {line.label}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          <span>{line.sourceLabel}</span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
          <span className="font-mono tabular-nums">{line.formulaText}</span>
        </p>
      </div>

      <div className="text-right shrink-0">
        {inactive ? (
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {line.statusNote ?? "$0"}
          </span>
        ) : (
          <>
            <p className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {fmt(primaryVal)}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
              {showSecondary
                ? `${isReal ? `${year} $` : "Today's $"}: ${fmt(secondaryVal)}`
                : `Base: ${fmt(line.baseAmount)}`}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function getDrawerSubtitle(
  breakdown: ProjectionYearBreakdown,
  isReal: boolean,
) {
  return (
    <>
      <span>
        {breakdown.isRetired ? "Retirement phase" : "Accumulation phase"}
      </span>
      <span aria-hidden="true">·</span>
      <span>{isReal ? "Today's Dollars" : "Future Nominal Dollars"}</span>
      <span aria-hidden="true">·</span>
      <span className="font-mono tabular-nums">
        {breakdown.yearIndex === 0
          ? "Base year (yr 0)"
          : `${breakdown.inflationFactor.toFixed(3)}× inflation (${breakdown.inflationRatePct.toFixed(1)}%/yr × ${breakdown.yearIndex}y)`}
      </span>
    </>
  );
}

function DrillDownSummaryBand({
  metric,
  breakdown,
  isReal,
  incomeTabTotal,
  expensesTabTotal,
  displayTotal,
  alternateTotal,
  displayBaseTotal,
  displayEventsTotal,
  displayTax,
  onSelectMetric,
  fmt,
}: {
  metric: ProjectionDrillDownMetric;
  breakdown: ProjectionYearBreakdown;
  isReal: boolean;
  incomeTabTotal: number;
  expensesTabTotal: number;
  displayTotal: number;
  alternateTotal: number;
  displayBaseTotal: number;
  displayEventsTotal: number;
  displayTax: number;
  onSelectMetric: (metric: ProjectionDrillDownMetric) => void;
  fmt: (n: number) => string;
}) {
  const tabClass = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
      active
        ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs"
        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
    }`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Calculation metric"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={metric === "income"}
            onClick={() => onSelectMetric("income")}
            className={tabClass(metric === "income")}
          >
            Income ·{" "}
            <span className="font-mono tabular-nums">
              {fmt(incomeTabTotal)}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metric === "expenses"}
            onClick={() => onSelectMetric("expenses")}
            className={tabClass(metric === "expenses")}
          >
            Expenses ·{" "}
            <span className="font-mono tabular-nums">
              {fmt(expensesTabTotal)}
            </span>
          </button>
        </div>

        <div className="text-right">
          <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50">
            {fmt(displayTotal)}
          </p>
          {breakdown.yearIndex > 0 && (
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {isReal
                ? `${breakdown.year} $: ${fmt(alternateTotal)}`
                : `Today's $: ${fmt(alternateTotal)}`}
            </p>
          )}
        </div>
      </div>

      <div className="px-3 py-2 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {metric === "income" ? "Base / Employment" : "Baseline Spending"}:{" "}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {fmt(displayBaseTotal)}
            </strong>{" "}
            + {metric === "income" ? "Pensions & Events" : "Expense Events"}:{" "}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {fmt(displayEventsTotal)}
            </strong>
            {metric === "expenses" && (
              <>
                {" "}
                + Tax ({breakdown.expenses.retirementTaxRatePct.toFixed(1)}%):{" "}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {fmt(displayTax)}
                </strong>
              </>
            )}
          </span>
          {metric === "expenses" &&
            breakdown.isRetired &&
            !breakdown.expenses.hasOverride && (
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Ratio: {breakdown.expenses.appliedRatioPct}%
              </span>
            )}
        </div>
        {metric === "expenses" && breakdown.yearIndex > 0 && (
          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Inflation compounding: {fmt(breakdown.expenses.totalReal)} ×{" "}
            {breakdown.inflationFactor.toFixed(3)}× (
            {breakdown.inflationRatePct.toFixed(1)}%/yr) ={" "}
            <span className="text-slate-800 dark:text-slate-200 font-medium">
              {fmt(breakdown.expenses.totalNominal)}
            </span>
            {isReal
              ? ` → ${fmt(breakdown.expenses.totalReal)} in today's $`
              : ""}
          </p>
        )}
      </div>
    </>
  );
}

function DrillDownTaxSection({
  breakdown,
  isReal,
  displayTax,
  fmt,
}: {
  breakdown: ProjectionYearBreakdown;
  isReal: boolean;
  displayTax: number;
  fmt: (n: number) => string;
}) {
  const showAlternate =
    breakdown.yearIndex > 0 &&
    Math.abs(breakdown.expenses.taxNominal - breakdown.expenses.taxReal) >= 1;

  return (
    <div>
      <div className="px-4 py-2 bg-slate-50/60 dark:bg-slate-900/30 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        <span>Calculated Tax</span>
        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {fmt(displayTax)}
        </span>
      </div>
      <div className="px-4 py-3 flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
            Tax (Withdrawal Tax Drag)
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            <span>Assumptions</span>
            <span aria-hidden="true" className="mx-1.5">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {breakdown.expenses.retirementTaxRatePct.toFixed(1)}% ×{" "}
              {fmt(
                isReal
                  ? breakdown.expenses.taxableBaseReal
                  : breakdown.expenses.taxableBaseNominal,
              )}{" "}
              ({getTaxBaseModeShortLabel(breakdown.expenses.taxBaseMode)})
            </span>
            {breakdown.expenses.taxIncomeSplittingEnabled && (
              <>
                <span aria-hidden="true" className="mx-1.5">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  Split {breakdown.expenses.taxSplitPrimaryPct ?? 50}/
                  {breakdown.expenses.taxSplitSpousePct ?? 50} (
                  {(breakdown.expenses.taxPrimaryRatePct ?? 0).toFixed(1)}% /{" "}
                  {(breakdown.expenses.taxSpouseRatePct ?? 0).toFixed(1)}%)
                </span>
              </>
            )}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
            {fmt(displayTax)}
          </p>
          {showAlternate && (
            <p className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
              {isReal
                ? `${breakdown.year} $: ${fmt(breakdown.expenses.taxNominal)}`
                : `Today's $: ${fmt(breakdown.expenses.taxReal)}`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DrillDownFooter({
  row,
  metric,
  breakdown,
  onClose,
  onEditYearOverride,
  onGoToIncome,
  onGoToExpenses,
}: {
  row: FireProjectionRow;
  metric: ProjectionDrillDownMetric;
  breakdown: ProjectionYearBreakdown;
  onClose: () => void;
  onEditYearOverride: (row: FireProjectionRow) => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onEditYearOverride(row);
          }}
          className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
        >
          <Edit3 className="w-3.5 h-3.5" />
          Customize {breakdown.year}
        </button>

        {metric === "income" && onGoToIncome && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToIncome(breakdown.isRetired ? "pensions" : "employment");
            }}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-blue-600 dark:text-blue-400 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {breakdown.isRetired ? "Edit Pensions" : "Edit Income Worksheet"}
          </button>
        )}

        {metric === "expenses" && onGoToExpenses && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToExpenses();
            }}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-blue-600 dark:text-blue-400 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Edit Expense Worksheet
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        className={`ml-auto ${MODAL_PRIMARY_BTN} whitespace-nowrap`}
      >
        Done
      </button>
    </>
  );
}

function DrillDownLinesSection({
  title,
  headerValue,
  emptyMessage,
  lines,
  inactive = false,
  isReal,
  year,
  yearIndex,
  fmt,
}: {
  title: string;
  headerValue: string;
  emptyMessage?: string;
  lines: ProjectionBreakdownLine[];
  inactive?: boolean;
  isReal: boolean;
  year: number;
  yearIndex: number;
  fmt: (n: number) => string;
}) {
  return (
    <div>
      <div className="px-4 py-2 bg-slate-50/60 dark:bg-slate-900/30 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        <span>{title}</span>
        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {headerValue}
        </span>
      </div>

      {lines.length === 0 && emptyMessage ? (
        <div className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
          {emptyMessage}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {lines.map((line) => (
            <BreakdownLineRow
              key={line.id}
              line={line}
              inactive={inactive}
              isReal={isReal}
              year={year}
              yearIndex={yearIndex}
              fmt={fmt}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function computeDrillDownDisplayValues(
  metric: ProjectionDrillDownMetric,
  breakdown: ProjectionYearBreakdown,
  isReal: boolean,
) {
  const section = metric === "income" ? breakdown.income : breakdown.expenses;
  const displayTotal = isReal ? section.totalReal : section.totalNominal;
  const alternateTotal = isReal ? section.totalNominal : section.totalReal;
  const displayBaseTotal = isReal
    ? section.baseTotalReal
    : section.baseTotalNominal;
  const displayEventsTotal = isReal
    ? section.eventsTotalReal
    : section.eventsTotalNominal;
  const displayTax = isReal
    ? breakdown.expenses.taxReal
    : breakdown.expenses.taxNominal;
  const incomeTabTotal = isReal
    ? breakdown.income.totalReal
    : breakdown.income.totalNominal;
  const expensesTabTotal = isReal
    ? breakdown.expenses.totalReal
    : breakdown.expenses.totalNominal;

  const baseEmptyMsg =
    metric === "income" && breakdown.isRetired
      ? "No earned employment income during retirement phase."
      : `No active base ${metric} items for ${breakdown.year}.`;
  const eventEmptyMsg =
    metric === "income"
      ? `No active pensions or income life events at age ${breakdown.age}.`
      : `No additional expense life events at age ${breakdown.age}.`;
  const ageText =
    breakdown.spouseAge !== null
      ? `Ages ${breakdown.age} & ${breakdown.spouseAge}`
      : `Age ${breakdown.age}`;

  return {
    section,
    displayTotal,
    alternateTotal,
    displayBaseTotal,
    displayEventsTotal,
    displayTax,
    incomeTabTotal,
    expensesTabTotal,
    baseEmptyMsg,
    eventEmptyMsg,
    ageText,
  };
}

export function FireProjectionDrillDownSheet({
  row,
  metric,
  breakdown,
  isReal,
  currency,
  canPrevYear,
  canNextYear,
  onStepYear,
  onSelectMetric,
  onClose,
  onEditYearOverride,
  onGoToIncome,
  onGoToExpenses,
}: FireProjectionDrillDownSheetProps) {
  useEffect(() => {
    if (!row) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && canPrevYear) {
        onStepYear(-1);
      } else if (e.key === "ArrowRight" && canNextYear) {
        onStepYear(1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canNextYear, canPrevYear, onStepYear, row]);

  if (!row || !breakdown) return null;

  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });
  const {
    section,
    displayTotal,
    alternateTotal,
    displayBaseTotal,
    displayEventsTotal,
    displayTax,
    incomeTabTotal,
    expensesTabTotal,
    baseEmptyMsg,
    eventEmptyMsg,
    ageText,
  } = computeDrillDownDisplayValues(metric, breakdown, isReal);

  return (
    <SideDrawer
      open
      titleId="fire-drilldown-title"
      title={`${metric === "income" ? "Income Calculation" : "Expenses Calculation"} · ${breakdown.year} (${ageText})`}
      subtitle={getDrawerSubtitle(breakdown, isReal)}
      onClose={onClose}
      closeLabel="Close calculation breakdown"
      stepControls={{
        canPrev: canPrevYear,
        canNext: canNextYear,
        onPrev: () => onStepYear(-1),
        onNext: () => onStepYear(1),
        prevLabel: "Previous projection year",
        nextLabel: "Next projection year",
      }}
      summaryStripClassName="px-4 sm:px-5 py-3 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0"
      summaryStrip={
        <DrillDownSummaryBand
          metric={metric}
          breakdown={breakdown}
          isReal={isReal}
          incomeTabTotal={incomeTabTotal}
          expensesTabTotal={expensesTabTotal}
          displayTotal={displayTotal}
          alternateTotal={alternateTotal}
          displayBaseTotal={displayBaseTotal}
          displayEventsTotal={displayEventsTotal}
          displayTax={displayTax}
          onSelectMetric={onSelectMetric}
          fmt={fmt}
        />
      }
      footer={
        <DrillDownFooter
          row={row}
          metric={metric}
          breakdown={breakdown}
          onClose={onClose}
          onEditYearOverride={onEditYearOverride}
          onGoToIncome={onGoToIncome}
          onGoToExpenses={onGoToExpenses}
        />
      }
    >
      <DrillDownLinesSection
        title={getBaseSectionLabel(metric, breakdown)}
        headerValue={fmt(displayBaseTotal)}
        emptyMessage={baseEmptyMsg}
        lines={section.baseLines}
        isReal={isReal}
        year={breakdown.year}
        yearIndex={breakdown.yearIndex}
        fmt={fmt}
      />

      {(metric === "income" || section.eventLines.length > 0) && (
        <DrillDownLinesSection
          title={
            metric === "income"
              ? "Active Pensions (CPP / OAS) & Life Events"
              : "Active Expense Life Events"
          }
          headerValue={fmt(displayEventsTotal)}
          emptyMessage={eventEmptyMsg}
          lines={section.eventLines}
          isReal={isReal}
          year={breakdown.year}
          yearIndex={breakdown.yearIndex}
          fmt={fmt}
        />
      )}

      {metric === "expenses" && (
        <DrillDownTaxSection
          breakdown={breakdown}
          isReal={isReal}
          displayTax={displayTax}
          fmt={fmt}
        />
      )}

      {section.inactiveLines.length > 0 && (
        <DrillDownLinesSection
          title={`Not Active in ${breakdown.year}`}
          headerValue={String(section.inactiveLines.length)}
          lines={section.inactiveLines}
          inactive
          isReal={isReal}
          year={breakdown.year}
          yearIndex={breakdown.yearIndex}
          fmt={fmt}
        />
      )}
    </SideDrawer>
  );
}
