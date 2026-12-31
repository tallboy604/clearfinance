import type { Category, Tag, Transaction } from "../types/finance";
import type { MatrixRow } from "./cashflowMatrix";
import {
  buildCategoryDisplayNameMap,
  compareCategoryNames,
} from "./categories";
import type { MonthSlot } from "./dateRange";
import { compareTagsByName, getTransactionTagIds } from "./tags";

export interface TagMatrixRow extends MatrixRow {
  tagId: string | "untagged";
  breakdownCategoryId?: string | "uncategorized";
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

const UNTAGGED_KEY = "__untagged__";

interface TagCatBucket {
  months: number[];
  yearTotal: number;
  txCount: number;
}

interface TagBucket {
  months: number[];
  yearTotal: number;
  txCount: number;
  byCat: Map<string, TagCatBucket>;
}

interface TagAccumulationState {
  slotCount: number;
  ymToSlot: Map<string, number> | null;
  categoryMap: Map<string, Category>;
  tagMap: Map<string, Tag>;
  incomeBuckets: Map<string, TagBucket>;
  expenseBuckets: Map<string, TagBucket>;
  incomeMonthTotals: number[];
  expenseMonthTotals: number[];
  monthsWithActivity: Set<number>;
  uncategorizedInYear: number;
  untaggedInYear: number;
  hasMultiTaggedTransactions: boolean;
}

function createTagBucket(slotCount: number): TagBucket {
  return {
    months: new Array(slotCount).fill(0),
    yearTotal: 0,
    txCount: 0,
    byCat: new Map(),
  };
}

function addToTagBucket(
  bucket: TagBucket,
  slotCount: number,
  slotIdx: number,
  amount: number,
  catKey: string,
): void {
  bucket.months[slotIdx] += amount;
  bucket.yearTotal += amount;
  bucket.txCount += 1;

  const catBucket = bucket.byCat.get(catKey) ?? {
    months: new Array(slotCount).fill(0),
    yearTotal: 0,
    txCount: 0,
  };
  catBucket.months[slotIdx] += amount;
  catBucket.yearTotal += amount;
  catBucket.txCount += 1;
  bucket.byCat.set(catKey, catBucket);
}

function resolveTagSlotIndex(
  dateStr: string,
  slotCount: number,
  ymToSlot: Map<string, number> | null,
): number | null {
  if (ymToSlot) return ymToSlot.get(dateStr.slice(0, 7)) ?? null;
  const idx = Number(dateStr.slice(5, 7)) - 1;
  return idx >= 0 && idx < slotCount ? idx : null;
}

function assignTransactionToTagBuckets(
  state: TagAccumulationState,
  targetMap: Map<string, TagBucket>,
  rawTagIds: string[],
  slotIdx: number,
  flowAmount: number,
  catKey: string,
): void {
  if (rawTagIds.length === 0) {
    state.untaggedInYear += 1;
    const untaggedTarget = targetMap.get(UNTAGGED_KEY);
    if (untaggedTarget) {
      addToTagBucket(
        untaggedTarget,
        state.slotCount,
        slotIdx,
        flowAmount,
        catKey,
      );
    }
    return;
  }

  if (rawTagIds.length > 1) state.hasMultiTaggedTransactions = true;
  for (const tagId of rawTagIds) {
    const b = targetMap.get(tagId);
    if (b) addToTagBucket(b, state.slotCount, slotIdx, flowAmount, catKey);
  }
}

function recordTagTransaction(
  state: TagAccumulationState,
  tx: Transaction,
): void {
  if (!tx.categoryId) state.uncategorizedInYear += 1;

  const cat = tx.categoryId ? state.categoryMap.get(tx.categoryId) : undefined;
  if (cat?.type === "excluded") return;

  const slotIdx = resolveTagSlotIndex(tx.date, state.slotCount, state.ymToSlot);
  if (slotIdx === null) return;

  state.monthsWithActivity.add(slotIdx);

  const isIncome = cat ? cat.type === "income" : tx.amount >= 0;
  const flowAmount = isIncome ? tx.amount : -tx.amount;
  if (isIncome) state.incomeMonthTotals[slotIdx] += flowAmount;
  else state.expenseMonthTotals[slotIdx] += flowAmount;

  const catKey = tx.categoryId ?? "uncategorized";
  const targetMap = isIncome ? state.incomeBuckets : state.expenseBuckets;
  const rawTagIds = getTransactionTagIds(tx).filter((id) =>
    state.tagMap.has(id),
  );

  assignTransactionToTagBuckets(
    state,
    targetMap,
    rawTagIds,
    slotIdx,
    flowAmount,
    catKey,
  );
}

function sortTagCatEntries(
  bucket: TagBucket,
  categoryDisplayNames: Map<string, string>,
) {
  return Array.from(bucket.byCat.entries())
    .map(([catKey, catData]) => ({
      catKey,
      catName:
        catKey === "uncategorized"
          ? "Uncategorized"
          : (categoryDisplayNames.get(catKey) ?? "Unknown Category"),
      ...catData,
    }))
    .sort(
      (a, b) =>
        b.yearTotal - a.yearTotal || compareCategoryNames(a.catName, b.catName),
    );
}

function appendTagBreakdownChildren(
  rows: TagMatrixRow[],
  parentRowId: string,
  tagId: string | "untagged",
  flow: "income" | "expense",
  catEntries: ReturnType<typeof sortTagCatEntries>,
): void {
  for (const ch of catEntries) {
    rows.push({
      id: `${parentRowId}::${ch.catKey}`,
      tagId,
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

function buildTagRowsForFlow(
  flow: "income" | "expense",
  buckets: Map<string, TagBucket>,
  sortedTags: Tag[],
  categoryDisplayNames: Map<string, string>,
): TagMatrixRow[] {
  const rows: TagMatrixRow[] = [];

  for (const tag of sortedTags) {
    const bucket = buckets.get(tag.id);
    if (!bucket) continue;
    const catEntries = sortTagCatEntries(bucket, categoryDisplayNames);
    const parentRowId = `${flow}_tag_${tag.id}`;
    rows.push({
      id: parentRowId,
      tagId: tag.id,
      tagColor: tag.color,
      name: tag.name,
      isParent: catEntries.length > 0,
      isChild: false,
      parentId: null,
      flow,
      months: bucket.months,
      yearTotal: bucket.yearTotal,
      txCount: bucket.txCount,
    });
    appendTagBreakdownChildren(rows, parentRowId, tag.id, flow, catEntries);
  }

  const untaggedBucket = buckets.get(UNTAGGED_KEY);
  const hasUntagged =
    untaggedBucket &&
    (untaggedBucket.txCount > 0 || Math.abs(untaggedBucket.yearTotal) > 0.004);
  if (hasUntagged && untaggedBucket) {
    const untaggedRowId = `${flow}_untagged`;
    const catEntries = sortTagCatEntries(untaggedBucket, categoryDisplayNames);
    rows.push({
      id: untaggedRowId,
      tagId: "untagged",
      name: flow === "income" ? "Untagged Income" : "Untagged Expenses",
      isParent: catEntries.length > 0,
      isChild: false,
      isUncategorized: true,
      parentId: null,
      flow,
      months: untaggedBucket.months,
      yearTotal: untaggedBucket.yearTotal,
      txCount: untaggedBucket.txCount,
    });
    appendTagBreakdownChildren(
      rows,
      untaggedRowId,
      "untagged",
      flow,
      catEntries,
    );
  }

  return rows;
}

export function computeAnnualTagCashflow(
  periodTransactions: Transaction[],
  tags: Tag[],
  categories: Category[],
  monthSlots?: MonthSlot[],
): AnnualTagCashflowSummary {
  const slotCount =
    monthSlots && monthSlots.length > 0 ? monthSlots.length : 12;
  const ymToSlot =
    monthSlots && monthSlots.length > 0
      ? new Map(monthSlots.map((slot, idx) => [slot.ym, idx]))
      : null;

  const sortedTags = [...tags].sort(compareTagsByName);
  const incomeBuckets = new Map<string, TagBucket>();
  const expenseBuckets = new Map<string, TagBucket>();
  for (const tag of sortedTags) {
    incomeBuckets.set(tag.id, createTagBucket(slotCount));
    expenseBuckets.set(tag.id, createTagBucket(slotCount));
  }
  incomeBuckets.set(UNTAGGED_KEY, createTagBucket(slotCount));
  expenseBuckets.set(UNTAGGED_KEY, createTagBucket(slotCount));

  const state: TagAccumulationState = {
    slotCount,
    ymToSlot,
    categoryMap: new Map(categories.map((c) => [c.id, c])),
    tagMap: new Map(sortedTags.map((t) => [t.id, t])),
    incomeBuckets,
    expenseBuckets,
    incomeMonthTotals: new Array(slotCount).fill(0),
    expenseMonthTotals: new Array(slotCount).fill(0),
    monthsWithActivity: new Set<number>(),
    uncategorizedInYear: 0,
    untaggedInYear: 0,
    hasMultiTaggedTransactions: false,
  };

  for (const tx of periodTransactions) {
    recordTagTransaction(state, tx);
  }

  const categoryDisplayNames = buildCategoryDisplayNameMap(categories);
  const incomeRows = buildTagRowsForFlow(
    "income",
    state.incomeBuckets,
    sortedTags,
    categoryDisplayNames,
  );
  const expenseRows = buildTagRowsForFlow(
    "expense",
    state.expenseBuckets,
    sortedTags,
    categoryDisplayNames,
  );
  const netMonthTotals = state.incomeMonthTotals.map(
    (val, idx) => val - state.expenseMonthTotals[idx],
  );
  const totalIncome = state.incomeMonthTotals.reduce((s, v) => s + v, 0);
  const totalExpenses = state.expenseMonthTotals.reduce((s, v) => s + v, 0);

  return {
    incomeRows,
    expenseRows,
    incomeMonthTotals: state.incomeMonthTotals,
    expenseMonthTotals: state.expenseMonthTotals,
    netMonthTotals,
    totalIncome,
    totalExpenses,
    netCashflow: totalIncome - totalExpenses,
    activeMonthCount: Math.max(1, state.monthsWithActivity.size),
    uncategorizedInYear: state.uncategorizedInYear,
    untaggedInYear: state.untaggedInYear,
    hasMultiTaggedTransactions: state.hasMultiTaggedTransactions,
  };
}
