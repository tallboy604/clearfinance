import { Category, Tag, Transaction } from '../types/finance';
import { buildCategoryDisplayNameMap, compareCategoryNames } from './categories';
import { MatrixRow } from './cashflowMatrix';
import { MonthSlot } from './dateRange';
import { compareTagsByName, getTransactionTagIds } from './tags';

export interface TagMatrixRow extends MatrixRow {
  tagId: string | 'untagged';
  breakdownCategoryId?: string | 'uncategorized';
  tagColor?: string;
}

export interface AnnualTagCashflowSummary {
  incomeRows: TagMatrixRow[];
  expenseRows: TagMatrixRow[];
  incomeMonthTotals: number[];
  expenseMonthTotals: number[];
  netMonthTotals: number[];
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  activeMonthCount: number;
  uncategorizedInYear: number;
  untaggedInYear: number;
  hasMultiTaggedTransactions: boolean;
}

const UNTAGGED_KEY = '__untagged__';

export function computeAnnualTagCashflow(
  periodTransactions: Transaction[],
  tags: Tag[],
  categories: Category[],
  monthSlots?: MonthSlot[]
): AnnualTagCashflowSummary {
  const slotCount = monthSlots && monthSlots.length > 0 ? monthSlots.length : 12;
  const ymToSlot =
    monthSlots && monthSlots.length > 0
      ? new Map(monthSlots.map((slot, idx) => [slot.ym, idx]))
      : null;

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const categoryDisplayNames = buildCategoryDisplayNameMap(categories);
  const sortedTags = [...tags].sort(compareTagsByName);
  const tagMap = new Map(sortedTags.map((t) => [t.id, t]));

  const incomeMonthTotals = new Array(slotCount).fill(0);
  const expenseMonthTotals = new Array(slotCount).fill(0);
  const monthsWithActivity = new Set<number>();

  let uncategorizedInYear = 0;
  let untaggedInYear = 0;
  let hasMultiTaggedTransactions = false;

  interface Bucket {
    months: number[];
    yearTotal: number;
    txCount: number;
    byCat: Map<string, { months: number[]; yearTotal: number; txCount: number }>;
  }

  const createBucket = (): Bucket => ({
    months: new Array(slotCount).fill(0),
    yearTotal: 0,
    txCount: 0,
    byCat: new Map(),
  });

  const incomeBuckets = new Map<string, Bucket>();
  const expenseBuckets = new Map<string, Bucket>();

  for (const tag of sortedTags) {
    incomeBuckets.set(tag.id, createBucket());
    expenseBuckets.set(tag.id, createBucket());
  }
  incomeBuckets.set(UNTAGGED_KEY, createBucket());
  expenseBuckets.set(UNTAGGED_KEY, createBucket());

  const addToBucket = (
    bucket: Bucket,
    slotIdx: number,
    amount: number,
    catKey: string
  ) => {
    bucket.months[slotIdx] += amount;
    bucket.yearTotal += amount;
    bucket.txCount += 1;

    let catBucket = bucket.byCat.get(catKey);
    if (!catBucket) {
      catBucket = { months: new Array(slotCount).fill(0), yearTotal: 0, txCount: 0 };
      bucket.byCat.set(catKey, catBucket);
    }
    catBucket.months[slotIdx] += amount;
    catBucket.yearTotal += amount;
    catBucket.txCount += 1;
  };

  for (let i = 0; i < periodTransactions.length; i += 1) {
    const tx = periodTransactions[i];
    if (!tx.categoryId) uncategorizedInYear += 1;

    const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
    if (cat?.type === 'excluded') continue;

    let slotIdx: number;
    if (ymToSlot) {
      const mapped = ymToSlot.get(tx.date.slice(0, 7));
      if (mapped === undefined) continue;
      slotIdx = mapped;
    } else {
      slotIdx = Number(tx.date.slice(5, 7)) - 1;
      if (slotIdx < 0 || slotIdx >= slotCount) continue;
    }

    monthsWithActivity.add(slotIdx);

    const isIncome = cat ? cat.type === 'income' : tx.amount >= 0;
    const flowAmount = isIncome ? tx.amount : -tx.amount;
    if (isIncome) {
      incomeMonthTotals[slotIdx] += flowAmount;
    } else {
      expenseMonthTotals[slotIdx] += flowAmount;
    }

    const catKey = tx.categoryId ?? 'uncategorized';
    const rawTagIds = getTransactionTagIds(tx).filter((id) => tagMap.has(id));
    if (rawTagIds.length === 0) {
      untaggedInYear += 1;
      const targetMap = isIncome ? incomeBuckets : expenseBuckets;
      addToBucket(targetMap.get(UNTAGGED_KEY)!, slotIdx, flowAmount, catKey);
    } else {
      if (rawTagIds.length > 1) hasMultiTaggedTransactions = true;
      const targetMap = isIncome ? incomeBuckets : expenseBuckets;
      for (let t = 0; t < rawTagIds.length; t += 1) {
        const b = targetMap.get(rawTagIds[t]);
        if (b) {
          addToBucket(b, slotIdx, flowAmount, catKey);
        }
      }
    }
  }

  const buildRows = (
    flow: 'income' | 'expense',
    buckets: Map<string, Bucket>
  ): TagMatrixRow[] => {
    const rows: TagMatrixRow[] = [];

    for (const tag of sortedTags) {
      const bucket = buckets.get(tag.id)!;
      const catEntries = Array.from(bucket.byCat.entries())
        .map(([catKey, catData]) => ({
          catKey,
          catName:
            catKey === 'uncategorized'
              ? 'Uncategorized'
              : categoryDisplayNames.get(catKey) ?? 'Unknown Category',
          ...catData,
        }))
        .sort((a, b) => b.yearTotal - a.yearTotal || compareCategoryNames(a.catName, b.catName));

      const parentRowId = `${flow}_tag_${tag.id}`;
      const hasChildren = catEntries.length > 0;
      rows.push({
        id: parentRowId,
        tagId: tag.id,
        tagColor: tag.color,
        name: tag.name,
        isParent: hasChildren,
        isChild: false,
        parentId: null,
        flow,
        months: bucket.months,
        yearTotal: bucket.yearTotal,
        txCount: bucket.txCount,
      });

      for (const ch of catEntries) {
        rows.push({
          id: `${parentRowId}::${ch.catKey}`,
          tagId: tag.id,
          breakdownCategoryId: ch.catKey,
          name: ch.catName,
          isParent: false,
          isChild: true,
          parentId: parentRowId,
          flow,
          months: ch.months,
          yearTotal: ch.yearTotal,
          txCount: ch.txCount,
        });
      }
    }

    const untaggedBucket = buckets.get(UNTAGGED_KEY)!;
    if (untaggedBucket.txCount > 0 || Math.abs(untaggedBucket.yearTotal) > 0.004) {
      const untaggedRowId = `${flow}_untagged`;
      const catEntries = Array.from(untaggedBucket.byCat.entries())
        .map(([catKey, catData]) => ({
          catKey,
          catName:
            catKey === 'uncategorized'
              ? 'Uncategorized'
              : categoryDisplayNames.get(catKey) ?? 'Unknown Category',
          ...catData,
        }))
        .sort((a, b) => b.yearTotal - a.yearTotal || compareCategoryNames(a.catName, b.catName));

      rows.push({
        id: untaggedRowId,
        tagId: 'untagged',
        name: flow === 'income' ? 'Untagged Income' : 'Untagged Expenses',
        isParent: catEntries.length > 0,
        isChild: false,
        isUncategorized: true,
        parentId: null,
        flow,
        months: untaggedBucket.months,
        yearTotal: untaggedBucket.yearTotal,
        txCount: untaggedBucket.txCount,
      });

      for (const ch of catEntries) {
        rows.push({
          id: `${untaggedRowId}::${ch.catKey}`,
          tagId: 'untagged',
          breakdownCategoryId: ch.catKey,
          name: ch.catName,
          isParent: false,
          isChild: true,
          parentId: untaggedRowId,
          flow,
          months: ch.months,
          yearTotal: ch.yearTotal,
          txCount: ch.txCount,
        });
      }
    }

    return rows;
  };

  const incomeRows = buildRows('income', incomeBuckets);
  const expenseRows = buildRows('expense', expenseBuckets);
  const netMonthTotals = incomeMonthTotals.map((val, idx) => val - expenseMonthTotals[idx]);
  const totalIncome = incomeMonthTotals.reduce((s, v) => s + v, 0);
  const totalExpenses = expenseMonthTotals.reduce((s, v) => s + v, 0);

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
    uncategorizedInYear,
    untaggedInYear,
    hasMultiTaggedTransactions,
  };
}
