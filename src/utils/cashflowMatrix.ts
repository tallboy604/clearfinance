import type { Category, Transaction } from "../types/finance";
import { groupCategoriesByFlow } from "./categories";
import type { MonthSlot } from "./dateRange";

export interface MatrixRow {
  id: string;
  name: string;
  isParent: boolean;
  isChild: boolean;
  isUncategorized?: boolean;
  parentId: string | null;
  flow: "income" | "expense";
  months: number[]; // length matches monthSlots (default 12)
  yearTotal: number;
  txCount: number;
}

export interface AnnualCashflowSummary {
  incomeRows: MatrixRow[];
  expenseRows: MatrixRow[];
  incomeMonthTotals: number[];
  expenseMonthTotals: number[];
  netMonthTotals: number[];
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  activeMonthCount: number;
  topIncomeCategories: MatrixRow[];
  topExpenseCategories: MatrixRow[];
  uncategorizedInYear: number;
}

interface CashflowAccumulator {
  directByCat: Map<string, number[]>;
  directCountByCat: Map<string, number>;
  uncatIncome: number[];
  uncatExpense: number[];
  uncatIncomeCount: number;
  uncatExpenseCount: number;
  monthsWithActivity: Set<number>;
  uncatCount: number;
}

function resolveMonthSlotIndex(
  dateStr: string,
  slotCount: number,
  ymToSlot: Map<string, number> | null,
): number | null {
  if (ymToSlot) {
    return ymToSlot.get(dateStr.slice(0, 7)) ?? null;
  }
  const idx = Number(dateStr.slice(5, 7)) - 1;
  return idx >= 0 && idx < slotCount ? idx : null;
}

function recordCashflowTransaction(
  acc: CashflowAccumulator,
  tx: Transaction,
  categoryMap: Map<string, Category>,
  slotCount: number,
  ymToSlot: Map<string, number> | null,
): void {
  if (!tx.categoryId) acc.uncatCount += 1;

  const slotIdx = resolveMonthSlotIndex(tx.date, slotCount, ymToSlot);
  if (slotIdx === null) return;

  if (!tx.categoryId) {
    acc.monthsWithActivity.add(slotIdx);
    if (tx.amount >= 0) {
      acc.uncatIncome[slotIdx] += tx.amount;
      acc.uncatIncomeCount += 1;
    } else {
      acc.uncatExpense[slotIdx] += -tx.amount;
      acc.uncatExpenseCount += 1;
    }
    return;
  }

  const cat = categoryMap.get(tx.categoryId);
  if (!cat || cat.type === "excluded") return;

  acc.monthsWithActivity.add(slotIdx);
  const arr = acc.directByCat.get(cat.id) ?? new Array(slotCount).fill(0);
  acc.directByCat.set(cat.id, arr);
  acc.directCountByCat.set(cat.id, (acc.directCountByCat.get(cat.id) ?? 0) + 1);
  arr[slotIdx] += cat.type === "income" ? tx.amount : -tx.amount;
}

function accumulateCashflowTransactions(
  periodTransactions: Transaction[],
  categories: Category[],
  slotCount: number,
  ymToSlot: Map<string, number> | null,
): CashflowAccumulator {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const directByCat = new Map<string, number[]>();
  const directCountByCat = new Map<string, number>();
  for (const cat of categories) {
    directByCat.set(cat.id, new Array(slotCount).fill(0));
    directCountByCat.set(cat.id, 0);
  }

  const acc: CashflowAccumulator = {
    directByCat,
    directCountByCat,
    uncatIncome: new Array(slotCount).fill(0),
    uncatExpense: new Array(slotCount).fill(0),
    uncatIncomeCount: 0,
    uncatExpenseCount: 0,
    monthsWithActivity: new Set<number>(),
    uncatCount: 0,
  };

  for (const tx of periodTransactions) {
    recordCashflowTransaction(acc, tx, categoryMap, slotCount, ymToSlot);
  }

  return acc;
}

function sumMonths(months: number[]): number {
  let total = 0;
  for (const v of months) total += v;
  return total;
}

