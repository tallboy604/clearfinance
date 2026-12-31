import type { Category, Transaction } from "../types/finance";
import { groupCategoriesByFlow } from "./categories";

export type ComparisonAmountMode = "monthly" | "annual";

export interface CategoryYearStat {
  year: number;
  total: number;
  monthlyAvg: number;
  activeMonths: number;
  txCount: number;
}

export interface CategoryComparisonRow {
  id: string;
  name: string;
  isParent: boolean;
  isChild: boolean;
  isUncategorized?: boolean;
  parentId: string | null;
  flow: "income" | "expense";
  sortOrder: number;
  /** Stats keyed by year */
  byYear: Map<number, CategoryYearStat>;
  focusYearAvg: number;
  prevYearAvg: number | null;
  priorYearsAvg: number | null;
  diffVsPrevYear: number | null;
  percentChangeVsPrevYear: number | null;
  diffVsPriorYearsAvg: number | null;
  percentChangeVsPriorYearsAvg: number | null;
  hasActivityAnyYear: boolean;
  hasActivityFocusYear: boolean;
  maxMonthlyAvg: number;
}

export interface MultiYearComparisonSummary {
  focusYear: number;
  immediatePriorYear: number | null;
  comparedYears: number[];
  expenseRows: CategoryComparisonRow[];
  incomeRows: CategoryComparisonRow[];
  // Totals by year
  totalExpensesByYear: Map<number, number>;
  totalIncomeByYear: Map<number, number>;
  totalNetByYear: Map<number, number>;
  monthlyAvgExpensesByYear: Map<number, number>;
  monthlyAvgIncomeByYear: Map<number, number>;
  monthlyAvgNetByYear: Map<number, number>;
  activeMonthsByYear: Map<number, number>;
  // Focus vs immediate prior year totals (monthly avg or annual total based on amountMode)
  focusExpenseMonthlyAvg: number;
  prevExpenseMonthlyAvg: number | null;
  expenseMonthlyDiff: number | null;
  expenseMonthlyPercent: number | null;
  focusIncomeMonthlyAvg: number;
  prevIncomeMonthlyAvg: number | null;
  incomeMonthlyDiff: number | null;
  incomeMonthlyPercent: number | null;
  focusNetMonthlyAvg: number;
  prevNetMonthlyAvg: number | null;
  netMonthlyDiff: number | null;
  // Highlights
  topExpenseIncreases: CategoryComparisonRow[];
  topExpenseDecreases: CategoryComparisonRow[];
}

export interface ComparisonOptions {
  calculationBasis?: "active" | "calendar";
  amountMode?: ComparisonAmountMode;
  selectedCategoryIds?: Set<string>;
}

const UNCATEGORIZED_FILTER_KEY = "__UNCATEGORIZED__";

type YearCatAcc = { total: number; txCount: number };

interface ComparisonAccumulator {
  yearDirect: Map<number, Map<string, YearCatAcc>>;
  yearUncatIncome: Map<number, YearCatAcc>;
  yearUncatExpense: Map<number, YearCatAcc>;
}

interface ComparisonContext {
  sortedYears: number[];
  priorYears: number[];
  focusYear: number;
  immediatePriorYear: number | null;
  amountMode: ComparisonAmountMode;
  activeMonthsByYear: Map<number, number>;
  selectedCategoryIds?: Set<string>;
}

function computeActiveMonthsByYear(
  sortedYears: number[],
  transactionsByYear: Map<number, Transaction[]>,
  calculationBasis: "active" | "calendar",
): Map<number, number> {
  const activeMonthsByYear = new Map<number, number>();
  for (const year of sortedYears) {
    if (calculationBasis === "calendar") {
      activeMonthsByYear.set(year, 12);
      continue;
    }
    const txs = transactionsByYear.get(year) ?? [];
    const months = new Set<number>();
    for (const tx of txs) {
      const m = Number(tx.date.slice(5, 7)) - 1;
      if (m >= 0 && m <= 11) months.add(m);
    }
    activeMonthsByYear.set(year, Math.max(1, months.size));
  }
  return activeMonthsByYear;
}

