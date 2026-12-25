import { Category, DrillDownContext, FlowType, Transaction } from '../types/finance';
import { expandCategoryIdsWithDescendants } from './categories';
import { getTransactionTagIds } from './tags';

const UNCATEGORIZED_DRILLDOWN_SET = new Set(['uncategorized']);

function matchesFlowType(
  tx: Transaction,
  cat: Category | undefined,
  flowType: FlowType
): boolean {
  if (cat) return cat.type === flowType;
  if (flowType === 'income') return tx.amount >= 0;
  if (flowType === 'expense') return tx.amount < 0;
  return false;
}

export function filterDrillDownTransactions(
  drillDown: DrillDownContext | null,
  transactions: Transaction[],
  categories: Category[],
  transactionsByYear: Map<number, Transaction[]>
): Transaction[] {
  if (!drillDown) return [];

  const catMap = new Map(categories.map((c) => [c.id, c]));

  let targetCategoryIds: Set<string> | null = null;
  let includeUncategorizedInMulti = false;

  if (drillDown.categoryIds && drillDown.categoryIds.length > 0) {
    includeUncategorizedInMulti = drillDown.categoryIds.includes('uncategorized');
    targetCategoryIds = drillDown.includeChildren
      ? expandCategoryIdsWithDescendants(
          drillDown.categoryIds,
          categories,
          UNCATEGORIZED_DRILLDOWN_SET
        )
      : new Set(drillDown.categoryIds.filter((cid) => cid !== 'uncategorized'));
  } else if (drillDown.categoryId && drillDown.categoryId !== 'uncategorized') {
    targetCategoryIds = drillDown.includeChildren
      ? expandCategoryIdsWithDescendants([drillDown.categoryId], categories)
      : new Set([drillDown.categoryId]);
  }

  let targetTagIds: Set<string> | null = null;
  let includeUntaggedInMulti = false;
  if (drillDown.tagIds && drillDown.tagIds.length > 0) {
    includeUntaggedInMulti = drillDown.tagIds.includes('untagged');
    targetTagIds = new Set(drillDown.tagIds.filter((tid) => tid !== 'untagged'));
  }

  const targetYear = drillDown.year && drillDown.year !== 'all' ? drillDown.year : null;
  const targetMonth =
    drillDown.month !== null && drillDown.month !== undefined ? drillDown.month : null;
  const targetMonthSet =
    drillDown.months && drillDown.months.length > 0 ? new Set(drillDown.months) : null;
  const targetYmSet =
    drillDown.yms && drillDown.yms.length > 0 ? new Set(drillDown.yms) : null;
  const startYm = drillDown.startYm ?? null;
  const endYm = drillDown.endYm ?? null;
  const hasYmFilter = Boolean(targetYmSet || startYm || endYm);
  const sourceList =
    !hasYmFilter && targetYear !== null ? transactionsByYear.get(targetYear) ?? [] : transactions;
  const targetAccount =
    drillDown.account !== undefined && drillDown.account !== null ? drillDown.account : null;

  return sourceList
    .filter((tx) => {
      if (targetYmSet) {
        const txYm = tx.date.slice(0, 7);
        if (!targetYmSet.has(txYm)) return false;
      } else if (startYm || endYm) {
        const txYm = tx.date.slice(0, 7);
        if (startYm && txYm < startYm) return false;
        if (endYm && txYm > endYm) return false;
      } else {
        const txMonth = Number(tx.date.slice(5, 7)) - 1;
        if (targetMonthSet) {
          if (!targetMonthSet.has(txMonth)) return false;
        } else if (targetMonth !== null && txMonth !== targetMonth) {
          return false;
        }
      }

      if (targetAccount !== null) {
        const acctName = tx.account?.trim() || 'Uncategorized Account';
        if (acctName !== targetAccount) return false;
      }

      if (drillDown.amountSign === 'positive' && tx.amount < 0) return false;
      if (drillDown.amountSign === 'negative' && tx.amount >= 0) return false;

      // Tag filters
      const txTags = getTransactionTagIds(tx);
      if (drillDown.tagId === 'untagged') {
        if (txTags.length > 0) return false;
      } else if (drillDown.tagId === 'tagged') {
        if (txTags.length === 0) return false;
      } else if (drillDown.tagId) {
        if (!txTags.includes(drillDown.tagId)) return false;
      } else if (targetTagIds || includeUntaggedInMulti) {
        const matchesTag = txTags.some((tid) => targetTagIds?.has(tid));
        const matchesUntagged = includeUntaggedInMulti && txTags.length === 0;
        if (!matchesTag && !matchesUntagged) return false;
      }

      const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;

      if (drillDown.categoryId === 'uncategorized') {
        if (tx.categoryId !== null) return false;
        if (drillDown.flowType && drillDown.flowType !== 'all') {
          return matchesFlowType(tx, undefined, drillDown.flowType);
        }
        return true;
      }

      if (targetCategoryIds || includeUncategorizedInMulti) {
        const matchesCat =
          tx.categoryId !== null && (targetCategoryIds?.has(tx.categoryId) ?? false);
        const matchesUncat = includeUncategorizedInMulti && tx.categoryId === null;
        if (!matchesCat && !matchesUncat) return false;

        if (drillDown.flowType && drillDown.flowType !== 'all') {
          return matchesFlowType(tx, cat, drillDown.flowType);
        }
        return true;
      }

      if (drillDown.flowType && drillDown.flowType !== 'all') {
        if (!drillDown.includeExcluded && cat?.type === 'excluded') return false;
        return matchesFlowType(tx, cat, drillDown.flowType);
      }

      if (drillDown.includeExcluded) {
        return true;
      }

      // 'all' cashflow omits excluded categories
      return !cat || cat.type !== 'excluded';
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
