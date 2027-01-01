import type { Category, Transaction } from "../types/finance";
import type {
  FireAnnualExpenseItem,
  FireAssumptions,
  FireExpenseWorksheet,
  FirePeriodicExpenseItem,
} from "../types/fire";
import { computeAnnualCashflow } from "./cashflowMatrix";
import {
  addMonths,
  formatPeriodLabel,
  getCurrentYearMonth,
  getMonthSlots,
  isDateInPeriod,
  type ReportPeriod,
} from "./dateRange";
import { generateId } from "./defaults";
import { computeAnnualTax } from "./fireTax";

/**
 * Returns the previous 12 complete calendar months ending with last month.
 * Example: if today is Dec 22, 2026 -> Dec 2025 through Nov 2026 (2025-12, 12 months).
 */
export function getPrevious12FullMonthsPeriod(
  now: Date = new Date(),
): ReportPeriod {
  const currentYm = getCurrentYearMonth(now);
  return {
    startYm: addMonths(currentYm, -12),
    monthCount: 12,
  };
}

/**
 * Finds the 12-month window ending on the latest transaction month in ClearCashflow,
 * useful when historical ledger data predates the current rolling 12 full months.
 */
export function getLatest12LedgerMonthsPeriod(
  transactions: Transaction[],
): ReportPeriod | null {
  let maxYm = "";
  for (let i = 0; i < transactions.length; i += 1) {
    const ym = transactions[i].date.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym) && ym > maxYm) {
      maxYm = ym;
    }
  }
  if (!maxYm) return null;
  return {
    startYm: addMonths(maxYm, -11),
    monthCount: 12,
  };
}

export interface PopulatedExpensesFromCashflow {
  items: FireAnnualExpenseItem[];
  period: ReportPeriod;
  periodLabel: string;
  totalHistorical: number;
  expenseTransactionCount: number;
}

/**
 * Populates annual expense items from ClearCashflow top-level expense categories
 * summed across the specified 12-month window (aggregating subcategories into their top-level parent).
 */
export function buildAnnualExpensesFromCashflow(
  transactions: Transaction[],
  categories: Category[],
  period: ReportPeriod,
): PopulatedExpensesFromCashflow {
  const periodTxs = transactions.filter((tx) =>
    isDateInPeriod(tx.date, period),
  );
  const slots = getMonthSlots(period);
  const summary = computeAnnualCashflow(periodTxs, categories, slots);

  const parentRows = summary.expenseRows.filter((row) => row.isParent);

  const items: FireAnnualExpenseItem[] = parentRows
    .filter((row) => !row.isUncategorized || Math.abs(row.yearTotal) > 0.005)
    .map((row) => {
      const rounded = Math.max(0, Math.round(row.yearTotal * 100) / 100);
      return {
        id: generateId("exp_ann"),
        categoryId: row.isUncategorized ? null : row.id,
        name: row.name,
        historical12mAmount: rounded,
        projectedAnnualAmount: rounded,
        notes:
          row.txCount > 0
            ? `${row.txCount} transaction${row.txCount === 1 ? "" : "s"}`
            : "",
      };
    });

  // Sort items with historical spend first (descending), then $0 categories alphabetically
  items.sort((a, b) => {
    if (b.historical12mAmount !== a.historical12mAmount) {
      return b.historical12mAmount - a.historical12mAmount;
    }
    return a.name.localeCompare(b.name);
  });

  const totalHistorical = items.reduce(
    (s, item) => s + item.historical12mAmount,
    0,
  );
  const expenseTransactionCount = parentRows.reduce(
    (s, row) => s + row.txCount,
    0,
  );

  return {
    items,
    period,
    periodLabel: formatPeriodLabel(period),
    totalHistorical,
    expenseTransactionCount,
  };
}

export interface PeriodicRecurrenceSpec {
  isRecurring?: boolean;
  startingYear: number;
  frequencyYears: number;
  occurrences?: number | null;
  endYear?: number | null;
}

