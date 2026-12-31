import {
  ArrowDownRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  Percent,
  Plus,
  Receipt,
  Trash2,
} from "lucide-react";
import type {
  FireAnnualExpenseItem,
  FireAssumptions,
  FireExpenseWorksheet,
  FirePeriodicExpenseItem,
  FirePerson,
  FireTaxBracket,
} from "../types/fire";
import {
  type buildAnnualExpenseTimeline,
  type buildUpcomingPeriodicSchedule,
  computePeriodicLifetimeStats,
  type summarizeExpenseWorksheet,
} from "../utils/fireExpenseWorksheet";
import {
  type computeAnnualTax,
  getTaxBaseModeLabel,
  getTaxBaseModeShortLabel,
} from "../utils/fireTax";
import { type FireExpenseSubTab, getAssetUrl } from "../utils/urlRouting";
import { ExpenseTimelineChart } from "./ExpenseTimelineChart";
import { PersonBadge, PersonIcon } from "./PersonBadge";
import { WorksheetPieChart, type WorksheetPieSlice } from "./WorksheetPieChart";

type TimelinePoint = ReturnType<typeof buildAnnualExpenseTimeline>[number];
type WorksheetSummary = ReturnType<typeof summarizeExpenseWorksheet>;
type UpcomingSlot = ReturnType<typeof buildUpcomingPeriodicSchedule>[number];
type TaxCalcResult = ReturnType<typeof computeAnnualTax>;

function OverviewDeltaCell({
  delta,
  pctChange,
  fmt,
}: {
  delta: number | null;
  pctChange: number | null;
  fmt: (val: number) => string;
}) {
  if (delta === null || Math.abs(delta) < 0.5) {
    return <span className="text-slate-400 dark:text-slate-500">—</span>;
  }
  const tone =
    delta > 0
      ? "text-amber-700 dark:text-amber-400 font-medium"
      : "text-emerald-700 dark:text-emerald-400 font-medium";
  const signPrefix = delta > 0 ? `+${fmt(delta)}` : `-${fmt(Math.abs(delta))}`;
  const pctText =
    pctChange !== null
      ? `${pctChange > 0 ? `+${pctChange.toFixed(0)}` : pctChange.toFixed(0)}%`
      : null;

  return (
    <span className={tone}>
      {signPrefix}
      {pctText && (
        <span className="text-[10px] opacity-80 ml-1">({pctText})</span>
      )}
    </span>
  );
}

function OverviewTimelineRow({
  pt,
  prevTotal,
  currentYear,
  effectiveCurrentAge,
  spouseBirthYear,
  ageTooltip,
  householdPeople,
  primaryPerson,
  spousePerson,
  fmt,
  onDrilldown,
}: {
  pt: TimelinePoint;
  prevTotal: number | null;
  currentYear: number;
  effectiveCurrentAge: number;
  spouseBirthYear: number | null;
  ageTooltip: string;
  householdPeople: FirePerson[];
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  fmt: (val: number) => string;
  onDrilldown: (
    year: number,
    category: "total" | "regular" | "infrequent" | "tax",
  ) => void;
}) {
  const delta = prevTotal !== null ? pt.totalWithTax - prevTotal : null;
  const pctChange =
    delta !== null && prevTotal !== null && prevTotal > 0
      ? (delta / prevTotal) * 100
      : null;

  return (
    <tr className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <td className="py-2 pl-4 pr-3 whitespace-nowrap">
        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
          {pt.year}
        </span>
        <span
          title={ageTooltip}
          className="ml-1.5 inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500"
        >
          <span className="inline-flex items-center gap-0.5">
            <PersonIcon
              person={primaryPerson}
              people={householdPeople}
              className="w-3 h-3 shrink-0"
              showJointIcon={false}
            />
            <span>
              {Math.max(0, effectiveCurrentAge + (pt.year - currentYear))}
            </span>
          </span>
          {spouseBirthYear !== null && (
            <span className="inline-flex items-center gap-0.5">
              <span
                className="text-slate-300 dark:text-slate-600"
                aria-hidden="true"
              >
                /
              </span>
              <PersonIcon
                person={spousePerson}
                people={householdPeople}
                className="w-3 h-3 shrink-0"
                showJointIcon={false}
              />
              <span>{Math.max(0, pt.year - spouseBirthYear)}</span>
            </span>
          )}
        </span>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={() => onDrilldown(pt.year, "regular")}
          aria-label={`View regular expenses for ${pt.year}`}
          className="font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
        >
          {fmt(pt.regularTotal)}
        </button>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={() => onDrilldown(pt.year, "infrequent")}
          aria-label={`View infrequent expenses for ${pt.year}`}
          className={`font-mono tabular-nums hover:underline underline-offset-2 cursor-pointer ${
            pt.infrequentTotal > 0
              ? "text-blue-700 dark:text-blue-400 font-medium hover:text-blue-800 dark:hover:text-blue-300"
              : "text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
          }`}
        >
          {fmt(pt.infrequentTotal)}
        </button>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={() => onDrilldown(pt.year, "tax")}
          aria-label={`View income tax details for ${pt.year}`}
          className="font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
        >
          {fmt(pt.taxTotal)}
        </button>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap bg-slate-50/80 dark:bg-slate-800/35 group-hover:bg-blue-50/50 dark:group-hover:bg-blue-950/25 border-l border-slate-200/80 dark:border-slate-800 transition-colors">
        <button
          type="button"
          onClick={() => onDrilldown(pt.year, "total")}
          aria-label={`View total annual expense breakdown for ${pt.year}`}
          className="font-mono tabular-nums font-bold text-slate-950 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
        >
          {fmt(pt.totalWithTax)}
        </button>
      </td>
      <td className="py-2 pl-3 pr-4 text-right whitespace-nowrap font-mono tabular-nums text-[11px]">
        <OverviewDeltaCell delta={delta} pctChange={pctChange} fmt={fmt} />
      </td>
    </tr>
  );
}

