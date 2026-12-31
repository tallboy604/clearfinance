import type {
  Category,
  DrillDownContext,
  FlowType,
  Transaction,
} from "../types/finance";
import { expandCategoryIdsWithDescendants } from "./categories";
import { getTransactionTagIds } from "./tags";

const UNCATEGORIZED_DRILLDOWN_SET = new Set(["uncategorized"]);

function matchesFlowType(
  tx: Transaction,
  cat: Category | undefined,
  flowType: FlowType,
): boolean {
  if (cat) return cat.type === flowType;
  if (flowType === "income") return tx.amount >= 0;
  if (flowType === "expense") return tx.amount < 0;
  return false;
}

interface DrillDownFilterPlan {
  catMap: Map<string, Category>;
  targetCategoryIds: Set<string> | null;
  includeUncategorizedInMulti: boolean;
  targetTagIds: Set<string> | null;
  includeUntaggedInMulti: boolean;
  targetMonth: number | null;
  targetMonthSet: Set<number> | null;
  targetYmSet: Set<string> | null;
  startYm: string | null;
  endYm: string | null;
  targetAccount: string | null;
}

function resolveCategoryTargets(
  drillDown: DrillDownContext,
  categories: Category[],
): {
  targetCategoryIds: Set<string> | null;
  includeUncategorizedInMulti: boolean;
} {
  if (drillDown.categoryIds && drillDown.categoryIds.length > 0) {
    const includeUncategorizedInMulti =
      drillDown.categoryIds.includes("uncategorized");
    const targetCategoryIds = drillDown.includeChildren
      ? expandCategoryIdsWithDescendants(
          drillDown.categoryIds,
          categories,
          UNCATEGORIZED_DRILLDOWN_SET,
        )
      : new Set(drillDown.categoryIds.filter((cid) => cid !== "uncategorized"));
    return { targetCategoryIds, includeUncategorizedInMulti };
  }
  if (drillDown.categoryId && drillDown.categoryId !== "uncategorized") {
    const targetCategoryIds = drillDown.includeChildren
      ? expandCategoryIdsWithDescendants([drillDown.categoryId], categories)
      : new Set([drillDown.categoryId]);
    return { targetCategoryIds, includeUncategorizedInMulti: false };
  }
  return { targetCategoryIds: null, includeUncategorizedInMulti: false };
}

function matchesDrillDownDate(
  tx: Transaction,
  plan: DrillDownFilterPlan,
): boolean {
  if (plan.targetYmSet) {
    return plan.targetYmSet.has(tx.date.slice(0, 7));
  }
  if (plan.startYm || plan.endYm) {
    const txYm = tx.date.slice(0, 7);
    if (plan.startYm && txYm < plan.startYm) return false;
    return !plan.endYm || txYm <= plan.endYm;
  }
  const txMonth = Number(tx.date.slice(5, 7)) - 1;
  if (plan.targetMonthSet) return plan.targetMonthSet.has(txMonth);
  return plan.targetMonth === null || txMonth === plan.targetMonth;
}

function matchesDrillDownTags(
  tx: Transaction,
  drillDown: DrillDownContext,
  plan: DrillDownFilterPlan,
): boolean {
  const txTags = getTransactionTagIds(tx);
  if (drillDown.tagId === "untagged") return txTags.length === 0;
  if (drillDown.tagId === "tagged") return txTags.length > 0;
  if (drillDown.tagId) return txTags.includes(drillDown.tagId);
  if (!plan.targetTagIds && !plan.includeUntaggedInMulti) return true;

  const matchesTag = txTags.some((tid) => plan.targetTagIds?.has(tid));
  const matchesUntagged = plan.includeUntaggedInMulti && txTags.length === 0;
  return matchesTag || matchesUntagged;
}

function matchesOptionalFlowFilter(
  tx: Transaction,
  cat: Category | undefined,
  flowType: DrillDownContext["flowType"],
): boolean {
  if (!flowType || flowType === "all") return true;
  return matchesFlowType(tx, cat, flowType);
}

function matchesMultiCategoryTarget(
  tx: Transaction,
  cat: Category | undefined,
  drillDown: DrillDownContext,
  plan: DrillDownFilterPlan,
): boolean {
  const matchesCat =
    tx.categoryId !== null &&
    (plan.targetCategoryIds?.has(tx.categoryId) ?? false);
  const matchesUncat =
    plan.includeUncategorizedInMulti && tx.categoryId === null;
  if (!matchesCat && !matchesUncat) return false;
  return matchesOptionalFlowFilter(tx, cat, drillDown.flowType);
}