export function resolvePeriodicIsRecurring(
  item: PeriodicRecurrenceSpec,
): boolean {
  if (item.isRecurring === false) return false;
  if (item.isRecurring === true) return true;
  if (
    typeof item.occurrences === "number" &&
    Number.isFinite(item.occurrences) &&
    Math.round(item.occurrences) === 1
  ) {
    return false;
  }
  return true;
}

export function getPeriodicItemLastYear(
  item: PeriodicRecurrenceSpec,
): number | null {
  const firstYear = Math.round(item.startingYear || new Date().getFullYear());
  if (!resolvePeriodicIsRecurring(item)) {
    return firstYear;
  }
  const freq = Math.max(1, Math.round(item.frequencyYears || 1));
  const occ =
    typeof item.occurrences === "number" &&
    Number.isFinite(item.occurrences) &&
    item.occurrences >= 1
      ? Math.round(item.occurrences)
      : null;
  const endYr =
    typeof item.endYear === "number" && Number.isFinite(item.endYear)
      ? Math.round(item.endYear)
      : null;

  const occLastYear = occ !== null ? firstYear + (occ - 1) * freq : null;
  const boundYear =
    occLastYear !== null && endYr !== null
      ? Math.min(occLastYear, endYr)
      : (occLastYear ?? endYr);

  if (boundYear === null || boundYear < firstYear) return null;
  const steps = Math.floor((boundYear - firstYear) / freq);
  return firstYear + steps * freq;
}

export function periodicItemOccursInYear(
  item: PeriodicRecurrenceSpec,
  year: number,
): boolean {
  const firstYear = Math.round(item.startingYear || year);
  if (!resolvePeriodicIsRecurring(item)) {
    return year === firstYear;
  }
  const freq = Math.max(1, Math.round(item.frequencyYears || 1));
  if (year < firstYear) return false;
  if ((year - firstYear) % freq !== 0) return false;

  if (
    typeof item.occurrences === "number" &&
    Number.isFinite(item.occurrences) &&
    item.occurrences >= 1
  ) {
    const occurrenceIndex = Math.floor((year - firstYear) / freq) + 1;
    if (occurrenceIndex > Math.round(item.occurrences)) return false;
  }

  if (typeof item.endYear === "number" && Number.isFinite(item.endYear)) {
    if (year > Math.round(item.endYear)) return false;
  }

  return true;
}

export interface PeriodicAmortizationContext {
  currentYear?: number;
  lifespanYears?: number;
}

export interface PeriodicLifetimeStats {
  isRecurring: boolean;
  occurrencesInLifespan: number;
  lifetimeCost: number;
  annualAmortized: number;
  amortizedYears: number;
  lastYear: number | null;
}

export function computePeriodicLifetimeStats(
  item: FirePeriodicExpenseItem,
  context?: PeriodicAmortizationContext,
): PeriodicLifetimeStats {
  const cost = Math.max(
    0,
    Number.isFinite(item.estimatedCost) ? item.estimatedCost : 0,
  );
  const currentYear = Math.round(
    context?.currentYear ?? new Date().getFullYear(),
  );
  const lifespanYears = Math.max(1, Math.round(context?.lifespanYears ?? 40));
  const horizonEndYear = currentYear + lifespanYears - 1;
  const isRecurring = resolvePeriodicIsRecurring(item);

  let occurrencesInLifespan = 0;
  let lastOccurrenceInLifespan: number | null = null;
  for (let y = currentYear; y <= horizonEndYear; y += 1) {
    if (periodicItemOccursInYear(item, y)) {
      occurrencesInLifespan += 1;
      lastOccurrenceInLifespan = y;
    }
  }

  const lifetimeCost = cost * occurrencesInLifespan;
  const annualAmortized = lifetimeCost / lifespanYears;
  const lastYear = getPeriodicItemLastYear(item) ?? lastOccurrenceInLifespan;

  return {
    isRecurring,
    occurrencesInLifespan,
    lifetimeCost,
    annualAmortized,
    amortizedYears: lifespanYears,
    lastYear,
  };
}

