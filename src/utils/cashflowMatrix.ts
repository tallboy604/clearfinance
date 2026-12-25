import { Category, Transaction } from '../types/finance';
import { groupCategoriesByFlow } from './categories';
import { MonthSlot } from './dateRange';

export interface MatrixRow {
  id: string;
  name: string;
  isParent: boolean;
  isChild: boolean;
  isUncategorized?: boolean;
  parentId: string | null;
  flow: 'income' | 'expense';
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

export function computeAnnualCashflow(
  periodTransactions: Transaction[],
  categories: Category[],
  monthSlots?: MonthSlot[]
): AnnualCashflowSummary {
  const slotCount = monthSlots && monthSlots.length > 0 ? monthSlots.length : 12;
  const ymToSlot =
    monthSlots && monthSlots.length > 0
      ? new Map(monthSlots.map((slot, idx) => [slot.ym, idx]))
      : null;

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const directByCat = new Map<string, number[]>();
  const directCountByCat = new Map<string, number>();
  const uncatIncome = new Array(slotCount).fill(0);
  const uncatExpense = new Array(slotCount).fill(0);
  let uncatIncomeCount = 0;
  let uncatExpenseCount = 0;
  const monthsWithActivity = new Set<number>();
  let uncatCount = 0;

  for (const cat of categories) {
    directByCat.set(cat.id, new Array(slotCount).fill(0));
    directCountByCat.set(cat.id, 0);
  }

  for (let i = 0; i < periodTransactions.length; i += 1) {
    const tx = periodTransactions[i];
    if (!tx.categoryId) {
      uncatCount += 1;
    }

    let slotIdx: number;
    if (ymToSlot) {
      const mapped = ymToSlot.get(tx.date.slice(0, 7));
      if (mapped === undefined) continue;
      slotIdx = mapped;
    } else {
      slotIdx = Number(tx.date.slice(5, 7)) - 1;
      if (slotIdx < 0 || slotIdx >= slotCount) continue;
    }

    if (!tx.categoryId) {
      monthsWithActivity.add(slotIdx);
      if (tx.amount >= 0) {
        uncatIncome[slotIdx] += tx.amount;
        uncatIncomeCount += 1;
      } else {
        uncatExpense[slotIdx] += -tx.amount;
        uncatExpenseCount += 1;
      }
      continue;
    }

    const cat = categoryMap.get(tx.categoryId);
    if (!cat || cat.type === 'excluded') continue;

    monthsWithActivity.add(slotIdx);
    let arr = directByCat.get(cat.id);
    if (!arr) {
      arr = new Array(slotCount).fill(0);
      directByCat.set(cat.id, arr);
    }
    directCountByCat.set(cat.id, (directCountByCat.get(cat.id) ?? 0) + 1);
    if (cat.type === 'income') {
      arr[slotIdx] += tx.amount;
    } else {
      // Expense spending shown as positive magnitude (refunds reduce spend)
      arr[slotIdx] += -tx.amount;
    }
  }

  const buildFlowRows = (flow: 'income' | 'expense'): MatrixRow[] => {
    const { parents, childrenByParent } = groupCategoriesByFlow(categories, flow);

    const rows: MatrixRow[] = [];

    for (const parent of parents) {
      const children = childrenByParent.get(parent.id) ?? [];

      const parentDirect = directByCat.get(parent.id) ?? new Array(slotCount).fill(0);
      const aggregated = [...parentDirect];
      let parentTxCount = directCountByCat.get(parent.id) ?? 0;

      const childRows: MatrixRow[] = [];
      for (const child of children) {
        const childMonths = directByCat.get(child.id) ?? new Array(slotCount).fill(0);
        const childTxCount = directCountByCat.get(child.id) ?? 0;
        parentTxCount += childTxCount;
        let childTotal = 0;
        for (let m = 0; m < slotCount; m += 1) {
          aggregated[m] += childMonths[m];
          childTotal += childMonths[m];
        }
        childRows.push({
          id: child.id,
          name: child.name,
          isParent: false,
          isChild: true,
          parentId: parent.id,
          flow,
          months: childMonths,
          yearTotal: childTotal,
          txCount: childTxCount,
        });
      }

      let parentTotal = 0;
      for (let m = 0; m < slotCount; m += 1) parentTotal += aggregated[m];

      rows.push({
        id: parent.id,
        name: parent.name,
        isParent: childRows.length > 0,
        isChild: false,
        parentId: null,
        flow,
        months: aggregated,
        yearTotal: parentTotal,
        txCount: parentTxCount,
      });
      for (let i = 0; i < childRows.length; i += 1) {
        rows.push(childRows[i]);
      }
    }

    const uncatMonths = flow === 'income' ? uncatIncome : uncatExpense;
    const uncatFlowCount = flow === 'income' ? uncatIncomeCount : uncatExpenseCount;
    let uncatTotal = 0;
    for (let m = 0; m < slotCount; m += 1) uncatTotal += uncatMonths[m];
    if (uncatFlowCount > 0 || Math.abs(uncatTotal) > 0.004) {
      rows.push({
        id: `uncategorized_${flow}`,
        name: flow === 'income' ? 'Uncategorized Income' : 'Uncategorized Expenses',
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
  };

  const incomeRows = buildFlowRows('income');
  const expenseRows = buildFlowRows('expense');

  const incomeMonthTotals = new Array(slotCount).fill(0);
  const expenseMonthTotals = new Array(slotCount).fill(0);

  for (const r of incomeRows) {
    if (r.isChild) continue;
    for (let m = 0; m < slotCount; m += 1) incomeMonthTotals[m] += r.months[m];
  }
  for (const r of expenseRows) {
    if (r.isChild) continue;
    for (let m = 0; m < slotCount; m += 1) expenseMonthTotals[m] += r.months[m];
  }

  const netMonthTotals = incMonthMinusExp(incomeMonthTotals, expenseMonthTotals);
  const totalIncome = incomeMonthTotals.reduce((s, v) => s + v, 0);
  const totalExpenses = expenseMonthTotals.reduce((s, v) => s + v, 0);

  const topIncomeCategories = incomeRows
    .filter((r) => !r.isChild && r.yearTotal > 0.004)
    .sort((a, b) => b.yearTotal - a.yearTotal);

  const topExpenseCategories = expenseRows
    .filter((r) => !r.isChild && r.yearTotal > 0.004)
    .sort((a, b) => b.yearTotal - a.yearTotal);

  return {
    incomeRows,
    expenseRows,
    incomeMonthTotals,
    expenseMonthTotals,
    netMonthTotals,
    totalIncome,
    totalExpenses,
    netCashflow: totalIncome - totalExpenses,
    activeMonthCount: Math.max(1, monthsWithActivity.size),
    topIncomeCategories,
    topExpenseCategories,
    uncategorizedInYear: uncatCount,
  };
}

function incMonthMinusExp(inc: number[], exp: number[]): number[] {
  return inc.map((val, idx) => val - exp[idx]);
}