function recordUncatComparisonTx(
  tx: Transaction,
  year: number,
  selectedCategoryIds: Set<string> | undefined,
  yearUncatIncome: Map<number, YearCatAcc>,
  yearUncatExpense: Map<number, YearCatAcc>,
): void {
  if (
    selectedCategoryIds &&
    !selectedCategoryIds.has(UNCATEGORIZED_FILTER_KEY)
  ) {
    return;
  }
  const target =
    tx.amount >= 0 ? yearUncatIncome.get(year) : yearUncatExpense.get(year);
  if (!target) return;
  target.total += tx.amount >= 0 ? tx.amount : -tx.amount;
  target.txCount += 1;
}

function recordSingleComparisonTx(
  tx: Transaction,
  year: number,
  catMapForYear: Map<string, YearCatAcc>,
  categoryMap: Map<string, Category>,
  selectedCategoryIds: Set<string> | undefined,
  yearUncatIncome: Map<number, YearCatAcc>,
  yearUncatExpense: Map<number, YearCatAcc>,
): void {
  if (!tx.categoryId) {
    recordUncatComparisonTx(
      tx,
      year,
      selectedCategoryIds,
      yearUncatIncome,
      yearUncatExpense,
    );
    return;
  }
  if (selectedCategoryIds && !selectedCategoryIds.has(tx.categoryId)) {
    return;
  }
  const cat = categoryMap.get(tx.categoryId);
  if (!cat || cat.type === "excluded") return;

  const entry = catMapForYear.get(cat.id) ?? { total: 0, txCount: 0 };
  entry.txCount += 1;
  entry.total += cat.type === "income" ? tx.amount : -tx.amount;
  catMapForYear.set(cat.id, entry);
}

function accumulateComparisonTransactions(
  sortedYears: number[],
  transactionsByYear: Map<number, Transaction[]>,
  categoryMap: Map<string, Category>,
  selectedCategoryIds: Set<string> | undefined,
): ComparisonAccumulator {
  const yearDirect = new Map<number, Map<string, YearCatAcc>>();
  const yearUncatIncome = new Map<number, YearCatAcc>();
  const yearUncatExpense = new Map<number, YearCatAcc>();

  for (const year of sortedYears) {
    const catMapForYear = new Map<string, YearCatAcc>();
    yearDirect.set(year, catMapForYear);
    yearUncatIncome.set(year, { total: 0, txCount: 0 });
    yearUncatExpense.set(year, { total: 0, txCount: 0 });

    const txs = transactionsByYear.get(year) ?? [];
    for (const tx of txs) {
      recordSingleComparisonTx(
        tx,
        year,
        catMapForYear,
        categoryMap,
        selectedCategoryIds,
        yearUncatIncome,
        yearUncatExpense,
      );
    }
  }

  return { yearDirect, yearUncatIncome, yearUncatExpense };
}

function computePctChangeVsPrevYear(
  focusAvg: number,
  prevAvg: number | null,
  isUncategorizedRow: boolean,
): number | null {
  if (prevAvg === null) return null;
  if (prevAvg > 0.004) return ((focusAvg - prevAvg) / prevAvg) * 100;
  if (isUncategorizedRow) return null;
  return focusAvg > 0.004 ? 100 : 0;
}

function computePctChangeVsPriorAvg(
  focusAvg: number,
  priorYearsAvg: number | null,
  isUncategorizedRow: boolean,
): number | null {
  if (isUncategorizedRow || priorYearsAvg === null) return null;
  if (priorYearsAvg > 0.004) {
    return ((focusAvg - priorYearsAvg) / priorYearsAvg) * 100;
  }
  return focusAvg > 0.004 ? 100 : null;
}

function computeComparisonMetrics(
  byYear: Map<number, CategoryYearStat>,
  isUncategorizedRow: boolean,
  ctx: ComparisonContext,
) {
  const pick = (stat: CategoryYearStat) =>
    ctx.amountMode === "annual" ? stat.total : stat.monthlyAvg;

  const focusStat = byYear.get(ctx.focusYear);
  const focusAvg = focusStat ? pick(focusStat) : 0;
  const prevStat = ctx.immediatePriorYear
    ? byYear.get(ctx.immediatePriorYear)
    : undefined;
  const prevAvg = prevStat ? pick(prevStat) : null;

  let priorSum = 0;
  let priorCount = 0;
  for (const py of ctx.priorYears) {
    const st = byYear.get(py);
    if (st) {
      priorSum += pick(st);
      priorCount += 1;
    }
  }
  const priorYearsAvg = priorCount > 0 ? priorSum / priorCount : null;

  return {
    focusYearAvg: focusAvg,
    prevYearAvg: prevAvg,
    priorYearsAvg,
    diffVsPrevYear: prevAvg !== null ? focusAvg - prevAvg : null,
    percentChangeVsPrevYear: computePctChangeVsPrevYear(
      focusAvg,
      prevAvg,
      isUncategorizedRow,
    ),
    diffVsPriorYearsAvg:
      priorYearsAvg !== null ? focusAvg - priorYearsAvg : null,
    percentChangeVsPriorYearsAvg: computePctChangeVsPriorAvg(
      focusAvg,
      priorYearsAvg,
      isUncategorizedRow,
    ),
  };
}