export function computePeriodicAnnualAmortized(
  item: FirePeriodicExpenseItem,
  context?: PeriodicAmortizationContext,
): number {
  return computePeriodicLifetimeStats(item, context).annualAmortized;
}

export interface ExpenseWorksheetSummary {
  historical12mTotal: number;
  annualRecurringProjectedTotal: number;
  periodicCycleTotal: number;
  periodicLifetimeTotal: number;
  periodicAnnualAmortizedTotal: number;
  lifespanYears: number;
  combinedAnnualExpenses: number;
  activeAnnualCount: number;
  activePeriodicCount: number;
}

export function summarizeExpenseWorksheet(
  worksheet: FireExpenseWorksheet | undefined,
  context?: PeriodicAmortizationContext,
): ExpenseWorksheetSummary {
  const annualItems = worksheet?.annualItems ?? [];
  const periodicItems = worksheet?.periodicItems ?? [];
  const currentYear = Math.round(
    context?.currentYear ?? new Date().getFullYear(),
  );
  const lifespanYears = Math.max(1, Math.round(context?.lifespanYears ?? 40));

  let historical12mTotal = 0;
  let annualRecurringProjectedTotal = 0;
  let activeAnnualCount = 0;

  for (const item of annualItems) {
    historical12mTotal += Math.max(0, item.historical12mAmount || 0);
    annualRecurringProjectedTotal += Math.max(
      0,
      item.projectedAnnualAmount || 0,
    );
    activeAnnualCount += 1;
  }

  let periodicCycleTotal = 0;
  let periodicLifetimeTotal = 0;
  let periodicAnnualAmortizedTotal = 0;
  let activePeriodicCount = 0;

  for (const item of periodicItems) {
    const stats = computePeriodicLifetimeStats(item, {
      currentYear,
      lifespanYears,
    });
    periodicCycleTotal += Math.max(0, item.estimatedCost || 0);
    periodicLifetimeTotal += stats.lifetimeCost;
    periodicAnnualAmortizedTotal += stats.annualAmortized;
    activePeriodicCount += 1;
  }

  return {
    historical12mTotal,
    annualRecurringProjectedTotal,
    periodicCycleTotal,
    periodicLifetimeTotal,
    periodicAnnualAmortizedTotal,
    lifespanYears,
    combinedAnnualExpenses:
      annualRecurringProjectedTotal + periodicAnnualAmortizedTotal,
    activeAnnualCount,
    activePeriodicCount,
  };
}

export function buildUpcomingPeriodicSchedule(
  items: FirePeriodicExpenseItem[],
  startYear: number = new Date().getFullYear(),
  horizonYears = 15,
): Array<{ year: number; total: number; labels: string[] }> {
  const endYear = startYear + horizonYears - 1;
  const result: Array<{ year: number; total: number; labels: string[] }> = [];

  for (let y = startYear; y <= endYear; y += 1) {
    let total = 0;
    const labels: string[] = [];
    for (const item of items) {
      if (item.estimatedCost > 0 && periodicItemOccursInYear(item, y)) {
        total += item.estimatedCost;
        labels.push(item.name);
      }
    }
    if (total > 0) {
      result.push({ year: y, total, labels });
    }
  }

  return result;
}

export interface AnnualExpenseTimelineInfrequentItem {
  id: string;
  name: string;
  amount: number;
}

export interface AnnualExpenseTimelinePoint {
  year: number;
  regularTotal: number;
  infrequentTotal: number;
  infrequentItems: AnnualExpenseTimelineInfrequentItem[];
  preTaxTotal: number;
  taxTotal: number;
  totalWithTax: number;
}