export function FireExpenseOverviewTab({
  worksheet,
  currency,
  assumptions,
  currentAnnualIncome,
  withdrawalTaxRatePct,
  fullHorizonYears,
  currentYear,
  effectiveCurrentAge,
  spouseBirthYear,
  ageTooltip,
  householdPeople,
  primaryPerson,
  spousePerson,
  expensePieSlices,
  piePreTaxTotal,
  pieTaxAmount,
  showAmortizedInfrequent,
  overviewTimeline,
  fmt,
  onToggleShowAmortized,
  onSelectPieSlice,
  onDrilldown,
}: {
  worksheet: FireExpenseWorksheet;
  currency: string;
  assumptions: FireAssumptions;
  currentAnnualIncome: number;
  withdrawalTaxRatePct: number;
  fullHorizonYears: number;
  currentYear: number;
  effectiveCurrentAge: number;
  spouseBirthYear: number | null;
  ageTooltip: string;
  householdPeople: FirePerson[];
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  expensePieSlices: WorksheetPieSlice[];
  piePreTaxTotal: number;
  pieTaxAmount: number;
  showAmortizedInfrequent: boolean;
  overviewTimeline: TimelinePoint[];
  fmt: (val: number) => string;
  onToggleShowAmortized: (next: boolean) => void;
  onSelectPieSlice: (slice: WorksheetPieSlice) => void;
  onDrilldown: (
    year: number,
    category: "total" | "regular" | "infrequent" | "tax",
  ) => void;
}) {
  return (
    <div className="space-y-4">
      <WorksheetPieChart
        title="Annual Expense Breakdown"
        subtitle={
          showAmortizedInfrequent
            ? "Each slice represents one active regular expense, amortized infrequent item, or estimated income tax — click a slice to inspect"
            : "Each slice represents one active regular expense or estimated income tax — click a slice to inspect"
        }
        slices={expensePieSlices}
        currency={currency}
        emptyText={
          showAmortizedInfrequent
            ? "No active annual expenses, infrequent items, or income tax configured yet."
            : "No active regular annual expenses or income tax configured yet."
        }
        palette="expense"
        headerRight={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showAmortizedInfrequent}
                onChange={(e) => onToggleShowAmortized(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500/30 cursor-pointer"
              />
              <span>Show amortized infrequent</span>
            </label>
            <span className="font-mono tabular-nums">
              Pre-tax {fmt(piePreTaxTotal)} + Income Tax {fmt(pieTaxAmount)}
            </span>
          </div>
        }
        onSelectSlice={onSelectPieSlice}
      />
      <ExpenseTimelineChart
        worksheet={worksheet}
        taxRatePct={withdrawalTaxRatePct}
        assumptions={assumptions}
        annualIncome={currentAnnualIncome}
        currency={currency}
        fullHorizonYears={fullHorizonYears}
        onSelectYear={(year) => onDrilldown(year, "total")}
      />

      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Projected Annual Expenses by Year
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any amount to drill down into itemized expenses or tax
              details for that year
            </p>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {overviewTimeline.length} year
            {overviewTimeline.length === 1 ? "" : "s"} · Today&apos;s dollars
          </span>
        </div>

        <div className="max-h-[440px] overflow-auto thin-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pl-4 pr-3 font-medium">Year</th>
                <th className="py-2.5 px-3 font-medium text-right">Regular</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Infrequent
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Income Tax
                </th>
                <th className="py-2.5 px-3 font-semibold text-right bg-slate-100/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 border-l border-slate-200 dark:border-slate-700/80">
                  Annual Total
                </th>
                <th className="py-2.5 pl-3 pr-4 font-medium text-right">
                  vs Prev Yr
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {overviewTimeline.map((pt, idx) => (
                <OverviewTimelineRow
                  key={pt.year}
                  pt={pt}
                  prevTotal={
                    idx > 0 ? overviewTimeline[idx - 1].totalWithTax : null
                  }
                  currentYear={currentYear}
                  effectiveCurrentAge={effectiveCurrentAge}
                  spouseBirthYear={spouseBirthYear}
                  ageTooltip={ageTooltip}
                  householdPeople={householdPeople}
                  primaryPerson={primaryPerson}
                  spousePerson={spousePerson}
                  fmt={fmt}
                  onDrilldown={onDrilldown}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ExpenseSortToggle({
  ariaLabel,
  mode,
  onChange,
}: {
  ariaLabel: string;
  mode: "amount" | "alpha";
  onChange: (next: "amount" | "alpha") => void;
}) {
  return (
    <fieldset
      aria-label={ariaLabel}
      className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 m-0"
    >
      <button
        type="button"
        onClick={() => onChange("amount")}
        className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
          mode === "amount"
            ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
            : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
        }`}
      >
        Largest
      </button>
      <button
        type="button"
        onClick={() => onChange("alpha")}
        className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
          mode === "alpha"
            ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
            : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
        }`}
      >
        A–Z
      </button>
    </fieldset>
  );
}

function AnnualExpenseRow({
  item,
  fmt,
  onEdit,
  onMoveToPeriodic,
  onDelete,
}: {
  item: FireAnnualExpenseItem;
  fmt: (val: number) => string;
  onEdit: (item: FireAnnualExpenseItem) => void;
  onMoveToPeriodic: (item: FireAnnualExpenseItem) => void;
  onDelete: (id: string) => void;
}) {
  const diff = item.projectedAnnualAmount - item.historical12mAmount;
  const diffClass =
    Math.abs(diff) < 1
      ? "text-slate-400 dark:text-slate-500"
      : diff > 0
        ? "text-amber-700 dark:text-amber-400"
        : "text-emerald-700 dark:text-emerald-400";

  return (
    <div className="relative px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`Edit ${item.name}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none flex items-start gap-3 min-w-0 flex-1">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
              {item.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Prev 12 mo: {fmt(item.historical12mAmount)}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-mono tabular-nums ${diffClass}`}>
              {Math.abs(diff) < 1
                ? "Matches 12m"
                : `${diff > 0 ? "+" : ""}${fmt(diff)} vs 12m`}
            </span>
            {item.notes && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[240px]">{item.notes}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="relative flex items-center gap-3 shrink-0 pointer-events-none">
        <div className="text-right">
          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
            {fmt(item.projectedAnnualAmount)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            / year
          </p>
        </div>

        <div className="relative z-10 pointer-events-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoveToPeriodic(item);
            }}
            title="Move to Infrequent Expenses"
            aria-label={`Move ${item.name} to infrequent expenses`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
          >
            <ArrowDownRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(item);
            }}
            aria-label={`Edit ${item.name}`}
            title={`Edit ${item.name}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id);
            }}
            aria-label={`Delete ${item.name}`}
            title={`Delete ${item.name}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function FireExpenseRegularTab({
  annualItems,
  sortedAnnualItems,
  summary,
  hasExpenseCategories,
  expenseSortMode,
  fmt,
  onSelectSubTab,
  onChangeSortMode,
  onOpenCompareModal,
  onAddAnnual,
  onSyncFromCashflow,
  onEditAnnual,
  onMoveToPeriodic,
  onDeleteAnnual,
}: {
  annualItems: FireAnnualExpenseItem[];
  sortedAnnualItems: FireAnnualExpenseItem[];
  summary: WorksheetSummary;
  hasExpenseCategories: boolean;
  expenseSortMode: "amount" | "alpha";
  fmt: (val: number) => string;
  onSelectSubTab: (tab: FireExpenseSubTab) => void;
  onChangeSortMode: (mode: "amount" | "alpha") => void;
  onOpenCompareModal: () => void;
  onAddAnnual: () => void;
  onSyncFromCashflow: () => void;
  onEditAnnual: (item: FireAnnualExpenseItem) => void;
  onMoveToPeriodic: (item: FireAnnualExpenseItem) => void;
  onDeleteAnnual: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Regular Annual Expenses
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click an item to edit or move to{" "}
            <button
              type="button"
              onClick={() => onSelectSubTab("infrequent")}
              className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Infrequent
            </button>
            .
          </span>
        </div>

        <fieldset
          aria-label="Annual expense actions"
          className="inline-flex flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0 m-0"
        >
          {hasExpenseCategories && (
            <button
              type="button"
              onClick={onOpenCompareModal}
              className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <img
                src={getAssetUrl("assets/clear-cashflow-logo.png")}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-3.5 h-3.5 object-contain shrink-0"
              />
              <span>Compare to Actuals</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddAnnual}
            className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ml-0.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Annual Expense
          </button>
        </fieldset>
      </div>

      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Annual Categories
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {annualItems.length}
            </span>
          </div>
          {annualItems.length > 1 && (
            <ExpenseSortToggle
              ariaLabel="Sort regular annual expenses"
              mode={expenseSortMode}
              onChange={onChangeSortMode}
            />
          )}
        </div>

        {annualItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No annual expense items yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {hasExpenseCategories
                  ? "Add regular annual expense items manually, or sync top-level categories and 12-month spending from ClearCashflow."
                  : "Add regular annual expense items manually to model your baseline household spending."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onAddAnnual}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Annual Expense
              </button>
              {hasExpenseCategories && (
                <button
                  type="button"
                  onClick={onSyncFromCashflow}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <img
                    src={getAssetUrl("assets/clear-cashflow-logo.png")}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 object-contain shrink-0"
                  />
                  <span>Sync from ClearCashflow</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sortedAnnualItems.map((item) => (
                <AnnualExpenseRow
                  key={item.id}
                  item={item}
                  fmt={fmt}
                  onEdit={onEditAnnual}
                  onMoveToPeriodic={onMoveToPeriodic}
                  onDelete={onDeleteAnnual}
                />
              ))}
            </div>

            <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>
                Total Regular Annual Expenses ({summary.activeAnnualCount}{" "}
                active)
              </span>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-slate-500 dark:text-slate-400 font-normal">
                  12m Actuals: {fmt(summary.historical12mTotal)}
                </span>
                <span>
                  Projected: {fmt(summary.annualRecurringProjectedTotal)}/yr
                </span>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function PeriodicExpenseRow({
  item,
  currentYear,
  fullHorizonYears,
  fmt,
  onEdit,
  onDelete,
}: {
  item: FirePeriodicExpenseItem;
  currentYear: number;
  fullHorizonYears: number;
  fmt: (val: number) => string;
  onEdit: (item: FirePeriodicExpenseItem) => void;
  onDelete: (id: string) => void;
}) {
  const stats = computePeriodicLifetimeStats(item, {
    currentYear,
    lifespanYears: fullHorizonYears,
  });

  return (
    <div className="relative px-3.5 sm:px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`Edit ${item.name}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1 space-y-1 sm:space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                {item.name}
              </span>
            </div>

            <div className="relative z-10 pointer-events-auto flex sm:hidden items-center gap-0.5 shrink-0 -mr-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(item);
                }}
                aria-label={`Edit ${item.name}`}
                title={`Edit ${item.name}`}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item.id);
                }}
                aria-label={`Delete ${item.name}`}
                title={`Delete ${item.name}`}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="pl-[22px] sm:pl-0 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {stats.isRecurring ? (
              <>
                <span>
                  Every {item.frequencyYears} yr
                  {item.frequencyYears === 1 ? "" : "s"}
                </span>
                <span aria-hidden="true">·</span>
                <span>Starts {item.startingYear}</span>
                <span aria-hidden="true">·</span>
                <span>{stats.occurrencesInLifespan}×</span>
                {item.endYear != null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Until {Math.round(item.endYear)}</span>
                  </>
                )}
              </>
            ) : (
              <span>One-time · {item.startingYear}</span>
            )}
            <span aria-hidden="true">·</span>
            <span>Cost: {fmt(item.estimatedCost)}</span>
            {item.notes && (
              <span className="hidden sm:inline-flex items-center gap-2 min-w-0">
                <span aria-hidden="true">·</span>
                <span className="font-sans truncate max-w-[220px]">
                  {item.notes}
                </span>
              </span>
            )}
          </div>

          {item.notes && (
            <p className="sm:hidden pl-[22px] text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
              {item.notes}
            </p>
          )}
        </div>

        <div className="pl-[22px] sm:pl-0 pt-1.5 sm:pt-0 mt-0.5 sm:mt-0 border-t border-slate-100 dark:border-slate-800/70 sm:border-t-0 flex items-baseline justify-between sm:justify-end sm:items-center gap-3 shrink-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 w-full sm:w-auto sm:block sm:text-right">
            <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-blue-600 dark:text-blue-400">
              {fmt(stats.annualAmortized)}/yr
            </p>
            <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              Lifetime: {fmt(stats.lifetimeCost)} · {stats.amortizedYears} yrs
            </p>
          </div>

          <div className="relative z-10 pointer-events-auto hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(item);
              }}
              aria-label={`Edit ${item.name}`}
              title={`Edit ${item.name}`}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(item.id);
              }}
              aria-label={`Delete ${item.name}`}
              title={`Delete ${item.name}`}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FireExpenseInfrequentTab({
  periodicItems,
  sortedPeriodicItems,
  summary,
  upcomingSchedule,
  currentYear,
  fullHorizonYears,
  showInfrequentInfo,
  expenseSortMode,
  fmt,
  onToggleInfo,
  onChangeSortMode,
  onAddPeriodic,
  onEditPeriodic,
  onDeletePeriodic,
}: {
  periodicItems: FirePeriodicExpenseItem[];
  sortedPeriodicItems: FirePeriodicExpenseItem[];
  summary: WorksheetSummary;
  upcomingSchedule: UpcomingSlot[];
  currentYear: number;
  fullHorizonYears: number;
  showInfrequentInfo: boolean;
  expenseSortMode: "amount" | "alpha";
  fmt: (val: number) => string;
  onToggleInfo: () => void;
  onChangeSortMode: (mode: "amount" | "alpha") => void;
  onAddPeriodic: () => void;
  onEditPeriodic: (item: FirePeriodicExpenseItem) => void;
  onDeletePeriodic: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
              Infrequent Expenses
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Multi-year costs amortized into an annual reserve.{" "}
              <button
                type="button"
                onClick={onToggleInfo}
                aria-expanded={showInfrequentInfo}
                className="inline-flex items-center gap-0.5 font-medium text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
              >
                <span>How this works</span>
                {showInfrequentInfo ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            </span>
          </div>

          <button
            type="button"
            onClick={onAddPeriodic}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Infrequent Expense
          </button>
        </div>
        {showInfrequentInfo && (
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2 leading-relaxed max-w-2xl">
            Track one-time or recurring multi-year outlays (such as vehicles,
            home maintenance, or major trips). Recurring items are divided by
            their cycle length to estimate the annual reserve needed alongside
            your regular spending.
          </p>
        )}
      </div>

      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Infrequent Items
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {periodicItems.length}
            </span>
          </div>
          {periodicItems.length > 1 && (
            <ExpenseSortToggle
              ariaLabel="Sort infrequent expenses"
              mode={expenseSortMode}
              onChange={onChangeSortMode}
            />
          )}
        </div>

        {periodicItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No infrequent expenses added yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add lumpy multi-year purchases like car replacements, roof
                repairs, or major vacations to calculate their annualized cost.
              </p>
            </div>
            <button
              type="button"
              onClick={onAddPeriodic}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Infrequent Expense
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sortedPeriodicItems.map((item) => (
                <PeriodicExpenseRow
                  key={item.id}
                  item={item}
                  currentYear={currentYear}
                  fullHorizonYears={fullHorizonYears}
                  fmt={fmt}
                  onEdit={onEditPeriodic}
                  onDelete={onDeletePeriodic}
                />
              ))}
            </div>

            <div className="px-3.5 sm:px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>
                Calculated Annual Amortized Amount (
                {summary.activePeriodicCount} active · over{" "}
                {summary.lifespanYears} yrs)
              </span>
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-x-4 gap-y-0.5 font-mono tabular-nums">
                <span className="text-slate-500 dark:text-slate-400 font-normal">
                  Lifetime Total: {fmt(summary.periodicLifetimeTotal)}
                </span>
                <span className="text-blue-700 dark:text-blue-400">
                  {fmt(summary.periodicAnnualAmortizedTotal)}/yr
                </span>
              </div>
            </div>
          </>
        )}

        {upcomingSchedule.length > 0 && (
          <div className="px-3.5 sm:px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13191D]/60 space-y-2 text-xs">
            <span className="block font-semibold text-slate-700 dark:text-slate-200">
              Upcoming Scheduled Years
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5">
              {upcomingSchedule.slice(0, 6).map((slot) => (
                <div
                  key={slot.year}
                  className="flex items-baseline justify-between gap-2 min-w-0 text-slate-600 dark:text-slate-300"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                      {slot.year}
                    </span>{" "}
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      ({slot.labels.join(", ")})
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                    {fmt(slot.total)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function FireExpenseTaxTab({
  activeTaxCalc,
  calculatedAnnualTax,
  withdrawalTaxRatePct,
  currentAnnualIncome,
  combinedAnnualExpenses,
  normalizedSavedBrackets,
  showTaxInfo,
  householdPeople,
  primaryPerson,
  spousePerson,
  primaryPersonName,
  spousePersonName,
  fmt,
  onSelectSubTab,
  onToggleTaxInfo,
  onOpenTaxModal,
}: {
  activeTaxCalc: TaxCalcResult;
  calculatedAnnualTax: number;
  withdrawalTaxRatePct: number;
  currentAnnualIncome: number;
  combinedAnnualExpenses: number;
  normalizedSavedBrackets: FireTaxBracket[];
  showTaxInfo: boolean;
  householdPeople: FirePerson[];
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  primaryPersonName: string;
  spousePersonName: string | null;
  fmt: (val: number) => string;
  onSelectSubTab: (tab: FireExpenseSubTab) => void;
  onToggleTaxInfo: () => void;
  onOpenTaxModal: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-2 min-w-0">
        <div className="space-y-0.5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Income Tax
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Set a fixed annual tax or an average tax rate applied to{" "}
            <button
              type="button"
              onClick={() => onSelectSubTab("regular")}
              className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              expenses
            </button>
            .{" "}
            <button
              type="button"
              onClick={onToggleTaxInfo}
              aria-expanded={showTaxInfo}
              className="inline-flex items-center gap-0.5 font-medium text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
            >
              <span>Tax estimate help</span>
              {showTaxInfo ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </p>
        </div>
        {showTaxInfo && (
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2 leading-relaxed max-w-2xl">
            Your annual income tax can be entered as a fixed dollar amount or as
            an average tax drag percentage applied to your total annual expenses
            (regular plus infrequent). For a quick estimate in Canada, try the{" "}
            <a
              href="https://www.wealthsimple.com/en-ca/tool/tax-calculator"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              <span>WealthSimple Income Tax Calculator</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
            .
          </p>
        )}
      </div>

      <section className="relative bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
        <button
          type="button"
          onClick={onOpenTaxModal}
          aria-label="Edit Income Tax Settings"
          className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
        />
        <div className="relative pointer-events-none px-4 sm:px-5 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Percent className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Calculated Annual Income Tax</span>
            </div>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-mono tabular-nums font-bold text-2xl sm:text-[28px] leading-tight tracking-tight text-slate-950 dark:text-white">
                {fmt(calculatedAnnualTax)}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                / year
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {activeTaxCalc.incomeSplittingEnabled ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <PersonBadge
                      person={primaryPerson}
                      people={householdPeople}
                      iconClassName="w-3 h-3 shrink-0"
                      className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                    >
                      {primaryPersonName}
                    </PersonBadge>
                    <span>
                      ({activeTaxCalc.primarySplitPct}%):{" "}
                      {fmt(activeTaxCalc.primaryBaseReal)} ×{" "}
                      {activeTaxCalc.primaryRatePct.toFixed(1)}% ={" "}
                      {fmt(activeTaxCalc.primaryTaxReal)}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <PersonBadge
                      person={spousePerson}
                      people={householdPeople}
                      iconClassName="w-3 h-3 shrink-0"
                      className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                    >
                      {spousePersonName ?? "Spouse"}
                    </PersonBadge>
                    <span>
                      ({activeTaxCalc.spouseSplitPct}%):{" "}
                      {fmt(activeTaxCalc.spouseBaseReal)} ×{" "}
                      {activeTaxCalc.spouseRatePct.toFixed(1)}% ={" "}
                      {fmt(activeTaxCalc.spouseTaxReal)}
                    </span>
                  </span>
                </div>
              ) : (
                <>
                  {fmt(activeTaxCalc.taxableBaseReal)} ×{" "}
                  {withdrawalTaxRatePct.toFixed(1)}% ={" "}
                  {fmt(calculatedAnnualTax)} / yr
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTaxModal();
            }}
            aria-label="Edit Income Tax Settings"
            title="Edit Income Tax Settings"
            className="relative z-10 pointer-events-auto min-h-[32px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Edit</span>
          </button>
        </div>

        <div className="relative pointer-events-none border-t border-slate-100 dark:border-slate-800/90 px-4 sm:px-5 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5 bg-slate-50/50 dark:bg-[#13191D]/60">
          <div className="min-w-0 space-y-0.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tax Rate Method
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              {activeTaxCalc.isBracketed ? "Tax Brackets" : "Single Rate"}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {withdrawalTaxRatePct.toFixed(1)}%
              {activeTaxCalc.incomeSplittingEnabled
                ? ` blended · Split ${activeTaxCalc.primarySplitPct}/${activeTaxCalc.spouseSplitPct}`
                : " average rate"}
            </p>
          </div>

          <div className="min-w-0 space-y-0.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Applied To
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              {getTaxBaseModeLabel(activeTaxCalc.mode)}
            </p>
            {activeTaxCalc.mode === "higher_of_income_or_expenses" && (
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Income {fmt(currentAnnualIncome)} vs. Expenses{" "}
                {fmt(combinedAnnualExpenses)}
              </p>
            )}
          </div>

          <div className="min-w-0 space-y-0.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Taxable Base Used
            </p>
            <p className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {fmt(activeTaxCalc.taxableBaseReal)}
              <span className="font-sans font-normal text-[11px] text-slate-500 dark:text-slate-400">
                {" "}
                / yr
              </span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              From {getTaxBaseModeShortLabel(activeTaxCalc.mode)}
            </p>
          </div>
        </div>

        {activeTaxCalc.isBracketed && normalizedSavedBrackets.length > 0 && (
          <div className="relative pointer-events-none border-t border-slate-100 dark:border-slate-800/90 px-4 sm:px-5 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Configured Tax Brackets
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Active bracket highlighted
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-1.5 text-xs font-mono tabular-nums">
              {normalizedSavedBrackets.map((b, idx) => {
                const isActive = activeTaxCalc.incomeSplittingEnabled
                  ? activeTaxCalc.primaryMatchedBracket?.id === b.id ||
                    activeTaxCalc.spouseMatchedBracket?.id === b.id
                  : activeTaxCalc.matchedBracket?.id === b.id;
                const prevCap =
                  idx > 0 ? normalizedSavedBrackets[idx - 1].upToAmount : null;
                const rangeLabel =
                  b.upToAmount !== null
                    ? `≤ ${fmt(b.upToAmount)}`
                    : prevCap !== null
                      ? `> ${fmt(prevCap)}`
                      : "All amounts";
                return (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70 ${
                      isActive
                        ? "text-blue-700 dark:text-blue-400 font-semibold"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <span className="truncate">{rangeLabel}</span>
                    <span className="shrink-0">
                      {b.ratePct.toFixed(1)}%{isActive ? " · Active" : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
