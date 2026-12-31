import { CalendarClock, Pencil, Percent, Receipt } from "lucide-react";
import type {
  FireAnnualExpenseItem,
  FireExpenseWorksheet,
  FirePeriodicExpenseItem,
  FirePerson,
} from "../types/fire";
import {
  type buildAnnualExpenseTimeline,
  computePeriodicLifetimeStats,
  resolvePeriodicIsRecurring,
} from "../utils/fireExpenseWorksheet";
import {
  type computeAnnualTax,
  getTaxBaseModeLabel,
  getTaxBaseModeShortLabel,
} from "../utils/fireTax";
import type { FireExpenseSubTab } from "../utils/urlRouting";
import { FireSidePanel } from "./FireSidePanel";
import { PersonBadge } from "./PersonBadge";

export interface ExpenseOverviewDrilldownState {
  year: number;
  category: "total" | "regular" | "infrequent" | "tax";
  focusSliceId?: string;
}

type TimelinePoint = ReturnType<typeof buildAnnualExpenseTimeline>[number];
type TaxCalcResult = ReturnType<typeof computeAnnualTax>;

interface FireExpenseDrilldownPanelProps {
  drilldown: ExpenseOverviewDrilldownState;
  point: TimelinePoint;
  taxCalc: TaxCalcResult;
  overviewTimeline: TimelinePoint[];
  worksheet: FireExpenseWorksheet;
  currentYear: number;
  fullHorizonYears: number;
  currentAnnualIncome: number;
  piePreTaxTotal: number;
  pieTaxAmount: number;
  householdPeople: FirePerson[];
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  primaryPersonName: string;
  spousePersonName: string | null;
  ageTooltip: string;
  formatAgeLabelForYear: (year: number) => string;
  fmt: (val: number) => string;
  onChangeDrilldown: (
    updater: (
      prev: ExpenseOverviewDrilldownState | null,
    ) => ExpenseOverviewDrilldownState | null,
  ) => void;
  onClose: () => void;
  onSelectSubTab: (tab: FireExpenseSubTab) => void;
  onEditAnnual: (item: FireAnnualExpenseItem) => void;
  onEditPeriodic: (item: FirePeriodicExpenseItem) => void;
  onEditTax: () => void;
}