function buildParentMatrixRows(
  parent: Category,
  children: Category[],
  flow: "income" | "expense",
  slotCount: number,
  acc: CashflowAccumulator,
): MatrixRow[] {
  const aggregated = [
    ...(acc.directByCat.get(parent.id) ?? new Array(slotCount).fill(0)),
  ];
  let parentTxCount = acc.directCountByCat.get(parent.id) ?? 0;

  const childRows: MatrixRow[] = children.map((child) => {
    const childMonths =
      acc.directByCat.get(child.id) ?? new Array(slotCount).fill(0);
    const childTxCount = acc.directCountByCat.get(child.id) ?? 0;
    parentTxCount += childTxCount;
    for (let m = 0; m < slotCount; m += 1) {
      aggregated[m] += childMonths[m];
    }
    return {
      id: child.id,
      name: child.name,
      isParent: false,
      isChild: true,
      parentId: parent.id,
      flow,
      months: childMonths,
      yearTotal: sumMonths(childMonths),
      txCount: childTxCount,
    };
  });

  return [
    {
      id: parent.id,
      name: parent.name,
      isParent: childRows.length > 0,
      isChild: false,
      parentId: null,
      flow,
      months: aggregated,
      yearTotal: sumMonths(aggregated),
      txCount: parentTxCount,
    },
    ...childRows,
  ];
}

function buildFlowMatrixRows(
  flow: "income" | "expense",
  categories: Category[],
  slotCount: number,
  acc: CashflowAccumulator,
): MatrixRow[] {
  const { parents, childrenByParent } = groupCategoriesByFlow(categories, flow);
  const rows: MatrixRow[] = [];

  for (const parent of parents) {
    const children = childrenByParent.get(parent.id) ?? [];
    rows.push(...buildParentMatrixRows(parent, children, flow, slotCount, acc));
  }

  const uncatMonths = flow === "income" ? acc.uncatIncome : acc.uncatExpense;
  const uncatFlowCount =
    flow === "income" ? acc.uncatIncomeCount : acc.uncatExpenseCount;
  const uncatTotal = sumMonths(uncatMonths);
  if (uncatFlowCount > 0 || Math.abs(uncatTotal) > 0.004) {
    rows.push({
      id: `uncategorized_${flow}`,
      name:
        flow === "income" ? "Uncategorized Income" : "Uncategorized Expenses",
      isParent: false,
      isChild: false,
      isUncategorized: true,
      parentId: null,
      flow,
      months: uncatMonths,
      yearTotal: uncatTotal,
      txCount: uncatFlowCount,
    });
  }

  return rows;
}

function sumTopLevelMonthlyTotals(
  rows: MatrixRow[],
  slotCount: number,
): number[] {
  const totals = new Array(slotCount).fill(0);
  for (const r of rows) {
    if (r.isChild) continue;
    for (let m = 0; m < slotCount; m += 1) totals[m] += r.months[m];
  }
  return totals;
}

export function computeAnnualCashflow(
  periodTransactions: Transaction[],
  categories: Category[],
  monthSlots?: MonthSlot[],
): AnnualCashflowSummary {
  const slotCount =
    monthSlots && monthSlots.length > 0 ? monthSlots.length : 12;
  const ymToSlot =
    monthSlots && monthSlots.length > 0
      ? new Map(monthSlots.map((slot, idx) => [slot.ym, idx]))
      : null;

  const acc = accumulateCashflowTransactions(
    periodTransactions,
    categories,
    slotCount,
    ymToSlot,
  );
  const incomeRows = buildFlowMatrixRows("income", categories, slotCount, acc);
  const expenseRows = buildFlowMatrixRows(
    "expense",
    categories,
    slotCount,
    acc,
  );

  const incomeMonthTotals = sumTopLevelMonthlyTotals(incomeRows, slotCount);
  const expenseMonthTotals = sumTopLevelMonthlyTotals(expenseRows, slotCount);
  const netMonthTotals = incMonthMinusExp(
    incomeMonthTotals,
    expenseMonthTotals,
  );
  const totalIncome = sumMonths(incomeMonthTotals);
  const totalExpenses = sumMonths(expenseMonthTotals);

  return {
    incomeRows,
    expenseRows,
    incomeMonthTotals,
    expenseMonthTotals,
    netMonthTotals,
    totalIncome,
    totalExpenses,
    netCashflow: totalIncome - totalExpenses,
    activeMonthCount: Math.max(1, acc.monthsWithActivity.size),
    topIncomeCategories: incomeRows
      .filter((r) => !r.isChild && r.yearTotal > 0.004)
      .sort((a, b) => b.yearTotal - a.yearTotal),
    topExpenseCategories: expenseRows
      .filter((r) => !r.isChild && r.yearTotal > 0.004)
      .sort((a, b) => b.yearTotal - a.yearTotal),
    uncategorizedInYear: acc.uncatCount,
  };
}

function incMonthMinusExp(inc: number[], exp: number[]): number[] {
  return inc.map((val, idx) => val - exp[idx]);
}