function buildDirectCategoryRow(
  cat: Category,
  parentId: string | null,
  isParent: boolean,
  isChild: boolean,
  flow: "income" | "expense",
  yearValues: Map<number, YearCatAcc>,
  ctx: ComparisonContext,
): CategoryComparisonRow {
  const byYear = new Map<number, CategoryYearStat>();
  let hasActivityAny = false;
  let hasActivityFocus = false;
  let maxAvg = 0;

  for (const year of ctx.sortedYears) {
    const direct = yearValues.get(year) ?? { total: 0, txCount: 0 };
    const activeMonths = ctx.activeMonthsByYear.get(year) ?? 1;
    const monthlyAvg = direct.total / activeMonths;

    if (Math.abs(direct.total) > 0.004) {
      hasActivityAny = true;
      if (year === ctx.focusYear) hasActivityFocus = true;
    }
    if (monthlyAvg > maxAvg) maxAvg = monthlyAvg;

    byYear.set(year, {
      year,
      total: direct.total,
      monthlyAvg,
      activeMonths,
      txCount: direct.txCount,
    });
  }

  return {
    id: cat.id,
    name: cat.name,
    isParent,
    isChild,
    parentId,
    flow,
    sortOrder: cat.sortOrder,
    byYear,
    ...computeComparisonMetrics(byYear, false, ctx),
    hasActivityAnyYear: hasActivityAny,
    hasActivityFocusYear: hasActivityFocus,
    maxMonthlyAvg: maxAvg,
  };
}

function buildComparisonChildRow(
  child: Category,
  parentId: string,
  flow: "income" | "expense",
  acc: ComparisonAccumulator,
  ctx: ComparisonContext,
): CategoryComparisonRow {
  const yearValues = new Map<number, YearCatAcc>();
  for (const year of ctx.sortedYears) {
    yearValues.set(
      year,
      acc.yearDirect.get(year)?.get(child.id) ?? { total: 0, txCount: 0 },
    );
  }
  return buildDirectCategoryRow(
    child,
    parentId,
    false,
    true,
    flow,
    yearValues,
    ctx,
  );
}

function buildComparisonParentRow(
  parent: Category,
  childRows: CategoryComparisonRow[],
  flow: "income" | "expense",
  acc: ComparisonAccumulator,
  ctx: ComparisonContext,
): CategoryComparisonRow {
  const yearValues = new Map<number, YearCatAcc>();
  for (const year of ctx.sortedYears) {
    const parentDirect = acc.yearDirect.get(year)?.get(parent.id);
    let total = parentDirect?.total ?? 0;
    let txCount = parentDirect?.txCount ?? 0;
    for (const childRow of childRows) {
      const cStat = childRow.byYear.get(year);
      if (cStat) {
        total += cStat.total;
        txCount += cStat.txCount;
      }
    }
    yearValues.set(year, { total, txCount });
  }
  return buildDirectCategoryRow(
    parent,
    null,
    childRows.length > 0,
    false,
    flow,
    yearValues,
    ctx,
  );
}

function buildUncategorizedComparisonRow(
  flow: "income" | "expense",
  acc: ComparisonAccumulator,
  ctx: ComparisonContext,
): CategoryComparisonRow | null {
  const uncatAcc =
    flow === "income" ? acc.yearUncatIncome : acc.yearUncatExpense;
  let anyUncat = false;
  let focusUncat = false;
  const byYear = new Map<number, CategoryYearStat>();
  let maxAvg = 0;

  for (const year of ctx.sortedYears) {
    const entry = uncatAcc.get(year) ?? { total: 0, txCount: 0 };
    const activeMonths = ctx.activeMonthsByYear.get(year) ?? 1;
    const monthlyAvg = entry.total / activeMonths;
    if (Math.abs(entry.total) > 0.004 || entry.txCount > 0) {
      anyUncat = true;
      if (year === ctx.focusYear) focusUncat = true;
    }
    if (monthlyAvg > maxAvg) maxAvg = monthlyAvg;

    byYear.set(year, {
      year,
      total: entry.total,
      monthlyAvg,
      activeMonths,
      txCount: entry.txCount,
    });
  }

  if (!anyUncat) return null;

  return {
    id: `uncategorized_${flow}`,
    name: flow === "income" ? "Uncategorized Income" : "Uncategorized Expenses",
    isParent: false,
    isChild: false,
    isUncategorized: true,
    parentId: null,
    flow,
    sortOrder: 9999,
    byYear,
    ...computeComparisonMetrics(byYear, true, ctx),
    hasActivityAnyYear: anyUncat,
    hasActivityFocusYear: focusUncat,
    maxMonthlyAvg: maxAvg,
  };
}