function FocusedAnnualCard({
  item,
  combinedPieTotal,
  fmt,
  onEdit,
}: {
  item: FireAnnualExpenseItem;
  combinedPieTotal: number;
  fmt: (val: number) => string;
  onEdit: () => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="flex items-center gap-1.5 min-w-0">
          <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            Regular Annual Expense
          </span>
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${item.name}`}
          title={`Edit ${item.name}`}
          className="min-w-[28px] min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-700 inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0"
        >
          <Pencil className="w-3 h-3" />
          <span>Edit</span>
        </button>
      </div>
      <div className="p-3.5 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            Projected Annual Amount
          </span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
            {fmt(item.projectedAnnualAmount)}/yr
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            Previous 12 Months
          </span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {fmt(item.historical12mAmount)}
          </span>
        </div>
        {combinedPieTotal > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              Share of Annual Total
            </span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
              {((item.projectedAnnualAmount / combinedPieTotal) * 100).toFixed(
                1,
              )}
              %
            </span>
          </div>
        )}
        {item.notes && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
              Notes
            </p>
            <p>{item.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function FocusedPeriodicCard({
  item,
  stats,
  fmt,
  onEdit,
}: {
  item: FirePeriodicExpenseItem;
  stats: ReturnType<typeof computePeriodicLifetimeStats>;
  fmt: (val: number) => string;
  onEdit: () => void;
}) {
  const scheduleText = stats.isRecurring
    ? `Every ${item.frequencyYears} yr${item.frequencyYears === 1 ? "" : "s"} · Starts ${item.startingYear} (${stats.occurrencesInLifespan}×)`
    : `One-time · ${item.startingYear}`;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="flex items-center gap-1.5 min-w-0">
          <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            Infrequent Expense
          </span>
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${item.name}`}
          title={`Edit ${item.name}`}
          className="min-w-[28px] min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-700 inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0"
        >
          <Pencil className="w-3 h-3" />
          <span>Edit</span>
        </button>
      </div>
      <div className="p-3.5 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            Amortized Annual Reserve
          </span>
          <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
            {fmt(stats.annualAmortized)}/yr
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            Lifetime Cost
          </span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {fmt(stats.lifetimeCost)} (over {stats.amortizedYears} yrs)
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            Single Occurrence Cost
          </span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {fmt(item.estimatedCost)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">Schedule</span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 text-right">
            {scheduleText}
          </span>
        </div>
        {item.notes && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
              Notes
            </p>
            <p>{item.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function RegularExpensesCard({
  items,
  regularTotal,
  fmt,
  onManage,
  onEditItem,
}: {
  items: FireAnnualExpenseItem[];
  regularTotal: number;
  fmt: (val: number) => string;
  onManage: () => void;
  onEditItem: (item: FireAnnualExpenseItem) => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="flex items-center gap-1.5">
          <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Regular Annual Expenses ({items.length})
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
            {fmt(regularTotal)}
          </span>
          <button
            type="button"
            onClick={onManage}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Manage
          </button>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
          No regular annual expenses with a projected amount greater than $0.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((item) => (
            <div
              key={item.id}
              className="px-3.5 py-2 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {item.name}
                </div>
                {item.notes && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {item.notes}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {fmt(item.projectedAnnualAmount)}
                </span>
                <button
                  type="button"
                  onClick={() => onEditItem(item)}
                  aria-label={`Edit ${item.name}`}
                  title={`Edit ${item.name}`}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function InfrequentExpensesCard({
  year,
  infrequentTotal,
  infrequentItems,
  periodicItems,
  fmt,
  onManage,
  onEditItem,
}: {
  year: number;
  infrequentTotal: number;
  infrequentItems: TimelinePoint["infrequentItems"];
  periodicItems: FirePeriodicExpenseItem[];
  fmt: (val: number) => string;
  onManage: () => void;
  onEditItem: (item: FirePeriodicExpenseItem) => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="flex items-center gap-1.5">
          <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Infrequent Expenses Occurring in {year} ({infrequentItems.length})
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
            {fmt(infrequentTotal)}
          </span>
          <button
            type="button"
            onClick={onManage}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Manage
          </button>
        </div>
      </div>
      {infrequentItems.length === 0 ? (
        <div className="px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
          No infrequent expenses scheduled to occur in {year}.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {infrequentItems.map((inf) => {
            const fullItem = periodicItems.find((p) => p.id === inf.id);
            const scheduleLine = fullItem
              ? `${
                  resolvePeriodicIsRecurring(fullItem)
                    ? `Every ${fullItem.frequencyYears} yr${fullItem.frequencyYears === 1 ? "" : "s"} · Starts ${fullItem.startingYear}`
                    : `One-time · ${fullItem.startingYear}`
                }${fullItem.notes ? ` · ${fullItem.notes}` : ""}`
              : null;
            return (
              <div
                key={inf.id}
                className="px-3.5 py-2 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {inf.name}
                  </div>
                  {scheduleLine && (
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {scheduleLine}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
                    {fmt(inf.amount)}
                  </span>
                  {fullItem && (
                    <button
                      type="button"
                      onClick={() => onEditItem(fullItem)}
                      aria-label={`Edit ${fullItem.name}`}
                      title={`Edit ${fullItem.name}`}
                      className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TaxCalculationCard({
  year,
  preTaxTotal,
  taxTotal,
  currentAnnualIncome,
  taxCalc,
  householdPeople,
  primaryPerson,
  spousePerson,
  primaryPersonName,
  spousePersonName,
  fmt,
  onEditTax,
}: {
  year: number;
  preTaxTotal: number;
  taxTotal: number;
  currentAnnualIncome: number;
  taxCalc: TaxCalcResult;
  householdPeople: FirePerson[];
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  primaryPersonName: string;
  spousePersonName: string | null;
  fmt: (val: number) => string;
  onEditTax: () => void;
}) {
  const rateLabel = taxCalc.incomeSplittingEnabled
    ? "Blended Effective Tax Rate"
    : taxCalc.isBracketed
      ? "Matched Bracket Avg Rate"
      : "Single Average Tax Rate";
  const bracketNote =
    !taxCalc.incomeSplittingEnabled && taxCalc.matchedBracket
      ? taxCalc.matchedBracket.upToAmount !== null
        ? `≤ ${fmt(taxCalc.matchedBracket.upToAmount)}`
        : "Top bracket"
      : null;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="flex items-center gap-1.5">
          <Percent className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Income Tax Calculation ({taxCalc.effectiveRatePct.toFixed(1)}%)
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
            {fmt(taxTotal)}
          </span>
          <button
            type="button"
            onClick={onEditTax}
            aria-label="Edit income tax settings"
            title="Edit tax settings"
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="p-3.5 space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
          <span>Apply Tax To</span>
          <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
            {getTaxBaseModeLabel(taxCalc.mode)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
          <span>Annual Income</span>
          <span className="font-mono tabular-nums">
            {fmt(currentAnnualIncome)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
          <span>Pre-tax Expenses ({year})</span>
          <span className="font-mono tabular-nums">{fmt(preTaxTotal)}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
          <span>Taxable Base ({getTaxBaseModeShortLabel(taxCalc.mode)})</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
            {fmt(taxCalc.taxableBaseReal)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
          <span>{rateLabel}</span>
          <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
            {taxCalc.effectiveRatePct.toFixed(1)}%
            {bracketNote && (
              <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                ({bracketNote})
              </span>
            )}
          </span>
        </div>
        {taxCalc.incomeSplittingEnabled && (
          <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <PersonBadge
                  person={primaryPerson}
                  people={householdPeople}
                  iconClassName="w-3 h-3 shrink-0"
                  className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                >
                  {primaryPersonName}
                </PersonBadge>
                <span className="truncate">
                  ({taxCalc.primarySplitPct}%): {fmt(taxCalc.primaryBaseReal)} ×{" "}
                  {taxCalc.primaryRatePct.toFixed(1)}%
                </span>
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                {fmt(taxCalc.primaryTaxReal)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <PersonBadge
                  person={spousePerson}
                  people={householdPeople}
                  iconClassName="w-3 h-3 shrink-0"
                  className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                >
                  {spousePersonName ?? "Spouse"}
                </PersonBadge>
                <span className="truncate">
                  ({taxCalc.spouseSplitPct}%): {fmt(taxCalc.spouseBaseReal)} ×{" "}
                  {taxCalc.spouseRatePct.toFixed(1)}%
                </span>
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                {fmt(taxCalc.spouseTaxReal)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function resolveDrilldownHeading(
  year: number,
  focusedAnnualItem: FireAnnualExpenseItem | null,
  focusedPeriodicItem: FirePeriodicExpenseItem | null,
  isFocusedTax: boolean,
) {
  if (focusedAnnualItem) {
    return {
      titleText: focusedAnnualItem.name,
      subtitleText: "Regular annual expense · Read-only breakdown",
    };
  }
  if (focusedPeriodicItem) {
    return {
      titleText: focusedPeriodicItem.name,
      subtitleText: "Infrequent amortized expense · Read-only breakdown",
    };
  }
  if (isFocusedTax) {
    return {
      titleText: "Estimated Income Tax",
      subtitleText: "Annual income tax estimate · Read-only breakdown",
    };
  }
  return {
    titleText: `${year} Expense Details`,
    subtitleText:
      "Itemized expenses and income tax breakdown in today's dollars",
  };
}

function resolveDrilldownMeta(
  drilldown: ExpenseOverviewDrilldownState,
  worksheet: FireExpenseWorksheet,
  year: number,
  currentYear: number,
  fullHorizonYears: number,
) {
  const focusSliceId = drilldown.focusSliceId;
  const focusedAnnualItem = focusSliceId?.startsWith("ann:")
    ? (worksheet.annualItems.find(
        (item) => item.id === focusSliceId.slice(4),
      ) ?? null)
    : null;
  const focusedPeriodicItem = focusSliceId?.startsWith("per:")
    ? (worksheet.periodicItems.find(
        (item) => item.id === focusSliceId.slice(4),
      ) ?? null)
    : null;
  const focusedPeriodicStats = focusedPeriodicItem
    ? computePeriodicLifetimeStats(focusedPeriodicItem, {
        currentYear,
        lifespanYears: fullHorizonYears,
      })
    : null;

  const isFocusedTax = focusSliceId === "tax:drag";
  const hasItemFocus = Boolean(focusedAnnualItem || focusedPeriodicItem);
  const { titleText, subtitleText } = resolveDrilldownHeading(
    year,
    focusedAnnualItem,
    focusedPeriodicItem,
    isFocusedTax,
  );
  const cat = drilldown.category;
  return {
    focusSliceId,
    focusedAnnualItem,
    focusedPeriodicItem,
    focusedPeriodicStats,
    isFocused: hasItemFocus || isFocusedTax,
    titleText,
    subtitleText,
    showRegular:
      !hasItemFocus && !isFocusedTax && (cat === "total" || cat === "regular"),
    showInfrequent:
      !hasItemFocus &&
      !isFocusedTax &&
      (cat === "total" || cat === "infrequent"),
    showTax: !hasItemFocus && (cat === "total" || cat === "tax"),
  };
}

export function FireExpenseDrilldownPanel({
  drilldown,
  point,
  taxCalc,
  overviewTimeline,
  worksheet,
  currentYear,
  fullHorizonYears,
  currentAnnualIncome,
  piePreTaxTotal,
  pieTaxAmount,
  householdPeople,
  primaryPerson,
  spousePerson,
  primaryPersonName,
  spousePersonName,
  ageTooltip,
  formatAgeLabelForYear,
  fmt,
  onChangeDrilldown,
  onClose,
  onSelectSubTab,
  onEditAnnual,
  onEditPeriodic,
  onEditTax,
}: FireExpenseDrilldownPanelProps) {
  const yearIdx = overviewTimeline.findIndex((pt) => pt.year === point.year);
  const prevYear = yearIdx > 0 ? overviewTimeline[yearIdx - 1].year : null;
  const nextYear =
    yearIdx >= 0 && yearIdx < overviewTimeline.length - 1
      ? overviewTimeline[yearIdx + 1].year
      : null;

  const meta = resolveDrilldownMeta(
    drilldown,
    worksheet,
    point.year,
    currentYear,
    fullHorizonYears,
  );

  const regularItemsSorted = [...worksheet.annualItems]
    .filter((item) => item.projectedAnnualAmount > 0)
    .sort(
      (a, b) =>
        b.projectedAnnualAmount - a.projectedAnnualAmount ||
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );

  const {
    focusSliceId,
    focusedAnnualItem,
    focusedPeriodicItem,
    focusedPeriodicStats,
    isFocused,
    titleText,
    subtitleText,
    showRegular,
    showInfrequent,
    showTax,
  } = meta;

  const tabs = [
    {
      id: "total" as const,
      label: `Annual Total (${fmt(point.totalWithTax)})`,
    },
    { id: "regular" as const, label: `Regular (${fmt(point.regularTotal)})` },
    {
      id: "infrequent" as const,
      label: `Infrequent (${fmt(point.infrequentTotal)})`,
    },
    { id: "tax" as const, label: `Income Tax (${fmt(point.taxTotal)})` },
  ];

  return (
    <FireSidePanel
      open={true}
      titleId="fire-expense-drilldown-title"
      title={
        <>
          {titleText}
          {!isFocused && (
            <span
              title={ageTooltip}
              className="ml-1.5 font-mono text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              ({formatAgeLabelForYear(point.year)})
            </span>
          )}
        </>
      }
      subtitle={subtitleText}
      onClose={onClose}
      closeLabel="Close expense details"
      stepControls={
        focusSliceId
          ? undefined
          : {
              canPrev: prevYear !== null,
              canNext: nextYear !== null,
              onPrev: () =>
                prevYear !== null &&
                onChangeDrilldown((prev) =>
                  prev ? { ...prev, year: prevYear } : null,
                ),
              onNext: () =>
                nextYear !== null &&
                onChangeDrilldown((prev) =>
                  prev ? { ...prev, year: nextYear } : null,
                ),
              prevLabel: "Previous year",
              nextLabel: "Next year",
            }
      }
      summaryStrip={
        <div className="flex flex-wrap items-center gap-1.5">
          {focusSliceId ? (
            <button
              type="button"
              onClick={() =>
                onChangeDrilldown((prev) =>
                  prev ? { year: prev.year, category: "total" } : null,
                )
              }
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
            >
              ← View full {point.year}
            </button>
          ) : (
            tabs.map((tab) => {
              const active = drilldown.category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    onChangeDrilldown((prev) =>
                      prev
                        ? { ...prev, category: tab.id, focusSliceId: undefined }
                        : null,
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer font-mono tabular-nums ${
                    active
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-white dark:bg-[#1B2329] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })
          )}
        </div>
      }
      bodyClassName="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>Pre-tax: {fmt(point.preTaxTotal)}</span>
            <span aria-hidden="true">+</span>
            <span>Tax: {fmt(point.taxTotal)}</span>
            <span aria-hidden="true">=</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {fmt(point.totalWithTax)}/yr
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[32px] px-3.5 py-1 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 ml-auto"
          >
            Close
          </button>
        </div>
      }
    >
      {focusedAnnualItem && (
        <FocusedAnnualCard
          item={focusedAnnualItem}
          combinedPieTotal={piePreTaxTotal + pieTaxAmount}
          fmt={fmt}
          onEdit={() => {
            onClose();
            onEditAnnual(focusedAnnualItem);
          }}
        />
      )}

      {focusedPeriodicItem && focusedPeriodicStats && (
        <FocusedPeriodicCard
          item={focusedPeriodicItem}
          stats={focusedPeriodicStats}
          fmt={fmt}
          onEdit={() => {
            onClose();
            onEditPeriodic(focusedPeriodicItem);
          }}
        />
      )}

      {showRegular && (
        <RegularExpensesCard
          items={regularItemsSorted}
          regularTotal={point.regularTotal}
          fmt={fmt}
          onManage={() => {
            onClose();
            onSelectSubTab("regular");
          }}
          onEditItem={(item) => {
            onClose();
            onEditAnnual(item);
          }}
        />
      )}

      {showInfrequent && (
        <InfrequentExpensesCard
          year={point.year}
          infrequentTotal={point.infrequentTotal}
          infrequentItems={point.infrequentItems}
          periodicItems={worksheet.periodicItems}
          fmt={fmt}
          onManage={() => {
            onClose();
            onSelectSubTab("infrequent");
          }}
          onEditItem={(item) => {
            onClose();
            onEditPeriodic(item);
          }}
        />
      )}

      {showTax && (
        <TaxCalculationCard
          year={point.year}
          preTaxTotal={point.preTaxTotal}
          taxTotal={point.taxTotal}
          currentAnnualIncome={currentAnnualIncome}
          taxCalc={taxCalc}
          householdPeople={householdPeople}
          primaryPerson={primaryPerson}
          spousePerson={spousePerson}
          primaryPersonName={primaryPersonName}
          spousePersonName={spousePersonName}
          fmt={fmt}
          onEditTax={() => {
            onClose();
            onEditTax();
          }}
        />
      )}
    </FireSidePanel>
  );
}