function matchesDrillDownCategoryAndFlow(
  tx: Transaction,
  drillDown: DrillDownContext,
  plan: DrillDownFilterPlan,
): boolean {
  const cat = tx.categoryId ? plan.catMap.get(tx.categoryId) : undefined;

  if (drillDown.categoryId === "uncategorized") {
    return (
      tx.categoryId === null &&
      matchesOptionalFlowFilter(tx, undefined, drillDown.flowType)
    );
  }

  if (plan.targetCategoryIds || plan.includeUncategorizedInMulti) {
    return matchesMultiCategoryTarget(tx, cat, drillDown, plan);
  }

  if (drillDown.flowType && drillDown.flowType !== "all") {
    if (!drillDown.includeExcluded && cat?.type === "excluded") return false;
    return matchesFlowType(tx, cat, drillDown.flowType);
  }

  return Boolean(drillDown.includeExcluded) || cat?.type !== "excluded";
}

function matchesDrillDownAccountAndSign(
  tx: Transaction,
  drillDown: DrillDownContext,
  targetAccount: string | null,
): boolean {
  if (targetAccount !== null) {
    const acctName = tx.account?.trim() || "Uncategorized Account";
    if (acctName !== targetAccount) return false;
  }
  if (drillDown.amountSign === "positive") return tx.amount >= 0;
  if (drillDown.amountSign === "negative") return tx.amount < 0;
  return true;
}

function matchesDrillDownTransaction(
  tx: Transaction,
  drillDown: DrillDownContext,
  plan: DrillDownFilterPlan,
): boolean {
  return (
    matchesDrillDownDate(tx, plan) &&
    matchesDrillDownAccountAndSign(tx, drillDown, plan.targetAccount) &&
    matchesDrillDownTags(tx, drillDown, plan) &&
    matchesDrillDownCategoryAndFlow(tx, drillDown, plan)
  );
}

function resolveTagFilterTargets(tagIds: string[] | undefined): {
  targetTagIds: Set<string> | null;
  includeUntaggedInMulti: boolean;
} {
  if (!tagIds || tagIds.length === 0) {
    return { targetTagIds: null, includeUntaggedInMulti: false };
  }
  return {
    targetTagIds: new Set(tagIds.filter((tid) => tid !== "untagged")),
    includeUntaggedInMulti: tagIds.includes("untagged"),
  };
}

function toOptionalSet<T>(items: T[] | undefined): Set<T> | null {
  return items && items.length > 0 ? new Set(items) : null;
}

function buildDrillDownFilterPlan(
  drillDown: DrillDownContext,
  categories: Category[],
): DrillDownFilterPlan {
  const { targetCategoryIds, includeUncategorizedInMulti } =
    resolveCategoryTargets(drillDown, categories);
  const { targetTagIds, includeUntaggedInMulti } = resolveTagFilterTargets(
    drillDown.tagIds,
  );
  return {
    catMap: new Map(categories.map((c) => [c.id, c])),
    targetCategoryIds,
    includeUncategorizedInMulti,
    targetTagIds,
    includeUntaggedInMulti,
    targetMonth: drillDown.month ?? null,
    targetMonthSet: toOptionalSet(drillDown.months),
    targetYmSet: toOptionalSet(drillDown.yms),
    startYm: drillDown.startYm ?? null,
    endYm: drillDown.endYm ?? null,
    targetAccount: drillDown.account ?? null,
  };
}

function selectDrillDownSourceList(
  drillDown: DrillDownContext,
  plan: DrillDownFilterPlan,
  transactions: Transaction[],
  transactionsByYear: Map<number, Transaction[]>,
): Transaction[] {
  const targetYear =
    drillDown.year && drillDown.year !== "all" ? drillDown.year : null;
  const hasYmFilter = Boolean(plan.targetYmSet || plan.startYm || plan.endYm);
  if (!hasYmFilter && targetYear !== null) {
    return transactionsByYear.get(targetYear) ?? [];
  }
  return transactions;
}

export function filterDrillDownTransactions(
  drillDown: DrillDownContext | null,
  transactions: Transaction[],
  categories: Category[],
  transactionsByYear: Map<number, Transaction[]>,
): Transaction[] {
  if (!drillDown) return [];

  const plan = buildDrillDownFilterPlan(drillDown, categories);
  const sourceList = selectDrillDownSourceList(
    drillDown,
    plan,
    transactions,
    transactionsByYear,
  );

  return sourceList
    .filter((tx) => matchesDrillDownTransaction(tx, drillDown, plan))
    .sort((a, b) => b.date.localeCompare(a.date));
}