function shouldIncludeComparisonParent(
  parentId: string,
  childrenCount: number,
  selectedCategoryIds: Set<string> | undefined,
): boolean {
  if (!selectedCategoryIds) return true;
  return selectedCategoryIds.has(parentId) || childrenCount > 0;
}

function buildComparisonRowsForFlow(
  flow: "income" | "expense",
  categories: Category[],
  acc: ComparisonAccumulator,
  ctx: ComparisonContext,
): CategoryComparisonRow[] {
  const filterFn = (c: Category) =>
    !ctx.selectedCategoryIds || ctx.selectedCategoryIds.has(c.id);
  const { parents, childrenByParent } = groupCategoriesByFlow(
    categories,
    flow,
    filterFn,
  );

  const rows: CategoryComparisonRow[] = [];
  for (const parent of parents) {
    const children = childrenByParent.get(parent.id) ?? [];
    if (
      !shouldIncludeComparisonParent(
        parent.id,
        children.length,
        ctx.selectedCategoryIds,
      )
    ) {
      continue;
    }

    const childRows = children.map((child) =>
      buildComparisonChildRow(child, parent.id, flow, acc, ctx),
    );
    rows.push(buildComparisonParentRow(parent, childRows, flow, acc, ctx));
    rows.push(...childRows);
  }

  const uncatRow = buildUncategorizedComparisonRow(flow, acc, ctx);
  if (uncatRow) rows.push(uncatRow);

  return rows;
}

function sumTopLevelYearTotal(
  rows: CategoryComparisonRow[],
  year: number,
): number {
  let total = 0;
  for (const r of rows) {
    if (!r.isChild) {
      total += r.byYear.get(year)?.total ?? 0;
    }
  }
  return total;
}

function computeComparisonDelta(
  focusValue: number,
  prevValue: number | null,
): { diff: number | null; pct: number | null } {
  const diff = prevValue !== null ? focusValue - prevValue : null;
  const pct =
    prevValue !== null && prevValue > 0.004
      ? ((focusValue - prevValue) / prevValue) * 100
      : null;
  return { diff, pct };
}

function buildYearTotalsSummary(
  sortedYears: number[],
  expenseRows: CategoryComparisonRow[],
  incomeRows: CategoryComparisonRow[],
  activeMonthsByYear: Map<number, number>,
) {
  const totalExpensesByYear = new Map<number, number>();
  const totalIncomeByYear = new Map<number, number>();
  const totalNetByYear = new Map<number, number>();
  const monthlyAvgExpensesByYear = new Map<number, number>();
  const monthlyAvgIncomeByYear = new Map<number, number>();
  const monthlyAvgNetByYear = new Map<number, number>();

  for (const year of sortedYears) {
    const expTotal = sumTopLevelYearTotal(expenseRows, year);
    const incTotal = sumTopLevelYearTotal(incomeRows, year);
    const activeMonths = activeMonthsByYear.get(year) ?? 1;
    const expMonthly = expTotal / activeMonths;
    const incMonthly = incTotal / activeMonths;

    totalExpensesByYear.set(year, expTotal);
    totalIncomeByYear.set(year, incTotal);
    totalNetByYear.set(year, incTotal - expTotal);
    monthlyAvgExpensesByYear.set(year, expMonthly);
    monthlyAvgIncomeByYear.set(year, incMonthly);
    monthlyAvgNetByYear.set(year, incMonthly - expMonthly);
  }

  return {
    totalExpensesByYear,
    totalIncomeByYear,
    totalNetByYear,
    monthlyAvgExpensesByYear,
    monthlyAvgIncomeByYear,
    monthlyAvgNetByYear,
  };
}