function sumRegularAnnualExpenses(
  annualItems: FireAnnualExpenseItem[],
): number {
  let regularTotal = 0;
  for (const item of annualItems) {
    const val = Number.isFinite(item.projectedAnnualAmount)
      ? item.projectedAnnualAmount
      : 0;
    regularTotal += Math.max(0, val);
  }
  return regularTotal;
}

function collectInfrequentItemsForYear(
  periodicItems: FirePeriodicExpenseItem[],
  year: number,
): {
  infrequentTotal: number;
  infrequentItems: AnnualExpenseTimelineInfrequentItem[];
} {
  let infrequentTotal = 0;
  const infrequentItems: AnnualExpenseTimelineInfrequentItem[] = [];

  for (const item of periodicItems) {
    const cost = Math.max(
      0,
      Number.isFinite(item.estimatedCost) ? item.estimatedCost : 0,
    );
    if (cost <= 0 || !periodicItemOccursInYear(item, year)) continue;
    infrequentTotal += cost;
    infrequentItems.push({ id: item.id, name: item.name, amount: cost });
  }

  infrequentItems.sort(
    (a, b) => b.amount - a.amount || a.name.localeCompare(b.name),
  );
  return { infrequentTotal, infrequentItems };
}

/**
 * Projects annual expenses year by year using actual (non-amortized) lump-sum
 * infrequent expenses in the specific years they occur.
 */
export function buildAnnualExpenseTimeline(
  worksheet: FireExpenseWorksheet | undefined,
  startYear: number = new Date().getFullYear(),
  horizonYears = 20,
  taxRatePct = 0,
  taxContext?: {
    assumptions: Pick<
      FireAssumptions,
      | "retirementTaxRatePct"
      | "taxBaseMode"
      | "taxBracketsEnabled"
      | "taxBrackets"
      | "taxIncomeSplittingEnabled"
      | "taxSplitPrimaryPct"
    >;
    annualIncome?: number;
  },
): AnnualExpenseTimelinePoint[] {
  const regularTotal = sumRegularAnnualExpenses(worksheet?.annualItems ?? []);
  const periodicItems = worksheet?.periodicItems ?? [];

  const safeTaxRate =
    Math.min(75, Math.max(0, Number.isFinite(taxRatePct) ? taxRatePct : 0)) /
    100;
  const rawIncome = taxContext?.annualIncome;
  const contextIncome =
    rawIncome !== undefined && Number.isFinite(rawIncome)
      ? Math.max(0, rawIncome)
      : 0;
  const points: AnnualExpenseTimelinePoint[] = [];

  for (let offset = 0; offset < horizonYears; offset += 1) {
    const year = startYear + offset;
    const { infrequentTotal, infrequentItems } = collectInfrequentItemsForYear(
      periodicItems,
      year,
    );
    const preTaxTotal = regularTotal + infrequentTotal;
    const taxTotal = taxContext
      ? computeAnnualTax(taxContext.assumptions, contextIncome, preTaxTotal, 1)
          .taxReal
      : preTaxTotal * safeTaxRate;

    points.push({
      year,
      regularTotal,
      infrequentTotal,
      infrequentItems,
      preTaxTotal,
      taxTotal,
      totalWithTax: preTaxTotal + taxTotal,
    });
  }

  return points;
}

export function moveAnnualExpenseToPeriodic(
  prev: FireExpenseWorksheet,
  item: FireAnnualExpenseItem,
  startingYear: number = new Date().getFullYear() + 1,
): FireExpenseWorksheet {
  const periodic: FirePeriodicExpenseItem = {
    id: generateId("exp_per"),
    name: item.name,
    estimatedCost: Math.max(
      0,
      Math.round(item.projectedAnnualAmount || item.historical12mAmount),
    ),
    isRecurring: false,
    frequencyYears: 1,
    startingYear,
    occurrences: 1,
    notes: item.notes,
  };
  return {
    ...prev,
    annualItems: prev.annualItems.filter((a) => a.id !== item.id),
    periodicItems: [...prev.periodicItems, periodic],
  };
}
