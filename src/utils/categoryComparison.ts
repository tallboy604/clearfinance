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

export type ComparisonSortBy = "spend" | "diff_asc" | "diff_desc" | "name";

export function filterComparisonRowsBySearch(
  allRows: CategoryComparisonRow[],
  filtered: CategoryComparisonRow[],
  searchQuery: string,
): CategoryComparisonRow[] {
  const q = searchQuery.toLowerCase().trim();
  if (!q) return filtered;
  const matchingIds = new Set<string>();
  for (const r of allRows) {
    if (r.name.toLowerCase().includes(q)) {
      matchingIds.add(r.id);
      if (r.parentId) matchingIds.add(r.parentId);
    }
  }
  return filtered.filter((r) => matchingIds.has(r.id));
}

export function rowPassesComparisonThresholds(
  r: CategoryComparisonRow,
  tableMinDiff: number,
  tableMinPct: number,
): boolean {
  const passesDiff =
    tableMinDiff <= 0 ||
    (r.diffVsPrevYear !== null && Math.abs(r.diffVsPrevYear) >= tableMinDiff);
  const passesPct =
    tableMinPct <= 0 ||
    (r.percentChangeVsPrevYear !== null
      ? Math.abs(r.percentChangeVsPrevYear) >= tableMinPct
      : r.diffVsPrevYear !== null && r.diffVsPrevYear > 0);
  return passesDiff && passesPct;
}

export function filterComparisonRowsByThresholds(
  filtered: CategoryComparisonRow[],
  immediatePrior: number | null,
  tableMinDiff: number,
  tableMinPct: number,
): CategoryComparisonRow[] {
  if (immediatePrior === null || (tableMinDiff <= 0 && tableMinPct <= 0)) {
    return filtered;
  }
  const matchingIds = new Set<string>();
  for (const r of filtered) {
    if (rowPassesComparisonThresholds(r, tableMinDiff, tableMinPct)) {
      matchingIds.add(r.id);
      if (r.parentId) matchingIds.add(r.parentId);
    }
  }
  return filtered.filter((r) => matchingIds.has(r.id));
}

export function sortComparisonRowsHierarchy(
  filtered: CategoryComparisonRow[],
  sortBy: ComparisonSortBy,
  collapsedParents: Set<string>,
): CategoryComparisonRow[] {
  if (sortBy === "name") return filtered;

  const comparator = (a: CategoryComparisonRow, b: CategoryComparisonRow) => {
    if (sortBy === "spend") return b.focusYearAvg - a.focusYearAvg;
    if (sortBy === "diff_desc")
      return (b.diffVsPrevYear ?? 0) - (a.diffVsPrevYear ?? 0);
    return (a.diffVsPrevYear ?? 0) - (b.diffVsPrevYear ?? 0);
  };

  const topLevel = filtered.filter((r) => !r.isChild).sort(comparator);
  const reordered: CategoryComparisonRow[] = [];
  for (const parent of topLevel) {
    reordered.push(parent);
    if (parent.isParent && !collapsedParents.has(parent.id)) {
      const children = filtered
        .filter((r) => r.parentId === parent.id)
        .sort(comparator);
      for (const c of children) reordered.push(c);
    }
  }
  return reordered;
}

export function filterAndSortComparisonRows(
  rows: CategoryComparisonRow[],
  options: {
    showInactive: boolean;
    searchQuery: string;
    collapsedParents: Set<string>;
    sortBy: ComparisonSortBy;
    immediatePrior: number | null;
    tableMinDiff: number;
    tableMinPct: number;
  },
): CategoryComparisonRow[] {
  let filtered = options.showInactive
    ? rows
    : rows.filter((r) => r.hasActivityAnyYear);
  filtered = filterComparisonRowsBySearch(rows, filtered, options.searchQuery);
  filtered = filterComparisonRowsByThresholds(
    filtered,
    options.immediatePrior,
    options.tableMinDiff,
    options.tableMinPct,
  );
  filtered = filtered.filter(
    (r) =>
      !(r.isChild && r.parentId && options.collapsedParents.has(r.parentId)),
  );
  return sortComparisonRowsHierarchy(
    filtered,
    options.sortBy,
    options.collapsedParents,
  );
}

export function parsePositiveThreshold(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function rowPassesChartThresholds(
  r: CategoryComparisonRow,
  immediatePrior: number | null,
  dollarThreshold: number,
  pctThreshold: number,
): boolean {
  if (immediatePrior === null) return true;
  if (
    dollarThreshold > 0 &&
    (r.diffVsPrevYear === null || Math.abs(r.diffVsPrevYear) <= dollarThreshold)
  ) {
    return false;
  }
  if (pctThreshold > 0) {
    const passesPct =
      r.percentChangeVsPrevYear !== null
        ? Math.abs(r.percentChangeVsPrevYear) > pctThreshold
        : r.diffVsPrevYear !== null && r.diffVsPrevYear > 0;
    if (!passesPct) return false;
  }
  return true;
}

export function computeMaxComparisonChartBar(
  rows: CategoryComparisonRow[],
  activeComparedYears: number[],
  isAnnual: boolean,
): number {
  let max = 100;
  for (const cat of rows) {
    for (const y of activeComparedYears) {
      const stat = cat.byYear.get(y);
      const val = isAnnual ? (stat?.total ?? 0) : (stat?.monthlyAvg ?? 0);
      if (val > max) max = val;
    }
  }
  return max;
}