function resolveFocusAndPriorMetric(
  metricMap: Map<number, number>,
  focusYear: number,
  immediatePriorYear: number | null,
) {
  const focus = metricMap.get(focusYear) ?? 0;
  const prev =
    immediatePriorYear !== null
      ? (metricMap.get(immediatePriorYear) ?? 0)
      : null;
  return { focus, prev, ...computeComparisonDelta(focus, prev) };
}

/**
 * Computes multi-year average monthly cashflow comparison per category
 */
export function computeCategoryMultiYearComparison(
  transactionsByYear: Map<number, Transaction[]>,
  categories: Category[],
  focusYear: number,
  selectedYears: number[],
  options?: ComparisonOptions,
): MultiYearComparisonSummary {
  const calculationBasis = options?.calculationBasis ?? "active";
  const amountMode: ComparisonAmountMode = options?.amountMode ?? "monthly";
  const selectedCategoryIds = options?.selectedCategoryIds;
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const sortedYears = Array.from(new Set(selectedYears)).sort((a, b) => b - a);
  const priorYears = sortedYears.filter((y) => y < focusYear);
  const immediatePriorYear = priorYears.length > 0 ? priorYears[0] : null;
  const activeMonthsByYear = computeActiveMonthsByYear(
    sortedYears,
    transactionsByYear,
    calculationBasis,
  );

  const acc = accumulateComparisonTransactions(
    sortedYears,
    transactionsByYear,
    categoryMap,
    selectedCategoryIds,
  );
  const ctx: ComparisonContext = {
    sortedYears,
    priorYears,
    focusYear,
    immediatePriorYear,
    amountMode,
    activeMonthsByYear,
    selectedCategoryIds,
  };

  const expenseRows = buildComparisonRowsForFlow(
    "expense",
    categories,
    acc,
    ctx,
  );
  const incomeRows = buildComparisonRowsForFlow("income", categories, acc, ctx);

  const yearTotals = buildYearTotalsSummary(
    sortedYears,
    expenseRows,
    incomeRows,
    activeMonthsByYear,
  );

  const isAnnual = amountMode === "annual";
  const expMetrics = resolveFocusAndPriorMetric(
    isAnnual
      ? yearTotals.totalExpensesByYear
      : yearTotals.monthlyAvgExpensesByYear,
    focusYear,
    immediatePriorYear,
  );
  const incMetrics = resolveFocusAndPriorMetric(
    isAnnual ? yearTotals.totalIncomeByYear : yearTotals.monthlyAvgIncomeByYear,
    focusYear,
    immediatePriorYear,
  );
  const netMetrics = resolveFocusAndPriorMetric(
    isAnnual ? yearTotals.totalNetByYear : yearTotals.monthlyAvgNetByYear,
    focusYear,
    immediatePriorYear,
  );

  const topLevelExpensesWithPrior = expenseRows.filter(
    (r) => !r.isChild && r.diffVsPrevYear !== null && r.hasActivityAnyYear,
  );

  return {
    focusYear,
    immediatePriorYear,
    comparedYears: sortedYears,
    expenseRows,
    incomeRows,
    ...yearTotals,
    activeMonthsByYear,
    focusExpenseMonthlyAvg: expMetrics.focus,
    prevExpenseMonthlyAvg: expMetrics.prev,
    expenseMonthlyDiff: expMetrics.diff,
    expenseMonthlyPercent: expMetrics.pct,
    focusIncomeMonthlyAvg: incMetrics.focus,
    prevIncomeMonthlyAvg: incMetrics.prev,
    incomeMonthlyDiff: incMetrics.diff,
    incomeMonthlyPercent: incMetrics.pct,
    focusNetMonthlyAvg: netMetrics.focus,
    prevNetMonthlyAvg: netMetrics.prev,
    netMonthlyDiff: netMetrics.diff,
    topExpenseIncreases: [...topLevelExpensesWithPrior]
      .filter((r) => (r.diffVsPrevYear ?? 0) > 1)
      .sort((a, b) => (b.diffVsPrevYear ?? 0) - (a.diffVsPrevYear ?? 0))
      .slice(0, 5),
    topExpenseDecreases: [...topLevelExpensesWithPrior]
      .filter((r) => (r.diffVsPrevYear ?? 0) < -1)
      .sort((a, b) => (a.diffVsPrevYear ?? 0) - (b.diffVsPrevYear ?? 0))
      .slice(0, 5),
  };
}
